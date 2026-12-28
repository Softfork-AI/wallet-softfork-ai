//! Positions on Uniswap v3 and v4, PancakeSwap v3 and Infinity, and Aero. The exchange, its farms and
//! its pools are listed here, so a call can reach no other contract and no pool someone else set up.
use super::{address, exactly, number, words, Call, Word, APPROVE, NONE};

/// What a call does, and the words that say so, after the number of its exchange in `VENUES`.
pub const ADDS: u32 = 4; // token, token, the most of each, then the least the pool may take, or on v4 the most, and the price range
pub const WITHDRAWS: u32 = 5; // position, the token paid beside the coin, the least of the coin and of it, how much liquidity, and on v4 the two tokens those leasts are of
pub const COLLECTS: u32 = 6; // position, the token paid beside the coin, the least of the coin and of it
pub const STAKES: u32 = 7; // position
pub const UNSTAKES: u32 = 8; // position
pub const HARVESTS: u32 = 9; // as COLLECTS
pub const CLAIMS: u32 = 10;
pub const APPROVES: u32 = 11; // token, spender, amount
pub const APPROVES_POSITION: u32 = 12; // position
pub const LEAVES: u32 = 13; // token, amount, until when

pub struct Venue {
    chain_id: u64,
    manager: Word,
    /// Takes the tokens for the manager, on v4 alone.
    permit2: Option<Word>,
    farms: &'static [Word],
    /// The words that name a pool in a call: two tokens, then what tells it from the pair's other pools.
    pools: &'static [&'static [Word]],
}

const BASE_ETH: Word = address("4200000000000000000000000000000000000006");
const USDC: Word = address("833589fcd6edb6e08f4c7c32d4f71b54bda02913");
const CBBTC: Word = address("cbb7c0000ab88b473b1f5afd9ef808440eed33bf");
const AERO: Word = address("3f5bf3edac59d650d8fdf9657a71f2f904a3a4ee");
const WBNB: Word = address("bb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c");
const USDT: Word = address("55d398326f99059ff775485246999027b3197955");
const BTCB: Word = address("7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c");
const BNB_ETH: Word = address("2170ed0880ac9a755fd29b2688956bd959f933f8");
const CAKE: Word = address("0e09fabb73bd3ade0a17ecc321fd13a19e81ce82");
const INFINITY_POOLS: Word = address("a0ffb9c1ce1fe56963b0321b32e7a0302114058b");
/// PancakeSwap's own code, which sets some pools' fee as liquidity stays put.
const HOOK: Word = address("32c59d556b16db81dfc32525efb3cb257f7e493d");
const DISTRIBUTOR: Word = address("ea8620aab2f07a0ae710442590d649ade8440877");

const BY_HOOK: Word = number(0x80_0000);
const HOOK_SPACING: Word = number(10 << 16 | 0xc2);

/// In the order the page names them.
pub const VENUES: [Venue; 5] = [
    Venue { chain_id: 8453, manager: address("03a520b32c04bf3beef7beb72e919cf822ed34f1"), permit2: None, farms: &[], pools: &[
        &[BASE_ETH, USDC, number(3000)], &[BASE_ETH, CBBTC, number(500)], &[USDC, CBBTC, number(500)],
    ] },
    Venue { chain_id: 8453, manager: address("7c5f5a4bbd8fd63184577525326123b519429bdc"), permit2: Some(address("000000000022d473030f116ddee9f6b43ac78ba3")), farms: &[], pools: &[
        &[NONE, USDC, number(3000), number(60), NONE], &[NONE, CBBTC, number(500), number(10), NONE], &[USDC, CBBTC, number(500), number(10), NONE],
    ] },
    Venue { chain_id: 56, manager: address("46a15b0b27311cedf172ab29e4f4766fbe7f4364"), permit2: None, farms: &[address("556b9306565093c855aea9ae92a594704c2cd59e")], pools: &[
        &[USDT, WBNB, number(500)], &[BTCB, WBNB, number(500)], &[USDT, BTCB, number(500)], &[BNB_ETH, WBNB, number(500)],
    ] },
    Venue { chain_id: 56, manager: address("55f4c8aba71a1e923edc303eb4feff14608cc226"), permit2: Some(address("31c2f6fcff4f8759b3bd5bf0e1084a055615c768")), farms: &[], pools: &[
        &[NONE, USDT, NONE, INFINITY_POOLS, number(67), number(1 << 16)], &[NONE, BTCB, HOOK, INFINITY_POOLS, BY_HOOK, HOOK_SPACING],
        &[CAKE, USDT, HOOK, INFINITY_POOLS, BY_HOOK, HOOK_SPACING], &[NONE, CAKE, HOOK, INFINITY_POOLS, BY_HOOK, HOOK_SPACING],
        &[NONE, BNB_ETH, HOOK, INFINITY_POOLS, BY_HOOK, HOOK_SPACING],
    ] },
    Venue { chain_id: 8453, manager: address("4857db576ee0e45f10525ec59527bfd10beec60b"), permit2: None, farms: &[
        address("46a9dca72d78366571be583aa69c1dc16e6889fb"), address("abb3fb6659e05847631896cb87a6d1b8bc0c6d8c"),
        address("74a30b3357121a822adb91a539f4b11b5fb7cb3f"), address("b1b27a2fa4e67a6d0ee1aa9de97c8b1ddf54fdd4"),
    ], pools: &[&[BASE_ETH, USDC, number(50)], &[BASE_ETH, CBBTC, number(1)], &[USDC, CBBTC, number(50)], &[AERO, BASE_ETH, number(200)]] },
];
/// Whether the pool's bounds in `ADDS` are the most it may take, as on v4, and not the least.
pub fn bounds_are_maximums(venue: &Word) -> bool {
    VENUES.iter().enumerate().any(|(index, known)| known.permit2.is_some() && *venue == number(index as u32))
}

