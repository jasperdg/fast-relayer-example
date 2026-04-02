import type { SedaFastResponse, RelayerConfig, FeedConfig } from "./types.js";

export class SedaFastClient {
  private apiUrl: string;
  private apiKey: string;
  private execProgramId: string;

  constructor(config: RelayerConfig) {
    this.apiUrl = config.sedaFast.apiUrl;
    this.apiKey = config.sedaFast.apiKey;
    this.execProgramId = config.oracleProgram.execProgramId;
  }

  private summarizeError(text: string): string {
    try {
      const json = JSON.parse(text);
      const tag = json._tag || "Unknown";
      const dr = json.data?.dataResult;
      if (dr) {
        return `${tag} (exit code ${dr.exitCode}, consensus=${dr.consensus}, dr=${dr.drId?.slice(0, 16)}…)`;
      }
      return `${tag} (id=${json.data?.id})`;
    } catch {
      return text.length > 200 ? text.slice(0, 200) + "…" : text;
    }
  }

  async execute(feed: FeedConfig): Promise<SedaFastResponse> {
    const url = `${this.apiUrl}/execute`;
    const body = {
      execProgramId: this.execProgramId,
      execInputs: JSON.stringify(feed.execInputs),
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
      throw new Error(
        `SEDA FAST API error ${res.status}: ${this.summarizeError(text)}`,
      );
    }

    const data = (await res.json()) as SedaFastResponse;

    if (data.data.dataResult.exitCode !== 0) {
      throw new Error(
        `Oracle execution failed (exit code ${data.data.dataResult.exitCode}, dr=${data.data.dataResult.drId.slice(0, 16)}…)`,
      );
    }

    return data;
  }
}
