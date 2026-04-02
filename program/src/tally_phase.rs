use anyhow::Result;
use seda_sdk_rs::{Process, get_reveals, log};

use crate::abi_encode::{SedaPriceUpdate, encode_seda_price_updates};
use crate::response::Response;

pub fn tally_phase() -> Result<()> {
    log!(
        "Pyth Hermes Fast Tally Phase - Version: {}",
        env!("CARGO_PKG_VERSION")
    );

    let reveals = get_reveals()?;

    if reveals.is_empty() {
        Process::error("No consensus among revealed results".as_bytes());
    }

    let response: Response = serde_json::from_slice(&reveals[0].body.reveal)?;

    if response.prices.is_empty() {
        Process::error("No prices in reveal".as_bytes());
    }

    let mut updates = Vec::with_capacity(response.prices.len());

    for entry in &response.prices {
        // Decode hex ID to bytes32
        let id_hex = entry.id.trim_start_matches("0x");
        let id_bytes = hex::decode(id_hex)?;
        if id_bytes.len() != 32 {
            anyhow::bail!("Pyth feed ID must be 32 bytes, got {}", id_bytes.len());
        }
        let mut raw_id = [0u8; 32];
        raw_id.copy_from_slice(&id_bytes);

        // Parse numeric fields from strings
        let price: i64 = entry.price.parse()?;
        let conf: u64 = entry.conf.parse()?;
        let ema_price: i64 = entry.ema_price.parse()?;
        let ema_conf: u64 = entry.ema_conf.parse()?;
        let publish_time = entry.publish_time as u64;

        updates.push(SedaPriceUpdate {
            raw_id,
            publish_time,
            expo: entry.expo,
            price,
            conf,
            ema_price,
            ema_conf,
        });
    }

    // ABI-encode as SedaPriceUpdate[] for FastAdapter.abi.decode()
    let encoded = encode_seda_price_updates(&updates);

    Process::success(&encoded);
}