const INFINITY: usize = 3;
const AERODROME: usize = 4;

/// `2^128 - 1`, which asks for all a position has earned.
const ALL: Word = {
    let mut word = NONE;
    let mut at = 16;
    while at < 32 {
        word[at] = 0xff;
        at += 1;
    }
    word
};

fn size(bytes: &[u8], at: usize) -> Option<usize> {
    let word = bytes.get(at..at.checked_add(32)?)?;
    (word[..28] == NONE[..28]).then(|| u32::from_be_bytes([word[28], word[29], word[30], word[31]]) as usize)
}

/// The items of a list of byte strings, each where the one before it ends, so there is one way to read it.
fn items(bytes: &[u8]) -> Option<([&[u8]; 4], usize)> {
    let count = size(bytes, 0).filter(|count| (1..=4).contains(count))?;
    let (mut items, mut at) = ([&bytes[..0]; 4], 32 * count);
    for (index, item) in items.iter_mut().enumerate().take(count) {
        if size(bytes, 32 + 32 * index)? != at {
            return None;
        }
        let length = size(bytes, 32 + at)?;
        *item = bytes.get(64 + at..(64 + at).checked_add(length)?)?;
        at += 32 + length.div_ceil(32) * 32;
    }
    (bytes.len() == 32 + at).then_some((items, count))
}

/// Everything a position of `id` earned, paid to the signer: straight, whatever its tokens are, or
/// through the contract, which unwraps the network's coin and then sends one other token. A call does
/// not say which two tokens a position holds, and what is left in the contract anyone can take, so this
/// tells the token it names and the least the contract must pay of each, or fail.
fn collected(calls: &[&[u8]], id: &Word, signer: &Word) -> Option<[Word; 3]> {
    let [position, to, most, other_most] = words(calls.first()?, [0xfc, 0x6f, 0x78, 0x65])?;
    if position != *id || most != ALL || other_most != ALL {
        return None;
    }
    match calls[1..] {
        [] => (to == *signer).then_some([NONE; 3]),
        [unwrap, sweep] => {
            let [least, unwrapped_to] = words(unwrap, [0x49, 0x40, 0x4b, 0x7c])?;
            let [token, other_least, swept_to] = words(sweep, [0xdf, 0x2a, 0xb5, 0xbb])?;
            (to == NONE && unwrapped_to == *signer && swept_to == *signer && token != NONE).then_some([token, least, other_least])
        }
        _ => None,
    }
}

/// Two ticks in one word, each in four bytes. In a call each is a word of its own.
fn range(lower: &Word, upper: &Word) -> Option<Word> {
    let mut range = NONE;
    for (tick, at) in [(lower, 24), (upper, 28)] {
        let sign = if tick[28] & 0x80 == 0 { 0 } else { 0xff };
        if tick[..28] != [sign; 28] {
            return None;
        }
        range[at..at + 4].copy_from_slice(&tick[28..]);
    }
    Some(range)
}

