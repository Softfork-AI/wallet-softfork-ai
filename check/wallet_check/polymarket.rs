//! What a wallet signs for Polymarket: an order, or calls its owner's Polymarket account makes on
//! Polygon. Both are read as message.rs reads Hyperliquid's, all of the text and nothing but its values.
use super::{address, hyperliquid::Bytes, message::{domain, fields}, number, Word, NONE};

pub const BUYS: u32 = 33; // the account, the most it pays, the least it gets, and the shares' number as text in three words
pub const SELLS: u32 = 34; // the same
pub const OPENS: u32 = 35; // the account
pub const WITHDRAWS: u32 = 36; // the account, who is paid, amount
pub const COLLECTS: u32 = 37; // the account, the market, any operator the Safe approves

/// Polymarket's dollar, and the contracts that hold the shares of its older and its newer markets.
const DOLLAR: Word = address("c011a7e12a19f7b1f670d46f03b03f3342e82dfb");
const OLDER_SHARES: Word = address("4d97dcd97ec945f40cf65f87097ace5ea0476045");
const NEWER_SHARES: Word = address("006f54f7f9a22e0000cc2ab60031000000ae9fef");
/// Where its markets trade: older ones, older ones of many outcomes, and newer ones.
const STANDARD: Word = address("e111180000d2663c0091e4f400237545b87b996b");
const MANY: Word = address("e2222d279d744050d28e00520010520000310f59");
const NEWER: Word = address("e3333700ca9d93003f00f0f71f8515005f6c00aa");
const MANY_ADAPTER: Word = address("d91e80cf2e7be2e162c6513ced06f1dd0da35296");
/// What pays out a settled market: two for older ones, and one for newer ones.
const COLLECTORS: [Word; 2] = [address("ada100db00ca00073811820692005400218fce1f"), address("ada2005600dec949baf300f4c6120000bdb6eaab")];
const ROUTER: Word = address("12121212006e4cd160d18e3f00711da5c3372600");
const MULTISEND: Word = address("a238cbeb142c10ef7ad8442c6d1f9e89e07e7761");

const ALL: Word = [0xff; 32];
const ONE: Word = number(1);
const TWO: Word = number(2);
const FOUR_WORDS: Word = number(128);
/// An account's calls run for ten minutes after they were asked for. The rest is for a clock that is off.
const CALLS_SECONDS: u64 = 60 * 60;

