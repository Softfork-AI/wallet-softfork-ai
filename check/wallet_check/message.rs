//! What a wallet signs for Hyperliquid instead of a transaction. A wallet signs only the fields a message
//! declares, so this reads all of it as text, with its domain and types, and accepts nothing but the exact
//! text around the values it tells. That text is JSON with every object's names in order (records.ts).
use super::{hyperliquid::{word, Bytes}, Word, NONE};

pub const MOVES: u32 = 23; // USDC, whether to the perps balance rather than the spot one
pub const PAYS: u32 = 24; // the token's name, its id, amount, who is paid
pub const BRIDGES: u32 = 25; // USDC, whether from the spot balance rather than the perps one, to Mayan's contract on Arbitrum
pub const TRADING_KEYS: u32 = 26; // the key, or zero to remove it, and when it ends in milliseconds

/// A key's end is an hour after it was asked for. The rest is for a clock that is off.
const KEY_MS: u64 = 90 * 60_000;

/// Fields as a message declares them, each a name and its type.
macro_rules! fields {
    ($first:literal $kind:literal $(, $field:literal $type:literal)*) => { concat!(r#"[{"name":""#, $first, r#"","type":""#, $kind, r#""}"#,
        $(r#",{"name":""#, $field, r#"","type":""#, $type, r#""}"#,)* "]") };
}
/// The same for the domain, which every message describes in full.
macro_rules! domain {
    () => { fields!("name" "string", "version" "string", "chainId" "uint256", "verifyingContract" "address") };
}
pub(super) use {domain, fields};

/// What follows the values: the message's name and the type of each of its fields.
macro_rules! end {
    ($name:literal, $($field:literal $type:literal),*) => { concat!(r#"},"primaryType":"HyperliquidTransaction:"#, $name, r#"","types":{"EIP712Domain":"#, domain!(),
        r#","HyperliquidTransaction:"#, $name, r#"":"#, fields!($($field $type),*), "}}").as_bytes() };
}

type Reads = fn(&mut Bytes, u32) -> Option<[Word; 4]>;
const MESSAGES: [(u32, Reads, &[u8]); 4] = [
    (MOVES, moves, end!("UsdClassTransfer", "hyperliquidChain" "string", "amount" "string", "toPerp" "bool", "nonce" "uint64")),
    (PAYS, pays, end!("SendAsset", "hyperliquidChain" "string", "destination" "string", "sourceDex" "string", "destinationDex" "string",
        "token" "string", "amount" "string", "fromSubAccount" "string", "nonce" "uint64")),
    (BRIDGES, bridges, end!("SendToEvmWithData", "hyperliquidChain" "string", "token" "string", "amount" "string", "sourceDex" "string",
        "destinationRecipient" "string", "addressEncoding" "string", "destinationChainId" "uint32", "gasLimit" "uint64", "data" "bytes", "nonce" "uint64")),
    (TRADING_KEYS, trading_key, end!("ApproveAgent", "hyperliquidChain" "string", "agentAddress" "address", "agentName" "string", "nonce" "uint64")),
];

impl<'a> Bytes<'a> {
    /// Whether these come next. Only then does it move past them.
    pub(super) fn next(&mut self, bytes: &[u8]) -> bool {
        let rest = self.0.strip_prefix(bytes);
        self.0 = rest.unwrap_or(self.0);
        rest.is_some()
    }

    /// The bytes before the first that does not pass, at most so many of them.
    pub(super) fn run(&mut self, most: usize, passes: fn(&u8) -> bool) -> Option<&'a [u8]> {
        let length = self.0.iter().take(most + 1).position(|byte| !passes(byte))?;
        self.take(length).filter(|run| !run.is_empty())
    }

    /// The bytes themselves, with zeros after them.
    fn text(&mut self, passes: fn(&u8) -> bool) -> Option<Word> {
        let (run, mut word) = (self.run(32, passes)?, NONE);
        word[..run.len()].copy_from_slice(run);
        Some(word)
    }

    fn amount(&mut self) -> Option<Word> {
        self.text(|byte| byte.is_ascii_digit() || *byte == b'.')
    }

    pub(super) fn whole(&mut self) -> Option<u64> {
        let digits = self.run(16, u8::is_ascii_digit)?;
        Some(digits.iter().fold(0, |number, digit| number * 10 + u64::from(digit - b'0')))
    }

    /// `length` digits, at the end of a word. An address may have capitals, which are only its checksum.
    pub(super) fn hex(&mut self, length: usize) -> Option<Word> {
        let mut word = NONE;
        for (at, digit) in self.take(length)?.iter().enumerate() {
            let value = match digit {
                b'0'..=b'9' => digit - b'0',
                b'a'..=b'f' => digit - b'a' + 10,
                b'A'..=b'F' => digit - b'A' + 10,
                _ => return None,
            };
            word[32 - length / 2 + at / 2] |= if at % 2 == 0 { value << 4 } else { value };
        }
        Some(word)
    }

    /// Hyperliquid's network, and the number that makes the message one of a kind.
    fn network(&mut self) -> Option<()> {
        self.known(b"\"hyperliquidChain\":\"")?;
        matches!(self.take(7)?, b"Mainnet" | b"Testnet").then_some(())?;
        self.known(b"\",\"nonce\":")?;
        self.whole().map(|_| ())
    }
}

/// `now` is in seconds.
pub fn read(text: &[u8], now: u32) -> Option<(u32, [Word; 8])> {
    let mut text = Bytes(text);
    text.known(b"{\"domain\":{\"chainId\":")?;
    text.whole()?;
    text.known(b",\"name\":\"HyperliquidSignTransaction\",\"verifyingContract\":\"0x0000000000000000000000000000000000000000\",\"version\":\"1\"},\"message\":{")?;
    MESSAGES.iter().find_map(|(does, reads, end)| {
        let mut text = Bytes(text.0);
        let [first, second, third, fourth] = reads(&mut text, now)?;
        (text.0 == *end).then_some((*does, [first, second, third, fourth, NONE, NONE, NONE, NONE]))
    })
}

fn moves(text: &mut Bytes, _: u32) -> Option<[Word; 4]> {
    text.known(b"\"amount\":\"")?;
    let amount = text.amount()?;
    text.known(b"\",")?;
    text.network()?;
    text.known(b",\"toPerp\":")?;
    let to_perps = text.next(b"true");
    if !to_perps {
        text.known(b"false")?;
    }
    Some([amount, word(u64::from(to_perps)), NONE, NONE])
}

fn pays(text: &mut Bytes, _: u32) -> Option<[Word; 4]> {
    text.known(b"\"amount\":\"")?;
    let amount = text.amount()?;
    text.known(b"\",\"destination\":\"0x")?;
    let to = text.hex(40)?;
    text.known(b"\",\"destinationDex\":\"spot\",\"fromSubAccount\":\"\",")?;
    text.network()?;
    text.known(b",\"sourceDex\":\"spot\",\"token\":\"")?;
    let name = text.text(u8::is_ascii_alphanumeric)?;
    text.known(b":0x")?;
    let id = text.hex(32)?;
    text.known(b"\"")?;
    Some([name, id, amount, to])
}

/// Mayan's contract takes the USDC on Arbitrum, with 255 bytes that say where it goes on to. This does not read those.
fn bridges(text: &mut Bytes, _: u32) -> Option<[Word; 4]> {
    text.known(b"\"addressEncoding\":\"hex\",\"amount\":\"")?;
    let amount = text.amount()?;
    text.known(b"\",\"data\":\"0x")?;
    text.take(510)?.iter().all(|digit| matches!(digit, b'0'..=b'9' | b'a'..=b'f')).then_some(())?;
    text.known(b"\",\"destinationChainId\":3,\"destinationRecipient\":\"0xe087f468efaece33b6b9b15c9448b8268bc3efe4\",\"gasLimit\":")?;
    text.whole().filter(|gas| *gas <= 1_000_000)?;
    text.known(b",")?;
    text.network()?;
    text.known(b",\"sourceDex\":\"")?;
    let from_spot = text.next(b"spot");
    text.known(b"\",\"token\":\"USDC\"")?;
    Some([amount, word(u64::from(from_spot)), NONE, NONE])
}

fn trading_key(text: &mut Bytes, now: u32) -> Option<[Word; 4]> {
    let (key, ends) = key_and_end(text, now)?;
    text.network()?;
    Some([key, word(ends), NONE, NONE])
}

/// Hyperliquid reads the end of a key in its name, and gives one without it months.
fn key_and_end(text: &mut Bytes, now: u32) -> Option<(Word, u64)> {
    text.known(b"\"agentAddress\":\"0x")?;
    let key = text.hex(40)?;
    text.known(b"\",\"agentName\":\"softfork-web")?;
    let ends = if text.next(b" valid_until ") { text.whole()? } else { 0 };
    text.known(b"\",")?;
    let now = u64::from(now) * 1_000;
    (key == NONE || now < ends && ends <= now + KEY_MS).then_some((key, ends))
}

/// `text` with any bytes wherever it has an underscore.
#[cfg(kani)]
pub(super) fn any<const N: usize>(text: &[u8; N]) -> [u8; N] {
    let mut bytes: [u8; N] = kani::any();
    for (byte, known) in bytes.iter_mut().zip(text) {
        if *known != b'_' {
            *byte = *known;
        }
    }
    bytes
}

#[cfg(kani)]
mod proofs {
    use super::*;

    #[kani::proof]
    #[kani::unwind(90)]
    fn a_move_between_balances_is_read_as_signed() {
        let text = any(b"\"amount\":\"____\",\"hyperliquidChain\":\"_______\",\"nonce\":__,\"toPerp\":____");
        let mut rest = Bytes(&text);
        let read = moves(&mut rest, kani::any()).filter(|_| rest.0.is_empty());
        if let Some([amount, to_perps, ..]) = read {
            assert!(amount[..4] == text[10..14] && amount[4..] == NONE[4..]);
            assert!(to_perps == word(1) && text[65..] == *b"true");
        }
        kani::cover!(read.is_some(), "a move is accepted");
    }

    #[kani::proof]
    #[kani::unwind(42)]
    fn an_address_is_read_digit_for_digit() {
        let (text, at): ([u8; 40], usize) = (kani::any(), kani::any());
        kani::assume(at < 40);
        let read = Bytes(&text).hex(40);
        if let Some(word) = read {
            let byte = word[12 + at / 2];
            assert!(word[..12] == NONE[..12] && b"0123456789abcdef"[usize::from(if at % 2 == 0 { byte >> 4 } else { byte & 15 })] == text[at].to_ascii_lowercase());
        }
        kani::cover!(read.is_some(), "an address is accepted");
    }

    #[kani::proof]
    #[kani::unwind(230)]
    fn a_payment_on_hyperliquid_is_read_as_signed() {
        let text = any(b"\"amount\":\"10.5\",\"destination\":\"0x__44444444444444444444444444444444444444\",\"destinationDex\":\"____\",\"fromSubAccount\":\"\",\"hyperliquidChain\":\"Mainnet\",\"nonce\":1,\"sourceDex\":\"____\",\"token\":\"USOL:0x49b67c39f5566535de22b29b0e51e685\"");
        let mut rest = Bytes(&text);
        let read = pays(&mut rest, kani::any()).filter(|_| rest.0.is_empty());
        if let Some([name, id, amount, to]) = read {
            let end = text.len();
            assert!(amount[..4] == *b"10.5" && amount[4..] == NONE[4..]);
            assert!(to[13..] == [0x44; 19] && to[..12] == NONE[..12] && Some(to[12]) == Bytes(&text[33..]).hex(2).map(|byte| byte[31]));
            assert!(name[..4] == *b"USOL" && name[4..] == NONE[4..] && id[16] == 0x49 && id[31] == 0x85);
            assert!(text[93..97] == *b"spot" && text[end - 55..][..4] == *b"spot");
        }
        kani::cover!(read.is_some(), "a payment is accepted");
    }

    /// Nothing but a key's removal passes without an end to come, and none lasts longer than the hour and a half allowed.
    #[kani::proof]
    #[kani::unwind(125)]
    fn a_trading_key_never_outlasts_its_time() {
        let text = any(b"\"agentAddress\":\"0x00000000000000000000000000000000000000__\",\"agentName\":\"softfork-web valid_until 1798390000000\",");
        let now: u32 = kani::any();
        let mut rest = Bytes(&text);
        let read = key_and_end(&mut rest, now).filter(|_| rest.0.is_empty());
        if let Some((key, ends)) = read {
            assert!((key == NONE) == (text[56..58] == *b"00"));
            assert!(ends == 1_798_390_000_000 && (key == NONE || u64::from(now) * 1_000 < ends && ends <= u64::from(now) * 1_000 + KEY_MS));
        }
        kani::cover!(read.is_some_and(|(key, _)| key != NONE), "a key is accepted");
    }
}
