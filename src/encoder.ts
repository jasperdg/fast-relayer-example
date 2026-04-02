import { ethers } from "ethers";
import type { SedaFastResponse, RelayerConfig } from "./types.js";

/** ABI type for SedaDataTypes.Result */
const RESULT_ABI_TYPE =
  "tuple(bytes32 drId,uint128 gasUsed,uint64 blockHeight,uint64 blockTimestamp,bool consensus,uint8 exitCode,string version,bytes result,bytes paybackAddress,bytes sedaPayload)";

/** Structured payload ready for FastAdapter.updatePriceFeeds(drId, SignedPayload) */
export interface EncodedPayload {
  drId: string;
  data: string;
  signature: string;
}

/**
 * Encodes a SEDA FAST API response into components for FastAdapter.updatePriceFeeds(drId, SignedPayload).
 *
 * Returns { drId, data, signature } so the submitter can pass them as separate contract args.
 */
export function encodeSignedPayload(
  response: SedaFastResponse,
  _config: RelayerConfig,
): EncodedPayload {
  const dr = response.data.dataResult;

  const drId = ensureHexPrefix(dr.drId);

  const result = {
    drId,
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

  // ABI-encode the Result struct
  const data = ethers.AbiCoder.defaultAbiCoder().encode(
    [RESULT_ABI_TYPE],
    [result],
  );

  // Normalize signature v-value: SEDA FAST uses v=0/1, OpenZeppelin needs v=27/28
  const sigHex = response.data.signature.replace(/^0x/, "");
  const sigBuf = Buffer.from(sigHex, "hex");
  if (sigBuf.length === 65 && sigBuf[64] < 27) {
    sigBuf[64] += 27;
  }
  const signature = "0x" + sigBuf.toString("hex");

  return { drId, data, signature };
}

function ensureHexPrefix(hex: string): string {
  return hex.startsWith("0x") ? hex : "0x" + hex;
}
