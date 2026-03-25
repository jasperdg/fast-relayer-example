/** Mirrors SedaDataTypes.Result in Solidity */
export interface SedaResult {
  drId: string;
  gasUsed: string;
  blockHeight: string;
  blockTimestamp: string;
  consensus: boolean;
  exitCode: number;
  version: string;
  result: string; // hex-encoded raw oracle output
  paybackAddress: string;
  sedaPayload: string;
}

/** Mirrors FastStructs.ProgramConfig */
export interface ProgramConfig {
  execProgramId: string;
  tallyProgramId: string;
}

/** Mirrors FastStructs.FeedConfig */
export interface FeedConfig {
  rawId: string;
  expo: number;
}

/** SEDA FAST API response from POST /execute */
export interface SedaFastResponse {
  _tag: string;
  data: {
    id: string;
    requestId: string;
    dataRequest: {
      execProgramId: string;
      tallyProgramId: string;
      execInputs: string;
      [key: string]: unknown;
    };
    dataResult: SedaResult;
    signature: string;
    result: string;
    [key: string]: unknown;
  };
}

/** Relayer configuration loaded from YAML */
export interface RelayerConfig {
  sedaFast: {
    apiUrl: string;
    apiKey: string;
  };
  oracleProgram: {
    execProgramId: string;
    tallyProgramId: string;
    execInputs: Record<string, unknown>;
  };
  feeds: Array<{
    symbol: string;
    rawId: string;
    expo: number;
  }>;
  evm: {
    rpcUrl: string;
    chainId: number;
    fastAdapterAddress: string;
  };
  updateIntervalMs: number;
  maxGasPriceGwei: number;
}
