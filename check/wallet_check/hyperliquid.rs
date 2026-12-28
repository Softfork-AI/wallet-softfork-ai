//! What a Hyperliquid trading key is about to sign. The key signs a hash, so these are the bytes
//! that hash is of: one MessagePack action in the official SDK's field order, its number and its end.
use super::{Word, NONE};

pub const ORDERS: u32 = 14;
pub const CANCELS: u32 = 15;
pub const LEVERAGES: u32 = 16;
/// An action ends this long after the time its number names.
const LIFETIME_MS: u64 = 120_000;
/// Spot markets are numbered from here, perps below.
const SPOT: u64 = 10_000;
/// Markets that others run are numbered from here. A sale there could open a position.
const OTHERS: u64 = 100_000;

pub(super) struct Bytes<'a>(pub(super) &'a [u8]);

impl<'a> Bytes<'a> {
    pub(super) fn take(&mut self, length: usize) -> Option<&'a [u8]> {
        if self.0.len() < length {
            return None;
        }
        let (taken, rest) = self.0.split_at(length);
        self.0 = rest;
        Some(taken)
    }

    pub(super) fn known(&mut self, bytes: &[u8]) -> Option<()> {
        (self.take(bytes.len())? == bytes).then_some(())
    }

    fn flag(&mut self) -> Option<bool> {
        match self.take(1)? {
            [0xc2] => Some(false),
            [0xc3] => Some(true),
            _ => None,
        }
    }

    fn number(&mut self) -> Option<u64> {
        let length = match self.take(1)? {
            [small @ ..=0x7f] => return Some(u64::from(*small)),
            [size @ 0xcc..=0xcf] => 1 << (size - 0xcc),
            _ => return None,
        };
        Some(self.take(length)?.iter().fold(0, |number, byte| number << 8 | u64::from(*byte)))
    }

    fn market(&mut self) -> Option<u64> {
        self.number().filter(|market| *market < OTHERS)
    }

    /// A plain decimal, such as a price.
    fn decimal(&mut self) -> Option<Word> {
        let [size @ 0xa1..=0xbf] = self.take(1)? else { return None };
        let digits = self.take(usize::from(size - 0xa0))?;
        let mut word = NONE;
        word[..digits.len()].copy_from_slice(digits);
        digits.iter().all(|digit| digit.is_ascii_digit() || *digit == b'.').then_some(word)
    }
}

pub(super) const fn word(number: u64) -> Word {
    let mut word = NONE;
    word.split_at_mut(24).1.copy_from_slice(&number.to_be_bytes());
    word
}

pub fn read(bytes: &[u8]) -> Option<(u32, [Word; 8])> {
    let mut bytes = Bytes(bytes);
    let fields = *bytes.take(1)?.first()?;
    bytes.known(b"\xa4type")?;
    let (does, facts) = match fields {
        0x83 => order(&mut bytes)?,
        0x82 => {
            bytes.known(b"\xa6cancel\xa7cancels\x91\x82\xa1a")?;
            let market = bytes.market()?;
            bytes.known(b"\xa1o")?;
            (CANCELS, [word(market), word(bytes.number()?), NONE, NONE, NONE, NONE, NONE, NONE])
        }
        0x84 => {
            bytes.known(b"\xaeupdateLeverage\xa5asset")?;
            let market = bytes.market()?;
            bytes.known(b"\xa7isCross\xc3\xa8leverage")?;
            (LEVERAGES, [word(market), word(bytes.number()?), NONE, NONE, NONE, NONE, NONE, NONE])
        }
        _ => return None,
    };
    let number = u64::from_be_bytes(bytes.take(8)?.try_into().ok()?);
    bytes.known(&[0, 0])?;
    let end = u64::from_be_bytes(bytes.take(8)?.try_into().ok()?);
    (bytes.0.is_empty() && number.checked_add(LIFETIME_MS) == Some(end)).then_some((does, facts))
}

fn order(bytes: &mut Bytes) -> Option<(u32, [Word; 8])> {
    bytes.known(b"\xa5order\xa6orders\x91")?;
    let named = match bytes.take(1)? {
        [0x86] => false,
        [0x87] => true,
        _ => return None,
    };
    bytes.known(b"\xa1a")?;
    let market = bytes.market()?;
    bytes.known(b"\xa1b")?;
    let buys = bytes.flag()?;
    bytes.known(b"\xa1p")?;
    let price = bytes.decimal()?;
    bytes.known(b"\xa1s")?;
    let size = bytes.decimal()?;
    bytes.known(b"\xa1r")?;
    let closes = bytes.flag()?;
    // An order that opens may rest. One that closes or sells a token ends at once.
    let spot = market >= SPOT;
    bytes.known(if closes || spot { b"\xa1t\x81\xa5limit\x81\xa3tif\xa3Ioc" } else { b"\xa1t\x81\xa5limit\x81\xa3tif\xa3Gtc" })?;
    if spot && (buys || closes) {
        return None;
    }
    if named {
        // Softfork's own name for the order, by which it finds it again.
        bytes.known(b"\xa1c\xd9\x22")?;
        bytes.take(34)?;
    }
    bytes.known(b"\xa8grouping\xa2na")?;
    Some((ORDERS, [word(market), word(u64::from(buys)), price, size, word(u64::from(closes)), NONE, NONE, NONE]))
}

#[cfg(kani)]
mod proofs {
    use super::*;

    /// Whatever the bytes are, an accepted order says its market, side, price and size, a token is only
    /// ever sold, and the action ends two minutes after its number.
    #[kani::proof]
    #[kani::unwind(40)]
    fn a_trading_key_order_is_read_as_signed() {
        let (market, buys, closes): ([u8; 4], bool, bool) = (kani::any(), kani::any(), kani::any());
        let (price, size, limit): ([u8; 4], [u8; 4], [u8; 3]) = (kani::any(), kani::any(), kani::any());
        let (number, end): ([u8; 8], [u8; 8]) = (kani::any(), kani::any());
        let mut bytes = *b"\x83\xa4type\xa5order\xa6orders\x91\x86\xa1a\xce____\xa1b_\xa1p\xa4____\xa1s\xa4____\xa1r_\xa1t\x81\xa5limit\x81\xa3tif\xa3___\xa8grouping\xa2na________\0\0________";
        (bytes[30], bytes[47]) = (0xc2 + u8::from(buys), 0xc2 + u8::from(closes));
        for at in 0..8 {
            (bytes[78 + at], bytes[88 + at]) = (number[at], end[at]);
        }
        for at in 0..4 {
            (bytes[24 + at], bytes[34 + at], bytes[41 + at]) = (market[at], price[at], size[at]);
        }
        (bytes[63], bytes[64], bytes[65]) = (limit[0], limit[1], limit[2]);
        let (market, read) = (u64::from(u32::from_be_bytes(market)), read(&bytes));
        if let Some((does, facts)) = read {
            assert!(does == ORDERS && market < OTHERS && facts[0] == word(market) && facts[1] == word(u64::from(buys)) && facts[4] == word(u64::from(closes)));
            assert!(facts[2][..4] == price && facts[2][4..] == NONE[4..] && facts[3][..4] == size && facts[3][4..] == NONE[4..]);
            assert!(u64::from_be_bytes(end) - u64::from_be_bytes(number) == LIFETIME_MS);
            assert!(market < SPOT && limit == if closes { *b"Ioc" } else { *b"Gtc" } || !buys && !closes && limit == *b"Ioc");
        }
        kani::cover!(read.is_some() && buys, "a buy is accepted");
        kani::cover!(read.is_some() && market >= SPOT, "a sale of a token is accepted");
    }
}
