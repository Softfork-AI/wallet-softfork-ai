/// The exact call is compared as bytes. The first four bytes select Uniswap's
/// exactInputSingle, or the ERC-20 approval that gives the router its allowance.
pub fn matches_uniswap_call(actual: &[u8], approved: &[u8]) -> bool {
    let supported = match actual.get(..4) {
        Some([0x41, 0x4b, 0xf3, 0x89]) => actual.len() == 4 + 8 * 32,
        Some([0x09, 0x5e, 0xa7, 0xb3]) => actual.len() == 4 + 2 * 32,
        _ => false,
    };
    supported && actual == approved
}

#[path = "wallet_check/hyperliquid.rs"]
pub mod hyperliquid;
#[path = "wallet_check/liquidity.rs"]
pub mod liquidity;
#[path = "wallet_check/message.rs"]
pub mod message;
#[path = "wallet_check/polymarket.rs"]
pub mod polymarket;
#[path = "wallet_check/protocols.rs"]
pub mod protocols;
#[path = "wallet_check/solana.rs"]
pub mod solana;

pub const UNKNOWN: u32 = 0;
pub const REFUSED: u32 = 1;
pub const KYBERSWAP_SWAPS: u32 = 2;
pub const KYBERSWAP_APPROVES: u32 = 3;
pub const APPROVES: u32 = 17; // token, spender, amount
pub const UNISWAP_SWAPS: u32 = 21;
pub const TRANSFERS: u32 = 22; // token, who is paid, amount

/// One ABI word: a number, or an address in its last 20 bytes.
pub type Word = [u8; 32];
const NONE: Word = [0; 32];

const fn address(hex: &str) -> Word {
    let (hex, mut word, mut at) = (hex.as_bytes(), NONE, 0);
    assert!(hex.len() == 40);
    while at < 40 {
        let digit = match hex[at] {
            digit @ b'0'..=b'9' => digit - b'0',
            digit @ b'a'..=b'f' => digit - b'a' + 10,
            _ => panic!(),
        };
        word[12 + at / 2] = word[12 + at / 2] << 4 | digit;
        at += 1;
    }
    word
}

/// KyberSwap's router and the only executor that may run a route, the same on Base and BNB Chain.
pub const KYBERSWAP_ROUTER: Word = address("6131b5fae19ea4f9d964eac0408e4408b66337b5");
const KYBERSWAP_EXECUTOR: Word = address("8f10b468b06c6fd214b65f87778827f7d113f996");
/// How KyberSwap writes the network's own coin, and so does this check.
const COIN: Word = address("eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee");
/// `swap((address,address,bytes,(address,address,address[],uint256[],address[],uint256[],address,uint256,uint256,uint256,bytes),bytes))`
const KYBERSWAP_SWAP: [u8; 4] = [0xe2, 0x1f, 0xd0, 0xe9];
const APPROVE: [u8; 4] = [0x09, 0x5e, 0xa7, 0xb3];
const TRANSFER: [u8; 4] = [0xa9, 0x05, 0x9c, 0xbb];
/// Uniswap v3's router on Ethereum, its `exactInputSingle`, and the token it wraps ether into.
const UNISWAP_ROUTER: Word = address("e592427a0aece92de3edee1f18e0157c05861564");
const UNISWAP_SWAP: [u8; 4] = [0x41, 0x4b, 0xf3, 0x89];
const WETH: Word = address("c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2");

const fn number(value: u32) -> Word {
    let (bytes, mut word) = (value.to_be_bytes(), NONE);
    [word[28], word[29], word[30], word[31]] = bytes;
    word
}

/// The arguments of a call to one function, all of one word and nothing after them.
fn words<const N: usize>(call: &[u8], function: [u8; 4]) -> Option<[Word; N]> {
    exactly(call.strip_prefix(&function)?)
}

fn exactly<const N: usize>(bytes: &[u8]) -> Option<[Word; N]> {
    if bytes.len() != N * 32 {
        return None;
    }
    let mut words = [NONE; N];
    for (word, bytes) in words.iter_mut().zip(bytes.chunks_exact(32)) {
        word.copy_from_slice(bytes);
    }
    Some(words)
}

/// A transaction as the wallet is asked to sign it, addresses and value as words.
pub struct Call<'a> {
    pub chain_id: u64,
    pub from: Word,
    pub to: Word,
    pub value: Word,
    pub data: &'a [u8],
}

