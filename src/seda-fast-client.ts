import type { SedaFastResponse, RelayerConfig } from "./types.js";

export class SedaFastClient {
  private apiUrl: string;
  private apiKey: string;
  private execProgramId: string;
  private execInputs: string;

  constructor(config: RelayerConfig) {
    this.apiUrl = config.sedaFast.apiUrl;
    this.apiKey = config.sedaFast.apiKey;
    this.execProgramId = config.oracleProgram.execProgramId;
    // Send execInputs as JSON string directly (API handles encoding)
    this.execInputs = JSON.stringify(config.oracleProgram.execInputs);
  }

  async execute(): Promise<SedaFastResponse> {
    const url = `${this.apiUrl}/execute`;
    const body = {
      execProgramId: this.execProgramId,
      execInputs: this.execInputs,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`SEDA FAST API error ${res.status}: ${text}`);
    }

    const data = (await res.json()) as SedaFastResponse;

    if (data.data.dataResult.exitCode !== 0) {
      throw new Error(
        `Oracle execution failed with exit code ${data.data.dataResult.exitCode}`,
      );
    }

    return data;
  }
}