/// A new v3 position for the signer: its pool, the most of each token, the least the pool may take and its range.
fn mint(venue: &Venue, aero: bool, call: &[u8], signer: &Word) -> Option<[Word; 7]> {
    let terms: [Word; 11] = if aero {
        let terms: [Word; 12] = words(call, [0xb5, 0x00, 0x7d, 0x1f])?;
        // Aero's last word would set a new pool's price.
        if terms[11] != NONE {
            return None;
        }
        *terms.first_chunk()?
    } else {
        words(call, [0x88, 0x31, 0x64, 0x56])?
    };
    let [first, second, pool, lower, upper, most, other_most, least, other_least, to, _] = terms;
    let range = range(&lower, &upper)?;
    (venue.pools.iter().any(|known| *known == [first, second, pool]) && to == *signer && (least != NONE || other_least != NONE))
        .then_some([first, second, most, other_most, least, other_least, range])
}

fn v3(index: usize, call: &Call) -> Option<(u32, [Word; 7])> {
    let (list, count) = match call.data.strip_prefix(&[0xac, 0x96, 0x50, 0xd8]) {
        Some(bytes) => items(bytes.strip_prefix(&number(32))?)?,
        None => ([call.data, &[], &[], &[]], 1),
    };
    v3_calls(index, call, &list[..count])
}

/// The calls the manager or a farm runs as one, for `call`'s signer and with its value.
fn v3_calls(index: usize, call: &Call, calls: &[&[u8]]) -> Option<(u32, [Word; 7])> {
    let (venue, signer, aero, count) = (&VENUES[index], &call.from, index == AERODROME, calls.len());
    let coin = if venue.chain_id == 56 { WBNB } else { BASE_ETH };
    if call.to == venue.manager {
        if let Some([first, second, most, other_most, least, other_least, range]) = mint(venue, aero, calls[0], signer) {
            // The coin goes in as the call's value, and what the pool leaves of it must be asked back.
            let refunded = calls[1..] == [&[0x12, 0x21, 0x0e, 0x8a][..]];
            let named = |token: Word| if refunded && token == coin { NONE } else { token };
            let sent = if !refunded { NONE } else if first == coin { most } else if second == coin { other_most } else { return None };
            return (call.value == sent && (refunded || count == 1)).then_some((ADDS, [named(first), named(second), most, other_most, least, other_least, range]));
        }
    }
    if call.value != NONE {
        return None;
    }
    if call.to == venue.manager {
        if let Some([id, liquidity, least, other_least, _]) = words(calls[0], [0x0c, 0x49, 0xcc, 0xbe]) {
            // Paid straight, the least is what the pool must return of the position's own two tokens.
            let [token, least, other_least] = match collected(&calls[1..], &id, signer)? {
                [NONE, ..] => [NONE, least, other_least],
                paid => paid,
            };
            return Some((WITHDRAWS, [id, token, least, other_least, liquidity, NONE, NONE]));
        }
        if !aero && count == 1 {
            if let Some([from, to, id]) = words(calls[0], [0x42, 0x84, 0x2e, 0x0e]) {
                return (from == *signer && venue.farms.contains(&to)).then_some((STAKES, one(id)));
            }
        }
        if aero && count == 1 {
            if let Some([to, id]) = words(calls[0], APPROVE) {
                return venue.farms.contains(&to).then_some((APPROVES_POSITION, one(id)));
            }
        }
        let [id, ..]: [Word; 4] = words(calls[0], [0xfc, 0x6f, 0x78, 0x65])?;
        return Some((COLLECTS, paid(id, collected(calls, &id, signer)?)));
    }
    if aero {
        // Aero's farm deals only with the account that calls it, and with these two names.
        let [only] = *calls else { return None };
        return words(only, [0xb6, 0xb5, 0x5f, 0x25]).map(|[id]| (STAKES, one(id)))
            .or_else(|| words(only, [0x2e, 0x1a, 0x7d, 0x4d]).map(|[id]| (UNSTAKES, one(id))))
            .or_else(|| {
                let [owner, to, list, length, id] = words(only, [0x09, 0x90, 0x24, 0x77])?;
                (owner == *signer && to == *signer && list == number(96) && length == number(1)).then_some((HARVESTS, one(id)))
            });
    }
    if let [only] = *calls {
        let [id, to] = words(only, [0x00, 0xf7, 0x14, 0xce])?;
        return (to == *signer).then_some((UNSTAKES, one(id)));
    }
    let [id, to] = words(calls[0], [0x18, 0xfc, 0xcc, 0x76])?;
    (to == *signer).then_some((HARVESTS, paid(id, collected(&calls[1..], &id, signer)?)))
}

