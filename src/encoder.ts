import { ethers } from "ethers";
import type { SedaFastResponse, RelayerConfig } from "./types.js";

/** ABI type for SedaDataTypes.Result (payload.data is now just the Result, no batch wrapper) */
const RESULT_ABI_TYPE =
  "tuple(bytes32 drId,uint128 gasUsed,uint64 blockHeight,uint64 blockTimestamp,bool consensus,uint8 exitCode,string version,bytes result,bytes paybackAddress,bytes sedaPayload)";

const SIGNED_PAYLOAD_ABI_TYPE = "tuple(bytes data, bytes signature)";

/**
 * Encodes a SEDA FAST API response into a SignedPayload for FastAdapter.updatePriceFeeds().
 *
 * The payload is now just: SignedPayload { data: ABI-encoded Result, signature: SEDA FAST signature }
 * No more PriceUpdateBatch wrapper — programConfig and feedConfigs are stored on-chain via drId registry.
 * The signed result.drId ties the data to the registered feed configuration.
 */
export function encodeSignedPayload(
  response: SedaFastResponse,
  _config: RelayerConfig,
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

  // ABI-encode just the Result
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

  return ethers.AbiCoder.defaultAbiCoder().encode(
    [SIGNED_PAYLOAD_ABI_TYPE],
    [{ data, signature }],
  );
}

function ensureHexPrefix(hex: string): string {
  return hex.startsWith("0x") ? hex : "0x" + hex;
}