/// What a swap takes from the signer and the least it pays them.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Swap {
    pub input: Word,
    pub output: Word,
    pub amount: Word,
    pub minimum: Word,
}

/// What a router call spends and pays, one ABI word each. The router itself takes no more than
/// `amount` and reverts unless the receiver's balance of `output` rises by `minimum`, whatever route
/// the rest of the call holds. That rise could be money already owed to the receiver, which anyone
/// may release, so only KyberSwap's own `executor` may run the route. `extras` are the lengths of
/// the lists that would take a fee and of a token permit.
#[derive(Clone, Copy)]
struct KyberSwapTerms {
    executor: Word,
    approve_target: Word,
    receiver: Word,
    flags: Word,
    extras: [Word; 3],
    swap: Swap,
}

/// Reads a call's terms where the router reads them: every offset counts from the start of the
/// tuple that holds it, so nothing in the call can show one receiver here and the router another.
fn kyberswap_terms(data: &[u8]) -> Option<KyberSwapTerms> {
    let bytes = data.strip_prefix(&KYBERSWAP_SWAP)?;
    let word = |at: usize| -> Option<Word> { bytes.get(at..at.checked_add(32)?)?.try_into().ok() };
    let offset = |at: usize| {
        let word = word(at)?;
        let (high, low) = word.split_at(28);
        if high.iter().any(|byte| *byte != 0) {
            return None;
        }
        usize::try_from(u32::from_be_bytes(low.try_into().ok()?)).ok()
    };
    let params = offset(0)?;
    let description = params.checked_add(offset(params.checked_add(3 * 32)?)?)?;
    let field = |index: usize| description.checked_add(index * 32);
    let length = |index: usize| word(description.checked_add(offset(field(index)?)?)?);
    Some(KyberSwapTerms {
        executor: word(params)?,
        approve_target: word(params.checked_add(32)?)?,
        receiver: word(field(6)?)?,
        flags: word(field(9)?)?,
        extras: [length(4)?, length(5)?, length(10)?],
        swap: Swap { input: word(field(0)?)?, output: word(field(1)?)?, amount: word(field(7)?)?, minimum: word(field(8)?)? },
    })
}

/// Whether the call swaps for `signer` alone: it pays them a minimum, sends the coin only when the
/// coin is what it swaps, and takes no fee, permit or approval.
fn kyberswap_accepts(terms: &KyberSwapTerms, signer: &Word, value: &Word) -> bool {
    // Only the flag KyberSwap's API sets, which the router never reads, or none. Those it does read
    // change what the minimum means, who pays or which fee is taken.
    let flags = terms.flags[..30] == NONE[..30] && terms.flags[30] & !2 == 0 && terms.flags[31] == 0;
    let sent = if terms.swap.input == COIN { terms.swap.amount } else { NONE };
    flags
        && terms.executor == KYBERSWAP_EXECUTOR
        && terms.approve_target == NONE
        && terms.extras == [NONE; 3]
        && terms.receiver == *signer
        && terms.swap.minimum != NONE
        && terms.swap.input != terms.swap.output
        && *value == sent
}

/// The swap a KyberSwap call makes for its own signer, or nothing if it does anything else.
fn kyberswap(call: &Call) -> Option<Swap> {
    if !matches!(call.chain_id, 8453 | 56) || call.to != KYBERSWAP_ROUTER {
        return None;
    }
    let terms = kyberswap_terms(call.data)?;
    kyberswap_accepts(&terms, &call.from, &call.value).then_some(terms.swap)
}

