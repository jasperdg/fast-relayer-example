# SEDA FAST Relayer

A relayer that polls the [SEDA FAST](https://docs.seda.xyz) API for oracle price data and pushes it on-chain to the FastAdapter contract. Uses the SEDA FAST signature directly — no re-signing needed.

## Prerequisites

Deploy the on-chain contracts from [seda-pricefeed-adapter](https://github.com/sedaprotocol/seda-pricefeed-adapter) to your destination EVM chain:

1. **Deploy FastProver** and register the SEDA FAST public key as a trusted signer:
   ```
   # Get the SEDA FAST public key
   curl https://fast-api.testnet.seda.xyz/info
   # → {"publicKey":"021eacf821d4d21ad61515fc1212ca75739730bf0abcf4925045e3ebde0f93a7e8"}

   # The derived Ethereum address for testnet is:
   # 0x593CEBb17C116D48d69b108711f2D8C419ed8758

   # Register it in FastProver:
   fastProver.addTrustedKey("0x593CEBb17C116D48d69b108711f2D8C419ed8758")
   ```

2. **Deploy FastAdapter** pointing to FastProver.

3. **Get a SEDA FAST API key** from the SEDA team.

## How It Works

```
SEDA FAST API (/execute)
       │
  { dataResult, signature }
       │
       ▼
  fast-relayer
  1. Keep result bytes unchanged (preserves signature hash)
  2. Build PriceUpdateBatch { programConfig, result, feedConfigs }
  3. Normalize signature v-value (0→27 for EVM)
  4. Submit: FastAdapter.updatePriceFeeds([signedPayload])
       │
       ▼
  FastAdapter (on-chain)
  → deriveResultId(result) → FastProver.verifyData() → store prices
```

The FastAdapter verifies the SEDA FAST signature by computing `SedaDataTypes.deriveResultId(result)` and checking it against the signature via FastProver. The relayer is a pure transport layer — it doesn't sign anything.

## Quick Start

```bash
# Install dependencies
npm install

# Copy and edit config
cp config.example.yaml config.yaml
# Edit config.yaml with your settings

# Set environment variables
export RELAYER_PRIVATE_KEY=0x...        # Wallet that pays gas
export SEDA_FAST_API_KEY=fast_main_...  # SEDA FAST API key

# Run (dry-run mode - no transactions)
npm run dry-run

# Run (live)
npm start
```

## Configuration

See `config.example.yaml` for a complete USDC/USD example. Key settings:

| Setting | Description |
|---|---|
| `sedaFast.apiUrl` | SEDA FAST API base URL |
| `oracleProgram.execProgramId` | Oracle Program to execute |
| `oracleProgram.execInputs` | Inputs passed to the Oracle Program |
| `feeds[].rawId` | Pyth feed ID for on-chain price mapping |
| `feeds[].expo` | Price exponent (e.g., -8 for 8 decimals) |
| `evm.fastAdapterAddress` | Deployed FastAdapter contract address |
| `updateIntervalMs` | Polling interval in milliseconds |
| `maxGasPriceGwei` | Max gas price cap |

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `RELAYER_PRIVATE_KEY` | Yes | Private key of the wallet that pays gas |
| `SEDA_FAST_API_KEY` | Yes | SEDA FAST API key (overrides config) |
| `DRY_RUN` | No | Set to `true` to skip transactions |
