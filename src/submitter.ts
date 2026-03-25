import { ethers } from "ethers";
import type { RelayerConfig } from "./types.js";

const FAST_ADAPTER_ABI = [
  "function updatePriceFeeds(bytes[] calldata updateData) external payable",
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

  async submit(
    signedPayload: string,
  ): Promise<ethers.TransactionReceipt | null> {
    // Check gas price
    const feeData = await this.wallet.provider!.getFeeData();
    const maxGasWei = ethers.parseUnits(String(this.maxGasPriceGwei), "gwei");
    if (feeData.gasPrice && feeData.gasPrice > maxGasWei) {
      console.warn(
        `Gas price ${ethers.formatUnits(feeData.gasPrice, "gwei")} gwei exceeds cap ${this.maxGasPriceGwei} gwei, skipping`,
      );
      return null;
    }

    const tx = await this.contract.updatePriceFeeds([signedPayload]);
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
