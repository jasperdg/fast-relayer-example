use serde::{Deserialize, Serialize};

/// Price data for a single Pyth feed, carrying all fields needed for SedaPriceUpdate ABI encoding.
#[derive(Serialize, Deserialize)]
pub struct PriceEntry {
    /// Pyth feed ID (hex, no 0x prefix, 64 chars = 32 bytes)
    pub id: String,
    /// Price value (i64 as string, from Hermes `price.price`)
    pub price: String,
    /// Confidence interval (u64 as string, from Hermes `price.conf`)
    pub conf: String,
    /// Exponent (from Hermes `price.expo`)
    pub expo: i32,
    /// Publish time in seconds (from Hermes `price.publish_time`)
    pub publish_time: i64,
    /// EMA price (i64 as string, from Hermes `ema_price.price`)
    pub ema_price: String,
    /// EMA confidence (u64 as string, from Hermes `ema_price.conf`)
    pub ema_conf: String,
}

/// Response passed from execution phase to tally phase via JSON serialization.
#[derive(Serialize, Deserialize)]
pub struct Response {
    pub prices: Vec<PriceEntry>,
}