/// Over the bytes of a call laid out as KyberSwap lays them out, whatever its words are.
#[cfg(kani)]
#[kani::proof]
#[kani::unwind(98)]
fn wallet_page_accepts_only_a_kyberswap_swap_that_pays_its_signer() {
    // Where the parameters, their description and the three lists that must be empty begin.
    const PARAMS: usize = 4 + 32;
    const DESCRIPTION: usize = PARAMS + 5 * 32;
    const LISTS: usize = DESCRIPTION + 11 * 32;
    let mut data: [u8; LISTS + 3 * 32] = kani::any();
    for (at, byte) in KYBERSWAP_SWAP.into_iter().enumerate() {
        data[at] = byte;
    }
    for (at, offset) in [(4, 32), (PARAMS + 3 * 32, 5 * 32), (DESCRIPTION + 4 * 32, 11 * 32), (DESCRIPTION + 5 * 32, 12 * 32), (DESCRIPTION + 10 * 32, 13 * 32)] {
        for (index, byte) in number(offset).into_iter().enumerate() {
            data[at + index] = byte;
        }
    }
    let call = Call { chain_id: kani::any(), from: kani::any(), to: kani::any(), value: kani::any(), data: &data };
    let swap = kyberswap(&call);
    if let Some(swap) = swap {
        let field = |index: usize| &data[DESCRIPTION + index * 32..][..32];
        assert!(call.to == KYBERSWAP_ROUTER && field(6) == call.from && data[LISTS..] == [0; 3 * 32]);
        assert!(data[PARAMS..][..32] == KYBERSWAP_EXECUTOR && data[PARAMS + 32..][..32] == NONE);
        assert!(field(0) == swap.input && field(1) == swap.output && field(7) == swap.amount && field(8) == swap.minimum && swap.minimum != NONE);
        assert!(call.value == NONE || swap.input == COIN && call.value == swap.amount);
        assert!(field(9)[..30] == NONE[..30] && field(9)[30] & !2 == 0 && field(9)[31] == 0);
    }
    kani::cover!(swap.is_some() && call.value == NONE, "a token swap is accepted");
    kani::cover!(swap.is_some() && call.value != NONE, "a swap of the network's coin is accepted");
}

/// The swap a call to Uniswap's router makes for its own signer, or nothing if it does anything else.
/// Ether goes in as the call's value, which the router wraps. What it buys always comes as a token.
fn uniswap(call: &Call) -> Option<Swap> {
    let [input, output, _, to, _, amount, minimum, price_limit] = words(call.data, UNISWAP_SWAP)?;
    let input = if call.value == NONE { input } else { (input == WETH && call.value == amount).then_some(COIN)? };
    // A price limit would stop the swap early and leave the rest of the ether in the router.
    (to == call.from && minimum != NONE && price_limit == NONE).then_some(Swap { input, output, amount, minimum })
}

#[cfg(kani)]
#[kani::proof]
#[kani::unwind(33)]
fn wallet_page_accepts_only_a_uniswap_swap_that_pays_its_signer() {
    let data: [u8; 4 + 8 * 32] = kani::any();
    let call = Call { chain_id: kani::any(), from: kani::any(), to: kani::any(), value: kani::any(), data: &data };
    let swap = uniswap(&call);
    if let Some(swap) = swap {
        let field = |index: usize| &data[4 + index * 32..][..32];
        assert!(data[..4] == UNISWAP_SWAP && field(3) == call.from && field(7) == NONE);
        assert!(field(1) == swap.output && field(5) == swap.amount && field(6) == swap.minimum && swap.minimum != NONE);
        assert!(if call.value == NONE { field(0) == swap.input } else { field(0) == WETH && swap.input == COIN && call.value == swap.amount });
    }
    kani::cover!(swap.is_some() && call.value == NONE, "a token swap is accepted");
    kani::cover!(swap.is_some() && call.value != NONE, "a swap of ether is accepted");
}

/// The amount an approval of the called token lets `spender` take, or nothing if it does anything else.
fn approval(call: &Call, spender: &Word) -> Option<Word> {
    let words = call.data.strip_prefix(&APPROVE)?;
    (words.len() == 64 && words[..32] == *spender && call.value == NONE).then(|| words[32..].try_into().ok())?
}

/// What the wallet page is told of a call: a contract this check does not know, one it knows doing
/// something it refuses, or what the call does, with the words that say so.
pub fn read(call: &Call) -> (u32, [Word; 8]) {
    let mut facts = [NONE; 8];
    let does = does(call, &mut facts);
    (does, facts)
}

