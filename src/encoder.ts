import { ethers } from "ethers";
import type { SedaFastResponse, RelayerConfig } from "./types.js";

/** ABI type for PriceUpdateBatch (with feedConfigs) */
const BATCH_ABI_TYPE =
  "tuple(tuple(bytes32 execProgramId,bytes32 tallyProgramId) programConfig,tuple(bytes32 drId,uint128 gasUsed,uint64 blockHeight,uint64 blockTimestamp,bool consensus,uint8 exitCode,string version,bytes result,bytes paybackAddress,bytes sedaPayload) result,tuple(bytes32 rawId,int32 expo)[] feedConfigs)";

const SIGNED_PAYLOAD_ABI_TYPE = "tuple(bytes data, bytes signature)";

/**
 * Encodes a SEDA FAST API response into a SignedPayload for FastAdapter.updatePriceFeeds().
 *
 * - Keeps result.result as raw bytes (preserves deriveResultId hash)
 * - Passes SEDA FAST signature directly (no re-signing)
 * - Normalizes signature v-value from 0/1 to 27/28 for OpenZeppelin ECDSA
 */
export function encodeSignedPayload(
  response: SedaFastResponse,
  config: RelayerConfig,
): string {
  const dr = response.data.dataResult;

  const result = {
    drId: ensureHexPrefix(dr.drId),
    gasUsed: BigInt(dr.gasUsed),
    blockHeight: BigInt(dr.blockHeight),
    blockTimestamp: BigInt(dr.blockTimestamp),
    consensus: dr.consensus,
    exitCode: dr.exitCode,
    version: dr.version,
    result: ensureHexPrefix(dr.result),
    paybackAddress: dr.paybackAddress ? ensureHexPrefix(dr.paybackAddress) : "0x",
    sedaPayload: dr.sedaPayload ? ensureHexPrefix(dr.sedaPayload) : "0x",
  };

  const batch = {
    programConfig: {
      execProgramId: ensureHexPrefix(config.oracleProgram.execProgramId),
      tallyProgramId: ensureHexPrefix(
        config.oracleProgram.tallyProgramId || config.oracleProgram.execProgramId,
      ),
    },
    result,
    feedConfigs: config.feeds.map((f) => ({
      rawId: f.rawId,
      expo: f.expo,
    })),
  };

  // ABI-encode the batch as payload.data
  const data = ethers.AbiCoder.defaultAbiCoder().encode(
    [BATCH_ABI_TYPE],
    [batch],
  );

  // Normalize signature v-value: SEDA FAST uses v=0/1, OpenZeppelin needs v=27/28
  const sigHex = response.data.signature.replace(/^0x/, "");
  const sigBuf = Buffer.from(sigHex, "hex");
  if (sigBuf.length === 65 && sigBuf[64] < 27) {
    sigBuf[64] += 27;
  }
  const signature = "0x" + sigBuf.toString("hex");

  return ethers.AbiCoder.defaultAbiCoder().encode(
    [SIGNED_PAYLOAD_ABI_TYPE],
    [{ data, signature }],
  );
}

function ensureHexPrefix(hex: string): string {
  return hex.startsWith("0x") ? hex : "0x" + hex;
}
