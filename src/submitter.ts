import { ethers } from "ethers";
import type { RelayerConfig } from "./types.js";
import type { EncodedPayload } from "./encoder.js";

const FAST_ADAPTER_ABI = [
  "function updatePriceFeeds(bytes[] calldata updateData) external",
  "function paused() external view returns (bool)",
];

export class Submitter {
  private wallet: ethers.Wallet;
  private contract: ethers.Contract;
  private maxGasPriceGwei: number;

  constructor(config: RelayerConfig) {
    const provider = new ethers.JsonRpcProvider(config.evm.rpcUrl);
    this.wallet = new ethers.Wallet(process.env.RELAYER_PRIVATE_KEY!, provider);
    this.contract = new ethers.Contract(
      config.evm.fastAdapterAddress,
      FAST_ADAPTER_ABI,
      this.wallet,
    );
    this.maxGasPriceGwei = config.maxGasPriceGwei || 50;
  }

  async submitBatch(
    payloads: EncodedPayload[],
  ): Promise<ethers.TransactionReceipt | null> {
    if (payloads.length === 0) return null;

    const feeData = await this.wallet.provider!.getFeeData();
    const maxGasWei = ethers.parseUnits(String(this.maxGasPriceGwei), "gwei");
    if (feeData.gasPrice && feeData.gasPrice > maxGasWei) {
      console.warn(
        `Gas price ${ethers.formatUnits(feeData.gasPrice, "gwei")} gwei exceeds cap ${this.maxGasPriceGwei} gwei, skipping`,
      );
      return null;
    }

    const updateData = payloads.map((p) =>
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["tuple(bytes data, bytes signature)"],
        [{ data: p.data, signature: p.signature }],
      ),
    );

    try {
      await this.contract.updatePriceFeeds.staticCall(updateData);
    } catch (simErr: unknown) {
      const reason =
        simErr instanceof Error ? simErr.message : String(simErr);
      const short = reason.length > 300 ? reason.slice(0, 300) + "…" : reason;
      throw new Error(`Simulation reverted: ${short}`);
    }

    const tx = await this.contract.updatePriceFeeds(updateData);
    console.log(`  tx submitted: ${tx.hash}`);
    const receipt = await tx.wait();
    return receipt;
  }

  async isPaused(): Promise<boolean> {
    return this.contract.paused();
  }

  getAddress(): string {
    return this.wallet.address;
  }
}