fn does(call: &Call, facts: &mut [Word; 8]) -> u32 {
    if call.to == KYBERSWAP_ROUTER {
        let Some(swap) = kyberswap(call) else { return REFUSED };
        facts[..4].copy_from_slice(&[swap.input, swap.output, swap.amount, swap.minimum]);
        return KYBERSWAP_SWAPS;
    }
    // By the address alone, so one padded with anything but zeros is refused rather than unknown.
    if call.data.starts_with(&APPROVE) && call.data.get(16..36) == Some(&KYBERSWAP_ROUTER[12..]) {
        let Some(amount) = approval(call, &KYBERSWAP_ROUTER) else { return REFUSED };
        facts[..3].copy_from_slice(&[call.to, KYBERSWAP_ROUTER, amount]);
        return KYBERSWAP_APPROVES;
    }
    if call.chain_id == 1 && call.to == UNISWAP_ROUTER {
        let Some(swap) = uniswap(call) else { return REFUSED };
        facts[..4].copy_from_slice(&[swap.input, swap.output, swap.amount, swap.minimum]);
        return UNISWAP_SWAPS;
    }
    match liquidity::read(call) {
        None => match protocols::read(call) {
            None => UNKNOWN,
            Some(None) => REFUSED,
            Some(Some(words)) => {
                *facts = words;
                protocols::USES
            }
        },
        Some(None) => REFUSED,
        Some(Some((does, venue, words))) => {
            facts[0] = number(venue as u32);
            facts[1..].copy_from_slice(&words);
            does
        }
    }
}

/// `read` by the clock, in seconds, of whoever is about to sign. Permit2's leave is for signing what
/// follows, so one that outlasts an hour is not Softfork's.
pub fn read_now(call: &Call, now: u32) -> (u32, [Word; 8]) {
    match read(call) {
        (liquidity::LEAVES, facts) if !ends_within_an_hour(&facts[3], now) => (REFUSED, [NONE; 8]),
        read => read,
    }
}

fn ends_within_an_hour(end: &[u8], now: u32) -> bool {
    *end <= hyperliquid::word(u64::from(now) + 3_600)[..]
}

#[cfg(kani)]
fn a_leave_ends_within_an_hour(chain_id: u64, permit2: Word) {
    let (mut data, now): ([u8; 4 + 4 * 32], u32) = (kani::any(), kani::any());
    data[..4].copy_from_slice(&[0x87, 0x51, 0x7c, 0x45]);
    let (does, _) = read_now(&Call { chain_id, from: kani::any(), to: permit2, value: kani::any(), data: &data }, now);
    let end = &data[4 + 3 * 32..];
    assert!(does == REFUSED || does == liquidity::LEAVES && end[..16] == [0; 16] && u128::from_be_bytes(end[16..].try_into().unwrap()) <= u128::from(now) + 3_600);
    kani::cover!(does == liquidity::LEAVES, "a leave is accepted");
}

#[cfg(kani)]
#[kani::proof]
#[kani::unwind(42)]
fn a_leave_for_uniswap_ends_within_an_hour() {
    a_leave_ends_within_an_hour(8453, address("000000000022d473030f116ddee9f6b43ac78ba3"));
}

#[cfg(kani)]
#[kani::proof]
#[kani::unwind(42)]
fn a_leave_for_pancakeswap_ends_within_an_hour() {
    a_leave_ends_within_an_hour(56, address("31c2f6fcff4f8759b3bd5bf0e1084a055615c768"));
}

/// A permission on any token, or a transfer of one or of the network's coin; nothing for any other
/// call. Kept apart from `read`, which answers only for the contracts this check knows.
pub fn read_token(call: &Call) -> Option<(u32, [Word; 8])> {
    let (does, [token, who, amount]) = if call.data.is_empty() {
        (TRANSFERS, [COIN, call.to, call.value])
    } else if let Some([to, amount]) = words(call.data, TRANSFER) {
        (call.value == NONE).then_some((TRANSFERS, [call.to, to, amount]))?
    } else {
        let spender: Word = call.data.get(4..36)?.try_into().ok()?;
        (APPROVES, [call.to, spender, approval(call, &spender)?])
    };
    (who[..12] == NONE[..12]).then_some((does, [token, who, amount, NONE, NONE, NONE, NONE, NONE]))
}

/// How a word of a later call may differ from the one the person approved.
#[derive(Clone, Copy)]
enum Holds {
    Same,
    AtMost,
    AtLeast,
    /// A position's price range, which follows the market until its step is prepared.
    Near,
    /// The end of Permit2's leave, which moves with the clock: `read_now` keeps it within an hour.
    Soon,
}

/// The most either end of a range may move: 500 ticks are 5 % of the price.
const NEAR: u64 = 500;

