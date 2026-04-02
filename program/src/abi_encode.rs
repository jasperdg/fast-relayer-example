/// Manual Solidity ABI encoding for SedaPriceUpdate[].
///
/// Encodes the type:
/// `tuple(bytes32 rawId, tuple(uint64 publishTime, int32 expo, int64 price, uint64 conf, int64 emaPrice, uint64 emaConf) priceInfo)[]`
///
/// This must match exactly what `abi.decode(result.result, (SedaPriceUpdate[]))` expects in FastAdapter.sol.

/// Represents a single SedaPriceUpdate for ABI encoding.
pub struct SedaPriceUpdate {
    pub raw_id: [u8; 32],
    pub publish_time: u64,
    pub expo: i32,
    pub price: i64,
    pub conf: u64,
    pub ema_price: i64,
    pub ema_conf: u64,
}

/// ABI-encode an array of SedaPriceUpdate as a Solidity dynamic array.
///
/// Layout:
/// ```text
/// [0x00..0x1f] offset to array data = 0x20
/// [0x20..0x3f] array length = N
/// [0x40..]     N * 224 bytes of element data
/// ```
pub fn encode_seda_price_updates(updates: &[SedaPriceUpdate]) -> Vec<u8> {
    // Each element: 7 words (rawId + 6 priceInfo fields) = 224 bytes
    let element_size = 7 * 32;
    let total_size = 32 + 32 + updates.len() * element_size; // offset + length + data
    let mut buf = Vec::with_capacity(total_size);

    // Offset to array data (always 0x20 for a single top-level dynamic array)
    buf.extend_from_slice(&pad_u256(32));

    // Array length
    buf.extend_from_slice(&pad_u256(updates.len() as u64));

    // Each element (all static types, no inner offsets needed)
    for update in updates {
        buf.extend_from_slice(&update.raw_id); // bytes32
        buf.extend_from_slice(&pad_u64(update.publish_time)); // uint64
        buf.extend_from_slice(&pad_i32(update.expo)); // int32
        buf.extend_from_slice(&pad_i64(update.price)); // int64
        buf.extend_from_slice(&pad_u64(update.conf)); // uint64
        buf.extend_from_slice(&pad_i64(update.ema_price)); // int64
        buf.extend_from_slice(&pad_u64(update.ema_conf)); // uint64
    }

    buf
}

/// Zero-pad a u64 into a left-padded 32-byte word (big-endian).
fn pad_u64(v: u64) -> [u8; 32] {
    let mut word = [0u8; 32];
    word[24..32].copy_from_slice(&v.to_be_bytes());
    word
}

/// Zero-pad a u64 used as a uint256 value (for offset/length).
fn pad_u256(v: u64) -> [u8; 32] {
    pad_u64(v)
}

/// Sign-extend an i32 into a left-padded 32-byte word (big-endian).
fn pad_i32(v: i32) -> [u8; 32] {
    let fill = if v < 0 { 0xFF } else { 0x00 };
    let mut word = [fill; 32];
    word[28..32].copy_from_slice(&v.to_be_bytes());
    word
}

/// Sign-extend an i64 into a left-padded 32-byte word (big-endian).
fn pad_i64(v: i64) -> [u8; 32] {
    let fill = if v < 0 { 0xFF } else { 0x00 };
    let mut word = [fill; 32];
    word[24..32].copy_from_slice(&v.to_be_bytes());
    word
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_pad_u64() {
        let result = pad_u64(1000);
        assert_eq!(result[31], 0xe8); // 1000 = 0x3e8
        assert_eq!(result[30], 0x03);
        assert!(result[..30].iter().all(|&b| b == 0));
    }

    #[test]
    fn test_pad_i32_positive() {
        let result = pad_i32(42);
        assert_eq!(result[31], 42);
        assert!(result[..31].iter().all(|&b| b == 0));
    }

    #[test]
    fn test_pad_i32_negative() {
        let result = pad_i32(-8);
        // -8 in big-endian i32 = 0xFFFFFFF8
        assert_eq!(result[28], 0xFF);
        assert_eq!(result[29], 0xFF);
        assert_eq!(result[30], 0xFF);
        assert_eq!(result[31], 0xF8);
        // Leading bytes should be 0xFF (sign-extended)
        assert!(result[..28].iter().all(|&b| b == 0xFF));
    }

    #[test]
    fn test_pad_i64_negative() {
        let result = pad_i64(-100);
        // Leading bytes 0xFF
        assert!(result[..24].iter().all(|&b| b == 0xFF));
        // Value bytes
        let val = i64::from_be_bytes(result[24..32].try_into().unwrap());
        assert_eq!(val, -100);
    }

    #[test]
    fn test_encode_single_update() {
        let update = SedaPriceUpdate {
            raw_id: [0xAA; 32],
            publish_time: 1700000000,
            expo: -8,
            price: 5000000000000, // $50,000.00 with expo -8
            conf: 100000000,
            ema_price: 4999000000000,
            ema_conf: 150000000,
        };

        let encoded = encode_seda_price_updates(&[update]);

        // Should be: 32 (offset) + 32 (length) + 224 (1 element) = 288 bytes
        assert_eq!(encoded.len(), 288);

        // Check offset = 0x20
        assert_eq!(encoded[31], 0x20);

        // Check length = 1
        assert_eq!(encoded[63], 0x01);

        // Check rawId starts at byte 64
        assert!(encoded[64..96].iter().all(|&b| b == 0xAA));
    }

    #[test]
    fn test_encode_multiple_updates() {
        let updates = vec![
            SedaPriceUpdate {
                raw_id: [0x01; 32],
                publish_time: 1000,
                expo: -8,
                price: 100,
                conf: 10,
                ema_price: 99,
                ema_conf: 11,
            },
            SedaPriceUpdate {
                raw_id: [0x02; 32],
                publish_time: 2000,
                expo: -6,
                price: 200,
                conf: 20,
                ema_price: 199,
                ema_conf: 21,
            },
        ];

        let encoded = encode_seda_price_updates(&updates);

        // 32 (offset) + 32 (length) + 2 * 224 (elements) = 512 bytes
        assert_eq!(encoded.len(), 512);

        // Length = 2
        assert_eq!(encoded[63], 0x02);
    }
}
