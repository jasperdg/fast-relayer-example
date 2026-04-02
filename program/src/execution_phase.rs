use anyhow::Result;
use seda_sdk_rs::{HttpFetchMethod, HttpFetchOptions, Process, log, proxy_http_fetch};
use serde::Deserialize;

use crate::response::{PriceEntry, Response};

// Proxy configuration for Pyth Hermes
const TESTNET_PROXY_URL: &str = "http://pyth.proxy.testnet.seda.xyz/proxy/";
const TESTNET_PROXY_PUBLIC_KEY: &str =
    "033ed60cfdeb7e91f718bf28e514e5c2f2990400b4643e86856e530de9b46dfb47";

const MAINNET_PROXY_URL: &str = "http://pyth.proxy.mainnet.seda.xyz/proxy/";
const MAINNET_PROXY_PUBLIC_KEY: &str =
    "03a7678f4709b482ff5856b61d3ad404b11c3e66c1c185ad4ecd6f5713f7866799";

#[derive(Deserialize)]
struct ExecutionInputs {
    /// One or more Pyth feed IDs (hex, no 0x prefix)
    ids: Vec<String>,
    /// "testnet" or "mainnet"
    #[serde(default = "default_network")]
    network: String,
}

fn default_network() -> String {
    "testnet".to_string()
}

// Hermes API response types
#[derive(Deserialize)]
struct HermesPriceData {
    price: String,
    conf: String,
    expo: i32,
    publish_time: i64,
}

#[derive(Deserialize)]
struct HermesParsedEntry {
    id: String,
    price: HermesPriceData,
    ema_price: HermesPriceData,
}

#[derive(Deserialize)]
struct HermesResponse {
    parsed: Vec<HermesParsedEntry>,
}

pub fn execution_phase() -> Result<()> {
    log!(
        "Pyth Hermes Fast Execution Phase - Version: {}",
        env!("CARGO_PKG_VERSION")
    );

    let inputs = serde_json::from_slice::<ExecutionInputs>(&Process::get_inputs())?;

    if inputs.ids.is_empty() {
        anyhow::bail!("No Pyth feed IDs provided");
    }

    let (proxy_url, proxy_public_key) = match inputs.network.as_str() {
        "mainnet" => (MAINNET_PROXY_URL, MAINNET_PROXY_PUBLIC_KEY),
        _ => (TESTNET_PROXY_URL, TESTNET_PROXY_PUBLIC_KEY),
    };

    // Build URL: price/latest?ids[]=ID1&ids[]=ID2
    let ids_param = inputs.ids.join("&ids[]=");
    let url = format!("{proxy_url}price/latest?ids[]={ids_param}");

    log!("Fetching from: {url}");

    let http_response = proxy_http_fetch(
        url,
        Some(proxy_public_key.to_string()),
        Some(HttpFetchOptions {
            method: HttpFetchMethod::Get,
            headers: Default::default(),
            body: None,
            timeout_ms: Some(5_000),
        }),
    );

    if http_response.status < 200 || http_response.status >= 300 {
        anyhow::bail!(
            "Pyth Hermes fetch failed with status {}",
            http_response.status
        );
    }

    let hermes: HermesResponse = serde_json::from_slice(&http_response.bytes)?;

    if hermes.parsed.len() != inputs.ids.len() {
        anyhow::bail!(
            "Expected {} feeds, got {}",
            inputs.ids.len(),
            hermes.parsed.len()
        );
    }

    let prices = hermes
        .parsed
        .into_iter()
        .map(|entry| PriceEntry {
            id: entry.id,
            price: entry.price.price,
            conf: entry.price.conf,
            expo: entry.price.expo,
            publish_time: entry.price.publish_time,
            ema_price: entry.ema_price.price,
            ema_conf: entry.ema_price.conf,
        })
        .collect();

    let response = Response { prices };

    Process::success(&serde_json::to_vec(&response)?);
}