/// Whether two ranges, each a word that ends in its two ticks, lie that close.
fn near(range: &Word, other: &Word) -> bool {
    let tick = |word: &Word, at: usize| i64::from(i32::from_be_bytes([word[at], word[at + 1], word[at + 2], word[at + 3]]));
    range[..24] == other[..24] && [24, 28].iter().all(|at| tick(range, *at).abs_diff(tick(other, *at)) <= NEAR)
}

/// How each fact of a later call may differ, or nothing for an operation that no plan covers.
fn holds(approved: u32, limits: &[Word; 8]) -> Option<[Holds; 8]> {
    use Holds::*;
    Some(match approved {
        KYBERSWAP_SWAPS | UNISWAP_SWAPS => [Same, Same, AtMost, AtLeast, Same, Same, Same, Same],
        KYBERSWAP_APPROVES | APPROVES | TRANSFERS => [Same, Same, AtMost, Same, Same, Same, Same, Same],
        liquidity::ADDS if liquidity::bounds_are_maximums(&limits[0]) => [Same, Same, Same, AtMost, AtMost, AtMost, AtMost, Near],
        liquidity::ADDS => [Same, Same, Same, AtMost, AtMost, AtLeast, AtLeast, Near],
        liquidity::WITHDRAWS => [Same, Same, Same, AtLeast, AtLeast, AtMost, Same, Same],
        liquidity::COLLECTS | liquidity::HARVESTS => [Same, Same, Same, AtLeast, AtLeast, Same, Same, Same],
        liquidity::STAKES | liquidity::UNSTAKES | liquidity::CLAIMS | liquidity::APPROVES_POSITION => [Same; 8],
        liquidity::APPROVES => [Same, Same, Same, AtMost, Same, Same, Same, Same],
        liquidity::LEAVES => [Same, Same, AtMost, Soon, Same, Same, Same, Same],
        solana::SWAPS | solana::DEPOSITS | solana::SENDS | solana::WITHDRAWS | solana::LOANS => [Same, Same, Same, AtMost, AtLeast, Same, Same, Same],
        protocols::USES if limits[1] == number(protocols::REMOVES_THREE) => [Same, Same, Same, AtLeast, AtLeast, AtLeast, Same, Same],
        protocols::USES => [Same, Same, Same, Same, Same, AtLeast, Same, Same],
        _ => return None,
    })
}

/// Whether a later call, as `read_now` or `read_token` tells it, keeps to what the person approved: the
/// same operation, taking no more and paying no less.
pub fn keeps((approved, limits): (u32, &[Word; 8]), (does, facts): (u32, &[Word; 8])) -> bool {
    does == approved && holds(approved, limits).is_some_and(|holds| holds.iter().zip(limits).zip(facts).all(|((holds, limit), fact)| match holds {
        Holds::Same => fact == limit,
        Holds::AtMost => fact <= limit,
        Holds::AtLeast => fact >= limit,
        Holds::Near => near(limit, fact),
        Holds::Soon => true,
    }))
}

/// `word` less `bps` ten-thousandths of it, rounded down.
fn lower(word: &Word, bps: u32) -> Word {
    let (mut lowered, mut rest, share) = (*word, 0, 10_000 - bps.min(10_000));
    for byte in &mut lowered {
        let part = rest << 8 | u32::from(*byte);
        (*byte, rest) = ((part / 10_000) as u8, part % 10_000);
    }
    let mut carry = rest * share / 10_000;
    for byte in lowered.iter_mut().rev() {
        let part = u32::from(*byte) * share + carry;
        (*byte, carry) = (part as u8, part >> 8);
    }
    lowered
}

/// The facts with the least an operation pays lowered by `bps`, for the price may move until its step.
pub fn lowered(does: u32, facts: &[Word; 8], bps: u32) -> [Word; 8] {
    let holds = holds(does, facts).unwrap_or([Holds::Same; 8]);
    core::array::from_fn(|at| if matches!(holds[at], Holds::AtLeast) { lower(&facts[at], bps) } else { facts[at] })
}