/// `modifyLiquidities`: a list of actions the manager runs, each with its own words.
fn v4(venue: &Venue, call: &Call) -> Option<(u32, [Word; 7])> {
    let bytes = call.data.strip_prefix(&[0xdd, 0x46, 0x50, 0x8f])?;
    let length = size(bytes, 64)?;
    let run = bytes.get(96..)?;
    if size(bytes, 0)? != 64 || run.len() != length || size(run, 0)? != 64 || size(run, 32)? != 128 {
        return None;
    }
    let count = size(run, 64)?;
    let actions = run.get(96..96 + 32)?.get(..count)?;
    let (list, listed) = items(run.get(128..)?)?;
    if listed != count {
        return None;
    }
    v4_actions(venue, call, actions, &list)
}

/// The actions the manager runs, each with its words, for `call`'s signer and with its value.
fn v4_actions(venue: &Venue, call: &Call, actions: &[u8], list: &[&[u8]; 4]) -> Option<(u32, [Word; 7])> {
    let signer = &call.from;
    match actions {
        // Takes liquidity out, with every fee it earned, and pays both tokens to the signer. The call
        // fails unless the two it names are the position's own.
        [0x01, 0x11] => {
            let [id, liquidity, least, other_least, hook, none] = exactly(list[0])?;
            let [token, other, to] = exactly(list[1])?;
            if to != *signer || hook != number(160) || none != NONE || call.value != NONE {
                return None;
            }
            if liquidity == NONE {
                return Some((COLLECTS, one(id)));
            }
            Some((WITHDRAWS, [id, NONE, least, other_least, liquidity, token, other]))
        }
        [0x02, 0x0d, rest @ ..] => {
            let width = venue.pools[0].len() * 32;
            let (pool, terms) = (list[0].get(..width)?, list[0].get(width..)?);
            let [lower, upper, _, most, other_most, to, hook, none]: [Word; 8] = exactly(terms)?;
            let [first, second] = exactly(list[1])?;
            if !venue.pools.iter().any(|known| known.as_flattened() == pool) || pool[..32] != first || pool[32..64] != second
                || to != *signer || hook != number(width as u32 + 7 * 32) || none != NONE {
                return None;
            }
            // The coin goes in as the call's value, and the rest of it must come back to the signer.
            let spent = match rest {
                [] => (first != NONE && call.value == NONE).then_some(most)?,
                [0x14] => (first == NONE && exactly(list[2])? == [NONE, *signer] && call.value >= most).then_some(call.value)?,
                _ => return None,
            };
            Some((ADDS, [first, second, spent, other_most, most, other_most, range(&lower, &upper)?]))
        }
        _ => None,
    }
}

fn one(id: Word) -> [Word; 7] {
    paid(id, [NONE; 3])
}

fn paid(id: Word, [token, least, other_least]: [Word; 3]) -> [Word; 7] {
    [id, token, least, other_least, NONE, NONE, NONE]
}

/// What a call to one of these exchanges does, with the exchange's number; `Some(None)` when it is refused.
pub fn read(call: &Call) -> Option<Option<(u32, usize, [Word; 7])>> {
    if call.chain_id == 56 && call.to == DISTRIBUTOR {
        // It pays the account that calls it what its list says that account earned, whatever the call names.
        return Some((call.value == NONE && call.data.starts_with(&[0x94, 0x53, 0x30, 0x1a])).then_some((CLAIMS, INFINITY, [NONE; 7])));
    }
    for (index, venue) in VENUES.iter().enumerate().filter(|(_, venue)| venue.chain_id == call.chain_id) {
        let with = |(does, facts)| (does, index, facts);
        if call.to == venue.manager || venue.farms.contains(&call.to) {
            return Some(if venue.permit2.is_some() { v4(venue, call) } else { v3(index, call) }.map(with));
        }
        if venue.permit2 == Some(call.to) {
            let leave = words(call.data, [0x87, 0x51, 0x7c, 0x45]).filter(|[_, spender, _, _]| *spender == venue.manager && call.value == NONE);
            return Some(leave.map(|[token, _, amount, until]| (LEAVES, index, [token, amount, until, NONE, NONE, NONE, NONE])));
        }
        let spender = venue.permit2.unwrap_or(venue.manager);
        if call.data.starts_with(&APPROVE) && call.data.get(16..36) == Some(&spender[12..]) {
            return Some(super::approval(call, &spender).map(|amount| (APPROVES, index, [call.to, spender, amount, NONE, NONE, NONE, NONE])));
        }
    }
    None
}