macro_rules! order_fields {
    () => { fields!("salt" "uint256", "maker" "address", "signer" "address", "tokenId" "uint256", "makerAmount" "uint256", "takerAmount" "uint256",
        "side" "uint8", "signatureType" "uint8", "timestamp" "uint256", "metadata" "bytes32", "builder" "bytes32") };
}
const ORDER_END: &[u8] = concat!(r#"},"primaryType":"Order","types":{"EIP712Domain":"#, domain!(), r#","Order":"#, order_fields!(), "}}").as_bytes();
const ACCOUNT_ORDER_END: &[u8] = concat!(r#"","version":"1"},"primaryType":"TypedDataSign","types":{"EIP712Domain":"#, domain!(), r#","Order":"#, order_fields!(), r#","TypedDataSign":"#,
    fields!("contents" "Order", "name" "string", "version" "string", "chainId" "uint256", "verifyingContract" "address", "salt" "bytes32"), "}}").as_bytes();
const CALLS_END: &[u8] = concat!(r#""},"primaryType":"Batch","types":{"Batch":"#, fields!("wallet" "address", "nonce" "uint256", "deadline" "uint256", "calls" "Call[]"),
    r#","Call":"#, fields!("target" "address", "value" "uint256", "data" "bytes"), r#","EIP712Domain":"#, domain!(), "}}").as_bytes();

type Read = (u32, [Word; 8]);

/// `now` is in seconds.
pub fn read(text: &[u8], now: u32) -> Option<Read> {
    order(&mut Bytes(text)).or_else(|| calls(&mut Bytes(text), now)).or_else(|| safe(&mut Bytes(text)))
}

fn order(text: &mut Bytes) -> Option<Read> {
    text.known(b"{\"domain\":{\"chainId\":137,\"name\":\"Polymarket CTF Exchange\",\"verifyingContract\":\"0x")?;
    let version: &[u8] = match text.hex(40)? {
        STANDARD | MANY => b"2",
        NEWER => b"3",
        _ => return None,
    };
    text.known(b"\",\"version\":\"")?;
    text.known(version)?;
    text.known(b"\"},\"message\":{")?;
    // An account of the newer kind signs around the order, which is then good for that account alone.
    let around = text.next(b"\"chainId\":137,\"contents\":{");
    let read = terms(text, around)?;
    if around {
        text.known(b"},\"name\":\"DepositWallet\",\"salt\":\"0x")?;
        zero(text)?;
        text.known(b"\",\"verifyingContract\":\"0x")?;
        (text.hex(40)? == read.1[0]).then_some(())?;
    }
    (text.0 == if around { ACCOUNT_ORDER_END } else { ORDER_END }).then_some(read)
}

/// `builder` would name someone for a part of the fee, so it must be empty.
fn terms(text: &mut Bytes, by_account: bool) -> Option<Read> {
    text.known(b"\"builder\":\"0x")?;
    zero(text)?;
    text.known(b"\",\"maker\":\"0x")?;
    let account = text.hex(40)?;
    text.known(b"\",\"makerAmount\":\"")?;
    let gives = text.whole()?;
    text.known(b"\",\"metadata\":\"0x")?;
    zero(text)?;
    text.known(b"\",\"salt\":\"")?;
    text.whole()?;
    text.known(b"\",\"side\":")?;
    let does = match text.take(1)? { b"0" => BUYS, b"1" => SELLS, _ => return None };
    text.known(if by_account { b",\"signatureType\":3,\"signer\":\"0x" } else { b",\"signatureType\":2,\"signer\":\"0x" })?;
    let signer = text.hex(40)?;
    (!by_account || signer == account).then_some(())?;
    text.known(b"\",\"takerAmount\":\"")?;
    let gets = text.whole()?;
    text.known(b"\",\"timestamp\":\"")?;
    text.whole()?;
    text.known(b"\",\"tokenId\":\"")?;
    let digits = text.run(78, u8::is_ascii_digit)?;
    text.known(b"\"")?;
    let mut shares = [NONE; 3];
    for (at, digit) in digits.iter().enumerate() {
        shares[at / 32][at % 32] = *digit;
    }
    let [first, second, third] = shares;
    Some((does, [account, whole(gives), whole(gets), first, second, third, NONE, NONE]))
}

fn whole(value: u64) -> Word { super::hyperliquid::word(value) }

fn zero(text: &mut Bytes) -> Option<()> {
    (text.hex(64)? == NONE).then_some(())
}

fn calls(text: &mut Bytes, now: u32) -> Option<Read> {
    text.known(b"{\"domain\":{\"chainId\":137,\"name\":\"DepositWallet\",\"verifyingContract\":\"0x")?;
    let account = text.hex(40)?;
    text.known(b"\",\"version\":\"1\"},\"message\":{\"calls\":[")?;
    let mut read = call(text)?;
    while text.next(b",") {
        let next = call(text)?;
        // Permissions come first, and then only what collects one market. A payment stands alone.
        (read.0 != WITHDRAWS && next == read || read.0 == OPENS && next.0 == COLLECTS).then_some(())?;
        read = next;
    }
    text.known(b"],")?;
    until(text, now)?;
    text.known(b",\"wallet\":\"0x")?;
    (text.hex(40)? == account && text.0 == CALLS_END).then_some(())?;
    let (does, [one, other]) = read;
    Some((does, [account, one, other, NONE, NONE, NONE, NONE, NONE]))
}

/// How long the calls can run, and the number that lets them run once.
fn until(text: &mut Bytes, now: u32) -> Option<()> {
    text.known(b"\"deadline\":\"")?;
    let ends = text.whole()?;
    text.known(b"\",\"nonce\":\"")?;
    text.whole()?;
    text.known(b"\"")?;
    (ends <= u64::from(now) + CALLS_SECONDS).then_some(())
}

fn call(text: &mut Bytes) -> Option<(u32, [Word; 2])> {
    text.known(b"{\"data\":\"0x")?;
    let data = text.run(8 + 7 * 64, u8::is_ascii_hexdigit)?;
    text.known(b"\",\"target\":\"0x")?;
    let target = text.hex(40)?;
    text.known(b"\",\"value\":\"0\"}")?;
    let (kind, facts) = call_data(target, data)?;
    Some((kind, match kind {
        OPENS => [NONE; 2],
        COLLECTS => [facts[0], NONE],
        _ => facts,
    }))
}

fn call_data(target: Word, data: &[u8]) -> Option<(u32, [Word; 2])> {
    let mut data = Bytes(data);
    let function = data.take(8)?;
    let (mut words, mut count) = ([NONE; 7], 0);
    while !data.0.is_empty() {
        *words.get_mut(count)? = data.hex(64)?;
        count += 1;
    }
    does(function, target, &words[..count])
}

/// What one call does, `function` being the first eight digits of its data.
fn does(function: &[u8], target: Word, words: &[Word]) -> Option<(u32, [Word; 2])> {
    Some(match (function, target, words) {
        // approve(address,uint256) and setApprovalForAll(address,bool), as polymarket.com has a new account give them.
        (b"095ea7b3", DOLLAR, [STANDARD | MANY | MANY_ADAPTER | NEWER, ALL]) => (OPENS, [NONE; 2]),
        (b"a22cb465", OLDER_SHARES, [spender, ONE]) if matches!(*spender, STANDARD | MANY | MANY_ADAPTER) || COLLECTORS.contains(spender) => (OPENS, [*spender, NONE]),
        (b"a22cb465", NEWER_SHARES, [spender @ (NEWER | ROUTER), ONE]) => (OPENS, [*spender, NONE]),
        // transfer(address,uint256)
        (b"a9059cbb", DOLLAR, [to, amount]) if to[..12] == NONE[..12] && *to != NONE && *amount != NONE => (WITHDRAWS, [*to, *amount]),
        // redeemPositions(address,bytes32,bytes32,uint256[]) for both outcomes, and redeem(bytes31,uint256,uint256) for one.
        // Each pays the account that calls it.
        (b"01b7037c", _, [DOLLAR, NONE, market, FOUR_WORDS, TWO, ONE, TWO]) if COLLECTORS.contains(&target) => (COLLECTS, [*market, NONE]),
        (b"d217a3cc", ROUTER, [market, side @ (NONE | ONE), amount]) if market[31] == 0 && *amount != NONE => (COLLECTS, [*market, *side]),
        _ => return None,
    })
}

const SAFE_END: &[u8] = concat!(r#"","value":"0"},"primaryType":"SafeTx","types":{"EIP712Domain":"#, fields!("chainId" "uint256", "verifyingContract" "address"),
    r#","SafeTx":"#, fields!("to" "address", "value" "uint256", "data" "bytes", "operation" "uint8", "safeTxGas" "uint256", "baseGas" "uint256",
        "gasPrice" "uint256", "gasToken" "address", "refundReceiver" "address", "nonce" "uint256"), "}}").as_bytes();

// A legacy Safe signs one Polygon call with no fee or refund. Unlike a DepositWallet batch,
// the signature has no deadline. The wallet page shows this before asking for it.
fn safe(text: &mut Bytes) -> Option<Read> {
    text.known(br#"{"domain":{"chainId":137,"verifyingContract":"0x"#)?;
    let account = text.hex(40)?;
    text.known(br#""},"message":{"baseGas":"0","data":"0x"#)?;
    // At most an approval and two redeems (523 bytes packed, padded to 544).
    let data = text.run(2 * (4 + 64 + 544), u8::is_ascii_hexdigit)?;
    text.known(br#"","gasPrice":"0","gasToken":"0x0000000000000000000000000000000000000000","nonce":""#)?;
    text.whole()?;
    text.known(br#"","operation":""#)?;
    let operation = text.take(1)?;
    text.known(br#"","refundReceiver":"0x0000000000000000000000000000000000000000","safeTxGas":"0","to":"0x"#)?;
    let target = text.hex(40)?;
    (text.0 == SAFE_END).then_some(())?;
    let (kind, [one, other]) = match (operation, target) {
        (b"0", _) => match call_data(target, data)? {
            (WITHDRAWS, payment) => (WITHDRAWS, payment),
            (COLLECTS, [market, _]) => (COLLECTS, [market, NONE]),
            _ => return None,
        },
        (b"1", MULTISEND) => (COLLECTS, safe_claim(&mut Bytes(data))?),
        _ => return None,
    };
    Some((kind, [account, one, other, NONE, NONE, NONE, NONE, NONE]))
}

// Byte lengths in multiSend(bytes), bounded before converting to hex digit counts.
fn length(text: &mut Bytes) -> Option<usize> {
    let word = text.hex(64)?;
    (word[..30] == NONE[..30]).then_some(usize::from(u16::from_be_bytes([word[30], word[31]])))
}

type Packed = (Word, u32, [Word; 2]);

fn packed(text: &mut Bytes) -> Option<Packed> {
    text.known(b"00")?; // CALL, never delegatecall
    let target = text.hex(40)?;
    zero(text)?;
    let size = length(text)?;
    let (kind, facts) = call_data(target, text.take(2 * size)?)?;
    Some((target, kind, facts))
}

// The only delegatecall is to the fixed MultiSend contract. It may grant the redeeming
// operator permission on its own shares and redeem one market, once per outcome.
fn safe_claim(data: &mut Bytes) -> Option<[Word; 2]> {
    data.known(b"8d80ff0a")?;
    (data.hex(64)? == number(32)).then_some(())?;
    let size = length(data)?;
    let mut calls = Bytes(data.take(2 * size)?);
    (data.0.len() == 2 * (size.next_multiple_of(32) - size) && data.0.iter().all(|b| *b == b'0')).then_some(())?;
    let first = packed(&mut calls)?;
    let second = packed(&mut calls)?;
    let third = if calls.0.is_empty() { None } else { Some(packed(&mut calls)?) };
    calls.0.is_empty().then_some(())?;
    redeems(first, second, third)
}

fn redeems(first: Packed, second: Packed, third: Option<Packed>) -> Option<[Word; 2]> {
    let (target, COLLECTS, [market, outcome]) = second else { return None };
    let (operator, other) = match first {
        (OLDER_SHARES, OPENS, [spender, _]) if spender == target && COLLECTORS.contains(&target) => (spender, third),
        (NEWER_SHARES, OPENS, [ROUTER, _]) if target == ROUTER => (ROUTER, third),
        _ if third.is_none() => (NONE, Some(first)),
        _ => return None,
    };
    if let Some(other) = other {
        let (ROUTER, COLLECTS, [same, side]) = other else { return None };
        (target == ROUTER && same == market && side != outcome).then_some(())?;
    }
    Some([market, operator])
}

#[cfg(kani)]
mod proofs {
    use super::{super::message::any, *};

    #[kani::proof]
    #[kani::unwind(34)]
    fn safe_batches_redeem_one_market_and_only_approve_its_operator() {
        let (first, second, third): (Packed, Packed, Option<Packed>) = kani::any();
        let read = redeems(first, second, third);
        if let Some([market, operator]) = read {
            assert!(second.1 == COLLECTS && second.2[0] == market);
            if operator == NONE {
                assert!(third.is_none() && first.1 == COLLECTS);
            } else {
                assert!(first.1 == OPENS && first.2[0] == operator && second.0 == operator);
                assert!(if operator == ROUTER { first.0 == NEWER_SHARES }
                    else { first.0 == OLDER_SHARES && COLLECTORS.contains(&operator) });
            }
            if let Some((target, kind, [same, outcome])) = third.or_else(|| (operator == NONE).then_some(first)) {
                assert!(kind == COLLECTS && target == ROUTER && second.0 == ROUTER && same == market && outcome != second.2[1]);
            }
        }
        kani::cover!(read.is_some_and(|[_, operator]| operator != NONE), "an approval and a redemption are accepted");
        kani::cover!(read.is_some_and(|[_, operator]| operator == NONE), "both outcomes are accepted without a new approval");
    }

    /// An account's calls can do three things: let Polymarket's own contracts trade and collect, pay
    /// dollars to the address told, or collect the market told.
    #[kani::proof]
    #[kani::unwind(34)]
    fn an_account_only_does_what_is_told() {
        let (function, target, words, count): ([u8; 8], Word, [Word; 7], usize) = (kani::any(), kani::any(), kani::any(), kani::any());
        kani::assume(count <= 7);
        let read = does(&function, target, &words[..count]);
        const OWN: [Word; 7] = [STANDARD, MANY, NEWER, MANY_ADAPTER, COLLECTORS[0], COLLECTORS[1], ROUTER];
        match read {
            Some((OPENS, [operator, _])) => assert!(count == 2 && OWN.contains(&words[0]) && (target == DOLLAR && function == *b"095ea7b3"
                || (target == OLDER_SHARES || target == NEWER_SHARES) && function == *b"a22cb465" && operator == words[0] && words[1] == ONE)),
            Some((WITHDRAWS, [to, amount])) => {
                assert!(count == 2 && target == DOLLAR && function == *b"a9059cbb" && to == words[0] && amount == words[1]);
                // The wallet compares the last 20 bytes to the bridge address. No other bits may be set.
                assert!(to[..12] == [0; 12] && to[12..] != [0; 20] && amount != NONE);
            }
            Some((COLLECTS, [market, side])) => assert!(if function == *b"d217a3cc" {
                count == 3 && target == ROUTER && market == words[0] && market[31] == 0 && side == words[1] && (side == NONE || side == ONE) && words[2] != NONE }
                else { function == *b"01b7037c" && COLLECTORS.contains(&target) && words[0] == DOLLAR && market == words[2] }),
            Some(_) => unreachable!(),
            None => {}
        }
        kani::cover!(matches!(read, Some((OPENS, _))), "a permission is accepted");
        kani::cover!(matches!(read, Some((WITHDRAWS, _))), "a withdrawal is accepted");
        kani::cover!(matches!(read, Some((COLLECTS, _))), "a collection is accepted");
    }

    /// The terms of an order with any bytes at these places, and what is read in them if it is all of them.
    fn terms_with(wild: &[usize], by_account: bool) -> ([u8; 373], Option<Read>) {
        let mut text = *b"\"builder\":\"0x0000000000000000000000000000000000000000000000000000000000000000\",\"maker\":\"0x4444444444444444444444444444444444444444\",\"makerAmount\":\"33\",\"metadata\":\"0x0000000000000000000000000000000000000000000000000000000000000000\",\"salt\":\"7\",\"side\":0,\"signatureType\":3,\"signer\":\"0x4444444444444444444444444444444444444444\",\"takerAmount\":\"33\",\"timestamp\":\"9\",\"tokenId\":\"133\"";
        for at in wild {
            text[*at] = kani::any();
        }
        let mut rest = Bytes(&text);
        let read = terms(&mut rest, by_account).filter(|_| rest.0.is_empty());
        (text, read)
    }

    #[kani::proof]
    #[kani::unwind(82)]
    fn an_order_is_for_the_account_and_side_signed() {
        let by_account: bool = kani::any();
        let (text, read) = terms_with(&[76, 129, 249, 267, 320], by_account);
        if let Some((does, [account, ..])) = read {
            assert!(text[76] == b'0', "someone else would get a part of the fee");
            assert!(text[249] == if does == BUYS { b'0' } else { b'1' } && (does == BUYS || does == SELLS));
            assert!(Bytes(&text[90..]).hex(40) == Some(account));
            assert!(text[267] == if by_account { b'3' } else { b'2' });
            assert!(!by_account || Bytes(&text[281..]).hex(40) == Some(account));
        }
        kani::cover!(read.is_some_and(|(does, _)| does == BUYS), "a purchase is accepted");
        kani::cover!(read.is_some_and(|(does, _)| does == SELLS), "a sale is accepted");
    }

    fn reads_the_numbers_signed(wild: &[usize]) {
        let (text, read) = terms_with(wild, true);
        if let Some((_, [_, gives, gets, shares, ..])) = read {
            let digits = |at: usize| whole(u64::from(text[at] - b'0') * 10 + u64::from(text[at + 1] - b'0'));
            assert!(gives == digits(147) && gets == digits(338));
            assert!(shares[..3] == text[369..372] && shares[3..] == NONE[3..]);
        }
        kani::cover!(read.is_some(), "an order is accepted");
    }

    #[kani::proof]
    #[kani::unwind(82)]
    fn an_order_gives_what_is_signed() {
        reads_the_numbers_signed(&[148]);
    }

    #[kani::proof]
    #[kani::unwind(82)]
    fn an_order_gets_what_is_signed() {
        reads_the_numbers_signed(&[339, 371]);
    }

    /// What was approved cannot be kept and run much later.
    #[kani::proof]
    #[kani::unwind(37)]
    fn an_accounts_calls_run_out() {
        let text = any(b"\"deadline\":\"17983900__\",\"nonce\":\"4\"");
        let now: u32 = kani::any();
        let read = until(&mut Bytes(&text), now);
        assert!(read.is_none() || 1_798_390_000 <= u64::from(now) + CALLS_SECONDS);
        kani::cover!(read.is_some(), "calls are accepted");
    }
}