#[cfg(kani)]
#[kani::proof]
#[kani::unwind(33)]
fn a_permission_or_transfer_of_any_token_is_read_as_signed() {
    let (data, length): ([u8; 100], usize) = (kani::any(), kani::any());
    kani::assume(length <= data.len());
    let call = Call { chain_id: kani::any(), from: kani::any(), to: kani::any(), value: kani::any(), data: &data[..length] };
    let read = read_token(&call);
    if let Some((does, [token, who, amount, ..])) = read {
        assert!(who[..12] == [0; 12]);
        if length == 0 {
            assert!(does == TRANSFERS && token == COIN && who == call.to && amount == call.value);
        } else {
            assert!(length == 4 + 2 * 32 && call.value == NONE && token == call.to && data[4..36] == who && data[36..68] == amount);
            assert!(does == APPROVES && data[..4] == APPROVE || does == TRANSFERS && data[..4] == TRANSFER);
        }
    }
    kani::cover!(read.is_some_and(|(does, _)| does == APPROVES), "a permission is read");
    kani::cover!(read.is_some() && length == 0, "a transfer of the coin is read");
    kani::cover!(read.is_some_and(|(does, _)| does == TRANSFERS) && length > 0, "a transfer of a token is read");
}

/// Whatever the words are, a later call that passes is the approved operation on the same tokens,
/// contracts and position, takes at most what was approved and pays at least that.
#[cfg(kani)]
#[kani::proof]
#[kani::unwind(33)]
fn a_later_call_keeps_to_what_was_approved() {
    let (approved, does): (u32, u32) = (kani::any(), kani::any());
    let (limits, facts): ([Word; 8], [Word; 8]) = (kani::any(), kani::any());
    let kept = keeps((approved, &limits), (does, &facts));
    // One letter a word: an amount the call takes, one it pays, a price range, one that may be anything, or the same.
    let words = match approved {
        KYBERSWAP_SWAPS | UNISWAP_SWAPS => b"==tp====",
        KYBERSWAP_APPROVES | APPROVES | TRANSFERS => b"==t=====",
        // Uniswap v4 and PancakeSwap Infinity bound what the pool takes from above.
        liquidity::ADDS if limits[0] == number(1) || limits[0] == number(3) => b"===ttttr",
        liquidity::ADDS => b"===ttppr",
        liquidity::WITHDRAWS => b"===ppt==",
        liquidity::COLLECTS | liquidity::HARVESTS => b"===pp===",
        liquidity::APPROVES => b"===t====",
        liquidity::LEAVES => b"==t*====",
        solana::SWAPS | solana::DEPOSITS | solana::SENDS | solana::WITHDRAWS | solana::LOANS => b"===tp===",
        protocols::USES if limits[1] == number(protocols::REMOVES_THREE) => b"===ppp==",
        protocols::USES => b"=====p==",
        liquidity::STAKES | liquidity::UNSTAKES | liquidity::CLAIMS | liquidity::APPROVES_POSITION => b"========",
        _ => return assert!(!kept, "no other operation passes, a trading key's order least of all"),
    };
    // Any one word stands for all.
    let at: usize = kani::any();
    kani::assume(at < 8);
    let number = |word: &Word| {
        let half = |at: usize| u128::from_be_bytes(word[at..at + 16].try_into().unwrap());
        (half(0), half(16))
    };
    let (fact, limit) = (facts[at], limits[at]);
    // Both ticks of a range, moved up by the most each may move, are at least what they were, and the other way round.
    let ticks = |word: &Word| [24, 28].map(|at| i64::from(i32::from_be_bytes(word[at..at + 4].try_into().unwrap())));
    let follows = |to: &Word, from: &Word| ticks(to)[0] + 500 >= ticks(from)[0] && ticks(to)[1] + 500 >= ticks(from)[1];
    assert!(!kept || does == approved && match words[at] {
        b't' => number(&fact) <= number(&limit),
        b'p' => number(&fact) >= number(&limit),
        b'r' => follows(&fact, &limit) && follows(&limit, &fact) && fact[..24] == limit[..24],
        b'=' => fact == limit,
        _ => true,
    });
    kani::cover!(kept && does == KYBERSWAP_SWAPS && facts[3] > limits[3], "a swap on a new quote passes");
    kani::cover!(kept && does == liquidity::ADDS && facts[5] > limits[5], "a deposit at a new price passes");
}

/// What a message a wallet signs for Hyperliquid or Polymarket does. `text` is its JSON with every
/// object's names in order, and `now` is in seconds.
pub fn read_message(text: &[u8], now: u32) -> Option<(u32, [Word; 8])> {
    message::read(text, now).or_else(|| polymarket::read(text, now))
}

