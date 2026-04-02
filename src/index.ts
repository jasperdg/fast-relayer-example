import { loadConfig } from "./config.js";
import { SedaFastClient } from "./seda-fast-client.js";
import { encodeSignedPayload } from "./encoder.js";
import { Submitter } from "./submitter.js";
import type { FeedConfig } from "./types.js";

const DRY_RUN = process.env.DRY_RUN === "true";

function summarizeEthersError(msg: string): string {
  const codeMatch = msg.match(/code=(\w+)/);
  const actionMatch = msg.match(/action="(\w+)"/);
  const reasonMatch = msg.match(/reason=(".*?"|\w+)/);
  if (codeMatch) {
    const code = codeMatch[1];
    const action = actionMatch?.[1] ?? "unknown";
    const reason = reasonMatch?.[1] ?? "null";
    return `${code} during ${action} (reason=${reason})`;
  }
  return msg.length > 200 ? msg.slice(0, 200) + "…" : msg;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const configPath = process.argv[2] || "config.yaml";
  console.log(`Loading config from ${configPath}`);
  const config = loadConfig(configPath);

  const client = new SedaFastClient(config);
  const submitter = DRY_RUN ? null : new Submitter(config);

  console.log(`SEDA FAST Relayer started`);
  console.log(`  API: ${config.sedaFast.apiUrl}`);
  console.log(`  Program: ${config.oracleProgram.execProgramId}`);
  console.log(`  Feeds: ${config.feeds.map((f) => f.symbol).join(", ")}`);
  console.log(`  Chain: ${config.evm.chainId}`);
  console.log(`  Adapter: ${config.evm.fastAdapterAddress}`);
  console.log(`  Interval: ${config.updateIntervalMs}ms`);
  if (DRY_RUN) console.log(`  Mode: DRY RUN (no transactions)`);
  if (submitter) console.log(`  Relayer wallet: ${submitter.getAddress()}`);
  console.log();

  const lastTimestamps = new Map<string, number>();

  while (true) {
    const now = new Date().toISOString();

    // Fetch all feeds in parallel
    const fetchResults = await Promise.allSettled(
      config.feeds.map(async (feed) => {
        console.log(`[${now}] ${feed.symbol}: Fetching from SEDA FAST...`);
        const response = await client.execute(feed);
        const dr = response.data.dataResult;
        const ts = Number(dr.blockTimestamp);
        console.log(`  ${feed.symbol} response:`);
        console.log(`    _tag: ${response._tag}`);
        console.log(`    requestId: ${response.data.requestId}`);
        console.log(`    drId: ${dr.drId}`);
        console.log(`    exitCode: ${dr.exitCode}, consensus: ${dr.consensus}`);
        console.log(`    blockTimestamp: ${ts}, blockHeight: ${dr.blockHeight}`);
        console.log(`    gasUsed: ${dr.gasUsed}`);
        console.log(`    result: ${dr.result || "(empty)"}`);
        console.log(`    signature: ${response.data.signature.slice(0, 32)}...`);
        console.log(`    version: ${dr.version}`);
        return { feed, response, ts };
      }),
    );

    // Collect payloads that have new timestamps
    const payloads: { symbol: string; payload: ReturnType<typeof encodeSignedPayload>; ts: number }[] = [];

    for (const r of fetchResults) {
      if (r.status === "rejected") {
        const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
        console.error(`  fetch error: ${summarizeEthersError(msg)}`);
        continue;
      }
      const { feed, response, ts } = r.value;
      const lastTs = lastTimestamps.get(feed.symbol) || 0;
      if (ts <= lastTs) {
        console.log(`  ${feed.symbol}: Skipping, timestamp ${ts} <= last ${lastTs}`);
        continue;
      }
      payloads.push({
        symbol: feed.symbol,
        payload: encodeSignedPayload(response, config),
        ts,
      });
    }

    if (payloads.length === 0) {
      await sleep(config.updateIntervalMs);
      continue;
    }

    if (DRY_RUN) {
      for (const p of payloads) {
        console.log(`  ${p.symbol} [DRY RUN] drId=${p.payload.drId}`);
        console.log(`    data: ${p.payload.data.slice(0, 40)}...`);
        console.log(`    signature: ${p.payload.signature.slice(0, 20)}...`);
        lastTimestamps.set(p.symbol, p.ts);
      }
    } else {
      try {
        if (await submitter!.isPaused()) {
          console.log(`  Contract is paused, skipping batch`);
          await sleep(config.updateIntervalMs);
          continue;
        }

        console.log(`  Submitting batch of ${payloads.length} feeds: ${payloads.map((p) => p.symbol).join(", ")}`);
        const receipt = await submitter!.submitBatch(payloads.map((p) => p.payload));
        if (receipt) {
          console.log(`  Confirmed in block ${receipt.blockNumber}, gas used: ${receipt.gasUsed}`);
          for (const p of payloads) {
            lastTimestamps.set(p.symbol, p.ts);
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`  Batch submit error: ${summarizeEthersError(msg)}`);
      }
    }

    await sleep(config.updateIntervalMs);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