#[cfg(kani)]
mod proofs {
    use super::*;

    fn call(venue: usize) -> Call<'static> {
        Call { chain_id: VENUES[venue].chain_id, from: kani::any(), to: kani::any(), value: kani::any(), data: &[] }
    }

    /// A call to `function` with any words.
    fn asks<const N: usize>(function: [u8; 4]) -> [u8; N] {
        let mut bytes: [u8; N] = kani::any();
        bytes[..4].copy_from_slice(&function);
        bytes
    }

    fn collects() -> [u8; 132] {
        asks([0xfc, 0x6f, 0x78, 0x65])
    }

    /// All that is paid goes to the signer, and what the contract must pay of the coin and of the token
    /// it names is told as the call says it.
    fn pays_the_signer(venue: usize, before: &[u8], unwraps: bool) {
        let call = call(venue);
        let (collect, unwrap, sweep) = (collects(), asks::<68>([0x49, 0x40, 0x4b, 0x7c]), asks::<100>([0xdf, 0x2a, 0xb5, 0xbb]));
        let list = [before, &collect[..], &unwrap[..], &sweep[..]];
        let read = v3_calls(venue, &call, if unwraps { &list } else { &list[..2] });
        if let Some((does, facts)) = read {
            assert!(call.value == NONE && facts[0] == collect[4..36] && before[4..36] == collect[4..36]);
            if unwraps {
                assert!(collect[36..68] == NONE && unwrap[36..68] == call.from && sweep[68..100] == call.from);
                assert!(facts[1] == sweep[4..36] && facts[1] != NONE && facts[2] == unwrap[4..36] && facts[3] == sweep[36..68]);
            } else {
                assert!(collect[36..68] == call.from && facts[1] == NONE);
            }
            if does == WITHDRAWS {
                assert!(call.to == VENUES[venue].manager && facts[4] == before[36..68]);
                assert!(unwraps || facts[2] == before[68..100] && facts[3] == before[100..132]);
            } else {
                assert!(does == HARVESTS && before[36..68] == call.from && call.to != VENUES[venue].manager);
            }
        }
        kani::cover!(read.is_some());
    }

    fn withdraws(venue: usize, unwraps: bool) {
        pays_the_signer(venue, &asks::<164>([0x0c, 0x49, 0xcc, 0xbe]), unwraps);
    }

    /// The range is the call's own two ticks.
    fn spans(range: &Word, ticks: &[u8]) -> bool {
        let sign = |tick: &[u8]| if tick[28] & 0x80 == 0 { [0; 28] } else { [0xff; 28] };
        range[24..28] == ticks[28..32] && range[28..] == ticks[60..64] && ticks[..28] == sign(ticks) && ticks[32..60] == sign(&ticks[32..])
    }

    /// A new position is the signer's, in a listed pool, and the call carries only one of its two amounts.
    fn opens_for_the_signer(venue: usize, mint: &[u8], refunded: bool) {
        let call = call(venue);
        let list = [mint, &[0x12, 0x21, 0x0e, 0x8a][..]];
        let read = v3_calls(venue, &call, if refunded { &list } else { &list[..1] });
        if let Some((does, facts)) = read {
            assert!(does == ADDS && mint[4 + 9 * 32..][..32] == call.from);
            assert!(VENUES[venue].pools.iter().any(|pool| mint[4..100] == *pool.as_flattened()));
            assert!(facts[2] == mint[4 + 5 * 32..][..32] && facts[3] == mint[4 + 6 * 32..][..32] && (facts[4] != NONE || facts[5] != NONE));
            assert!(spans(&facts[6], &mint[4 + 3 * 32..]));
            assert!(if refunded { call.value == facts[2] || call.value == facts[3] } else { call.value == NONE });
        }
        kani::cover!(read.is_some());
    }

    /// On v4 and Infinity what leaves a position goes to the signer.
    fn takes_for_the_signer(venue: usize) {
        let call = call(venue);
        let (decrease, take): ([u8; 192], [u8; 96]) = (kani::any(), kani::any());
        let read = v4_actions(&VENUES[venue], &call, &[0x01, 0x11], &[&decrease, &take, &[], &[]]);
        if let Some((does, facts)) = read {
            assert!(take[64..] == call.from && call.value == NONE && facts[0] == decrease[..32]);
            assert!(does == COLLECTS && decrease[32..64] == NONE || does == WITHDRAWS && facts[2] == decrease[64..96] && facts[3] == decrease[96..128] && facts[4] == decrease[32..64]
                && facts[5] == take[..32] && facts[6] == take[32..64]);
        }
        kani::cover!(read.is_some());
    }

    /// On v4 and Infinity a new position is the signer's, in a listed pool, and the rest of the coin comes back to them.
    fn mints_for_the_signer<const N: usize>(venue: usize, coin: bool) {
        let call = call(venue);
        let (mint, settle, sweep): ([u8; N], [u8; 64], [u8; 64]) = (kani::any(), kani::any(), kani::any());
        let (width, actions) = (N - 8 * 32, [0x02, 0x0d, 0x14]);
        let read = v4_actions(&VENUES[venue], &call, if coin { &actions } else { &actions[..2] }, &[&mint, &settle, &sweep, &[]]);
        if let Some((does, facts)) = read {
            assert!(does == ADDS && mint[width + 5 * 32..][..32] == call.from);
            assert!(VENUES[venue].pools.iter().any(|pool| mint[..width] == *pool.as_flattened()));
            assert!(facts[3] == mint[width + 4 * 32..][..32] && spans(&facts[6], &mint[width..]));
            assert!(if coin { sweep[32..] == call.from && facts[2] == call.value } else { call.value == NONE && facts[2] == mint[width + 3 * 32..][..32] });
        }
        kani::cover!(read.is_some());
    }

    #[kani::proof] #[kani::unwind(200)] fn uniswap_withdraws_to_the_signer() { withdraws(0, false) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_withdraws_the_coin_to_the_signer() { withdraws(0, true) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_withdraws_to_the_signer() { withdraws(2, false) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_withdraws_the_coin_to_the_signer() { withdraws(2, true) }
    #[kani::proof] #[kani::unwind(200)] fn aero_withdraws_to_the_signer() { withdraws(AERODROME, false) }
    #[kani::proof] #[kani::unwind(200)] fn aero_withdraws_the_coin_to_the_signer() { withdraws(AERODROME, true) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_harvests_to_the_signer() { pays_the_signer(2, &asks::<68>([0x18, 0xfc, 0xcc, 0x76]), false) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_harvests_the_coin_to_the_signer() { pays_the_signer(2, &asks::<68>([0x18, 0xfc, 0xcc, 0x76]), true) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_opens_for_the_signer() { opens_for_the_signer(0, &asks::<356>([0x88, 0x31, 0x64, 0x56]), false) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_opens_with_the_coin_for_the_signer() { opens_for_the_signer(0, &asks::<356>([0x88, 0x31, 0x64, 0x56]), true) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_opens_for_the_signer() { opens_for_the_signer(2, &asks::<356>([0x88, 0x31, 0x64, 0x56]), false) }
    #[kani::proof] #[kani::unwind(200)] fn pancakeswap_opens_with_the_coin_for_the_signer() { opens_for_the_signer(2, &asks::<356>([0x88, 0x31, 0x64, 0x56]), true) }
    #[kani::proof] #[kani::unwind(200)] fn aero_opens_for_the_signer() { opens_for_the_signer(AERODROME, &asks::<388>([0xb5, 0x00, 0x7d, 0x1f]), false) }
    #[kani::proof] #[kani::unwind(200)] fn aero_opens_with_the_coin_for_the_signer() { opens_for_the_signer(AERODROME, &asks::<388>([0xb5, 0x00, 0x7d, 0x1f]), true) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_v4_takes_for_the_signer() { takes_for_the_signer(1) }
    #[kani::proof] #[kani::unwind(200)] fn infinity_takes_for_the_signer() { takes_for_the_signer(INFINITY) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_v4_mints_for_the_signer() { mints_for_the_signer::<416>(1, false) }
    #[kani::proof] #[kani::unwind(200)] fn uniswap_v4_mints_with_the_coin_for_the_signer() { mints_for_the_signer::<416>(1, true) }
    #[kani::proof] #[kani::unwind(200)] fn infinity_mints_for_the_signer() { mints_for_the_signer::<448>(INFINITY, false) }
    #[kani::proof] #[kani::unwind(200)] fn infinity_mints_with_the_coin_for_the_signer() { mints_for_the_signer::<448>(INFINITY, true) }
}