// Fixed buffers with a narrow ABI keep the Wasm build independent of the server.
#[cfg(target_arch = "wasm32")]
mod browser {
    use super::{hyperliquid, keeps, lowered, read_now, read_token, solana, Call, Word, NONE, REFUSED, UNKNOWN};

    /// The chain id's word, the signer, the called contract and the value, then the call's data.
    const HEAD: usize = 4 * 32;
    const CAPACITY: usize = HEAD + 128 * 1024;
    static mut CALL: [u8; CAPACITY] = [0; CAPACITY];
    static mut FACTS: [Word; 8] = [NONE; 8];

    #[no_mangle]
    pub extern "C" fn call_buffer() -> *mut u8 {
        core::ptr::addr_of_mut!(CALL).cast()
    }

    #[no_mangle]
    pub extern "C" fn call_capacity() -> usize {
        CAPACITY
    }

    #[no_mangle]
    pub extern "C" fn facts_buffer() -> *const u8 {
        core::ptr::addr_of!(FACTS).cast()
    }

    /// The browser writes the buffer synchronously, then calls one of the functions below.
    fn written(length: usize) -> Option<&'static [u8]> {
        (length <= CAPACITY).then(|| unsafe { core::slice::from_raw_parts(call_buffer(), length) })
    }

    fn call(length: usize) -> Option<Call<'static>> {
        let bytes = written(length).filter(|bytes| bytes.len() >= HEAD)?;
        let word = |index: usize| -> Word { bytes[index * 32..][..32].try_into().unwrap_or(NONE) };
        let chain = word(0);
        if chain[..24] != NONE[..24] {
            return None;
        }
        let chain_id = chain[24..].iter().fold(0, |id, byte| id << 8 | u64::from(*byte));
        Some(Call { chain_id, from: word(1), to: word(2), value: word(3), data: &bytes[HEAD..] })
    }

    #[no_mangle]
    pub extern "C" fn read_call(length: usize, now: u32) -> u32 {
        let Some(call) = call(length) else { return REFUSED };
        let (does, facts) = read_now(&call, now);
        unsafe { FACTS = facts };
        does
    }

    /// The same for a permission on any token, or a transfer of one.
    #[no_mangle]
    pub extern "C" fn read_any_token(length: usize) -> u32 {
        let Some(call) = call(length) else { return REFUSED };
        let Some((does, facts)) = read_token(&call) else { return UNKNOWN };
        unsafe { FACTS = facts };
        does
    }

    /// Whether a later call keeps to what was approved: the buffer holds the eight words approved,
    /// then the later call's eight.
    #[no_mangle]
    pub extern "C" fn keeps_to(approved: u32, does: u32) -> u32 {
        let words = unsafe { &*call_buffer().cast::<[[Word; 8]; 2]>() };
        u32::from(keeps((approved, &words[0]), (does, &words[1])))
    }

    /// Lowers the least the eight facts in the buffer pay.
    #[no_mangle]
    pub extern "C" fn lower_facts(does: u32, bps: u32) {
        let facts = unsafe { &*call_buffer().cast::<[Word; 8]>() };
        unsafe { FACTS = lowered(does, facts, bps) };
    }

    /// The same for what a Hyperliquid trading key signs.
    #[no_mangle]
    pub extern "C" fn read_order(length: usize) -> u32 {
        let Some((does, facts)) = written(length).and_then(hyperliquid::read) else { return REFUSED };
        unsafe { FACTS = facts };
        does
    }

    /// The same for a message a wallet signs for Hyperliquid or Polymarket.
    #[no_mangle]
    pub extern "C" fn read_message(length: usize, now: u32) -> u32 {
        let Some((does, facts)) = written(length).and_then(|text| super::read_message(text, now)) else { return UNKNOWN };
        unsafe { FACTS = facts };
        does
    }

    /// The same for a Solana transaction.
    #[no_mangle]
    pub extern "C" fn read_solana(length: usize) -> u32 {
        let Some(bytes) = written(length) else { return REFUSED };
        let Some((does, facts)) = solana::read(bytes) else { return UNKNOWN };
        unsafe { FACTS = facts };
        does
    }
}
