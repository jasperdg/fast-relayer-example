import { loadConfig } from "./config.js";
import { SedaFastClient } from "./seda-fast-client.js";
import { encodeSignedPayload } from "./encoder.js";
import { Submitter } from "./submitter.js";

const DRY_RUN = process.env.DRY_RUN === "true";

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
  console.log(`  Adapter: ${config.evm.fastAdapterAddress}`);
  console.log(`  Interval: ${config.updateIntervalMs}ms`);
  if (DRY_RUN) console.log(`  Mode: DRY RUN (no transactions)`);
  if (submitter) console.log(`  Relayer wallet: ${submitter.getAddress()}`);
  console.log();

  let lastTimestamp = 0;

  while (true) {
    try {
      // 1. Fetch from SEDA FAST
      console.log(`[${new Date().toISOString()}] Fetching from SEDA FAST...`);
      const response = await client.execute();

      const dr = response.data.dataResult;
      const ts = Number(dr.blockTimestamp);
      console.log(
        `  exitCode=${dr.exitCode}, timestamp=${ts}, result=${dr.result.slice(0, 20)}...`,
      );

      // 2. Skip if not newer
      if (ts <= lastTimestamp) {
        console.log(`  Skipping: timestamp ${ts} <= last ${lastTimestamp}`);
      } else {
        // 3. Encode SignedPayload
        const signedPayload = encodeSignedPayload(response, config);

        if (DRY_RUN) {
          console.log(`  [DRY RUN] Encoded payload (${signedPayload.length} chars)`);
          console.log(`  Signature: ${response.data.signature.slice(0, 20)}...`);
        } else {
          // 4. Check if paused
          if (await submitter!.isPaused()) {
            console.log(`  Contract is paused, skipping`);
          } else {
            // 5. Submit
            const receipt = await submitter!.submit(signedPayload);
            if (receipt) {
              console.log(
                `  Confirmed in block ${receipt.blockNumber}, gas used: ${receipt.gasUsed}`,
              );
              lastTimestamp = ts;
            }
          }
        }

        if (DRY_RUN) lastTimestamp = ts;
      }
    } catch (error) {
      console.error(
        `  Error:`,
        error instanceof Error ? error.message : error,
      );
    }

    await sleep(config.updateIntervalMs);
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
