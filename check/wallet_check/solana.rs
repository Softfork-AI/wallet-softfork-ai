//! What a Solana transaction does for the one account that signs it: a swap, a stake with Jito, a
//! step at a lender, liquidity put in or taken out, a bridge or a transfer, each only in the
//! instructions Softfork builds. The programs keep to the amounts and to the owner and token of an
//! account made here. Which pool or market a swap or a lender's money goes through, Rust checks.
use super::hyperliquid::{word, Bytes};
use super::{Word, NONE};

pub const SWAPS: u32 = 18;
pub const DEPOSITS: u32 = 19;
pub const SENDS: u32 = 20;
pub const WITHDRAWS: u32 = 28;
pub const LOANS: u32 = 29;
pub const ADDS: u32 = 30;
pub const REMOVES: u32 = 31;
pub const BRIDGES: u32 = 32;

const fn key(text: &str) -> Word {
    let (text, mut key, mut at) = (text.as_bytes(), NONE, 0);
    while at < text.len() {
        let mut carry = match text[at] {
            digit @ b'1'..=b'9' => digit - b'1',
            digit @ b'A'..=b'H' => digit - b'A' + 9,
            digit @ b'J'..=b'N' => digit - b'J' + 17,
            digit @ b'P'..=b'Z' => digit - b'P' + 22,
            digit @ b'a'..=b'k' => digit - b'a' + 33,
            digit @ b'm'..=b'z' => digit - b'm' + 44,
            _ => panic!(),
        } as u32;
        let mut byte = 32;
        while byte > 0 {
            byte -= 1;
            carry += key[byte] as u32 * 58;
            key[byte] = carry as u8;
            carry >>= 8;
        }
        at += 1;
    }
    key
}

const SYSTEM: Word = NONE;
const TOKEN: Word = key("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ASSOCIATED: Word = key("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
/// SOL's own address as a token.
pub const SOL: Word = key("So11111111111111111111111111111111111111112");
const ORCA: Word = key("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc");
const RAYDIUM: Word = key("675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8");
const SANCTUM: Word = key("5ocnV1qiCgaQR8Jb8xWnVbApfaygJ8tNoZfgPwsgx9kx");
const KAMINO: Word = key("KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD");
const JUPITER: Word = key("jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9");
const JUPITER_SWAP: Word = key("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4");
const ROUTE_V2: [u8; 8] = [0xbb, 0x64, 0xfa, 0xcc, 0x31, 0xc4, 0xaf, 0x14];
const JITO: Word = key("SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy");
const MAYAN: Word = key("mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny");
const MAYAN_NOTES: Word = key("DwMLtdtJqJQkHzNcrdTBuWHJByJfgpKBnvFvzyKdy3cU");
/// The one pool Softfork adds to at each of these, cbBTC with USDC and RAY with USDC.
const ORCA_POOL: Word = key("HxA6SKW5qA4o12fjVgTpXdq2YnZ5Zv1s7SB4FFomsyLM");
const RAYDIUM_POOL: Word = key("6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg");

const ORCA_SWAP: [u8; 8] = [0xf8, 0xc6, 0x9e, 0x91, 0xe1, 0x75, 0x87, 0xc8];
const KAMINO_REFRESH: [u8; 8] = [0x02, 0xda, 0x8a, 0xeb, 0x4f, 0xc9, 0x19, 0x66];
const KAMINO_DEPOSIT: [u8; 8] = [0xa9, 0xc9, 0x1e, 0x7e, 0x06, 0xcd, 0x66, 0x44];
const JUPITER_DEPOSIT: [u8; 8] = [0xf2, 0x23, 0xc6, 0x89, 0x52, 0xe1, 0xf2, 0xb6];
const KAMINO_WITHDRAW: [u8; 8] = [0xea, 0x75, 0xb5, 0x7d, 0xb9, 0x8e, 0xdc, 0x1d];
const JUPITER_WITHDRAW: [u8; 8] = [0xb8, 0x0c, 0x56, 0x95, 0x46, 0xc4, 0x61, 0xe1];
const ORCA_ADD: [u8; 8] = [46, 156, 243, 118, 13, 205, 251, 178];
const ORCA_REMOVE: [u8; 8] = [160, 38, 208, 111, 104, 91, 44, 1];
const ORCA_COLLECT: [u8; 8] = [164, 152, 207, 99, 30, 186, 19, 182];

/// What may come before a step at Kamino: fresh prices, and the loan's own accounts, made once. None moves a token.
const KAMINO_LOAN_REFRESH: [u8; 8] = [0x21, 0x84, 0x93, 0xe4, 0x97, 0xc0, 0x48, 0x59];
const KAMINO_NAME: [u8; 8] = [0x75, 0xa9, 0xb0, 0x45, 0xc5, 0x17, 0x0f, 0xa2];
const KAMINO_LOAN: [u8; 10] = [0xfb, 0x0a, 0xe7, 0x4c, 0x1b, 0x0b, 0x9f, 0x60, 0, 0];
const KAMINO_FARM: [u8; 9] = [0x88, 0x3f, 0x0f, 0xba, 0xd3, 0x98, 0xa8, 0xa4, 0];

/// A loan's steps as `LOANS` numbers them from 1: SOL posted, its share token posted, tokens borrowed, a loan
/// repaid and collateral taken back. Each has its code, how many accounts it names, and which of them pays or is paid.
const LOAN_STEPS: [([u8; 8], usize, usize); 5] = [
    ([0xd8, 0xe0, 0xbf, 0x1b, 0xcc, 0x97, 0x66, 0xaf], 17, 9),
    ([0x89, 0x91, 0x97, 0x5e, 0xa7, 0x71, 0x04, 0x91], 12, 5),
    ([0xa1, 0x80, 0x8f, 0xf5, 0xab, 0xc7, 0xc2, 0x06], 15, 8),
    ([0x74, 0xae, 0xd5, 0x4c, 0xb4, 0x35, 0xd2, 0x90], 13, 6),
    ([0xeb, 0x34, 0x77, 0x98, 0x95, 0xc5, 0x14, 0x07], 17, 9),
];

const MAYAN_WRITE: [u8; 8] = [0xca, 0x27, 0xc1, 0x30, 0xc1, 0xc9, 0x3a, 0x72];
const MAYAN_CLOSE: [u8; 8] = [0x62, 0xa5, 0xc9, 0xb1, 0x6c, 0x41, 0xce, 0x60];
/// The start of an order, then after its amount: a token pays for it, and nobody is paid to submit it.
const MAYAN_ORDER: [u8; 8] = [0x20, 0x4c, 0x29, 0x0c, 0x27, 0xa2, 0x84, 0xdb];
/// Who the order pays, in USDC on HyperEVM (chain 47): the contract that puts it in the Hyperliquid account of the note.
const MAYAN_PAYS: [u8; 66] = mayan_pays();

const fn mayan_pays() -> [u8; 66] {
    let contract: [u8; 20] = [0x56, 0x03, 0x22, 0x41, 0xc0, 0xad, 0xab, 0x58, 0xa2, 0x9b, 0x13, 0xe9, 0x4f, 0xb5, 0x95, 0xa4, 0xbc, 0x41, 0x4e, 0x33];
    let usdc: [u8; 20] = [0xb8, 0x83, 0x39, 0xcb, 0x71, 0x99, 0xb7, 0x7e, 0x23, 0xdb, 0x6e, 0x89, 0x03, 0x53, 0xe2, 0x26, 0x32, 0xba, 0x63, 0x0f];
    let (mut pays, mut at) = ([0; 66], 0);
    while at < 20 {
        (pays[12 + at], pays[46 + at]) = (contract[at], usdc[at]);
        at += 1;
    }
    pays[32] = 47;
    pays
}

/// One instruction: its program, the places of its accounts in the message's `keys`, and its data.
#[derive(Clone, Copy)]
struct Instruction<'a> {
    keys: &'a [u8],
    program: Word,
    accounts: &'a [u8],
    data: &'a [u8],
}

fn key_at(keys: &[u8], index: u8) -> Option<Word> {
    let at = usize::from(index) * 32;
    keys.get(at..at + 32)?.try_into().ok()
}

impl Instruction<'_> {
    fn account(&self, at: usize) -> Option<Word> {
        key_at(self.keys, *self.accounts.get(at)?)
    }

    fn amount(&self, at: usize) -> Option<Word> {
        Some(word(self.number(at)?))
    }

    fn number(&self, at: usize) -> Option<u64> {
        Some(u64::from_le_bytes(self.data.get(at..at + 8)?.try_into().ok()?))
    }

    fn is(&self, program: &Word, accounts: usize, data: usize, start: &[u8]) -> bool {
        self.program == *program && self.accounts.len() == accounts && self.data.len() == data && self.data.starts_with(start)
    }

    /// The account this makes, if there is none, for one owner and one token.
    fn makes(&self) -> Option<[Word; 3]> {
        (self.program == ASSOCIATED && self.data == [1]).then_some([self.account(1)?, self.account(2)?, self.account(3)?])
    }
}

/// A list's length. None of Softfork's needs a third byte.
fn length(bytes: &mut Bytes) -> Option<usize> {
    let low = usize::from(bytes.take(1)?[0]);
    if low < 0x80 {
        return Some(low);
    }
    let high = usize::from(bytes.take(1)?[0]);
    (0 < high && high < 0x80).then_some(low - 0x80 + high * 0x80)
}

/// Liquidity put into a pool, or taken out of it with its fees, through the signer's own accounts: the
/// venue; the two tokens; the most each pays, or the least each is paid; the signer; the liquidity, or
/// for an addition at Raydium the least it takes of the second token; the position or the pool's token.
fn liquidity(steps: &[Instruction], signer: &Word) -> Option<(u32, [Word; 8])> {
    let [first, second, third, fourth] = steps else { return None };
    let own = |step: &Instruction| step.makes().and_then(|[account, owner, token]| (owner == *signer).then_some((account, token)));
    let ((account_a, a), (account_b, b)) = (own(first)?, own(second)?);
    let through = |step: &Instruction, at_a: usize, at_b: usize| step.account(at_a) == Some(account_a) && step.account(at_b) == Some(account_b);
    let quantity = |step: &Instruction| {
        let mut word = NONE;
        for (byte, from) in word[16..].iter_mut().rev().zip(step.data.get(8..24)?) {
            *byte = *from;
        }
        Some(word)
    };
    if fourth.is(&ORCA, 11, 40, &ORCA_ADD) && fourth.account(0)? == ORCA_POOL && through(fourth, 5, 6) {
        // Whoever holds a position's own token has the position: here that is the signer.
        let (holds, _) = own(third)?;
        return (fourth.account(4)? == holds).then_some((ADDS, [NONE, a, b, fourth.amount(24)?, fourth.amount(32)?, *signer, quantity(fourth)?, fourth.account(3)?]));
    }
    if third.is(&ORCA, 11, 40, &ORCA_REMOVE) && through(third, 5, 6) && fourth.is(&ORCA, 9, 8, &ORCA_COLLECT) && through(fourth, 4, 6) {
        return Some((REMOVES, [NONE, a, b, third.amount(24)?, third.amount(32)?, *signer, quantity(third)?, third.account(3)?]));
    }
    let (shares, share) = own(third)?;
    if fourth.is(&RAYDIUM, 14, 33, &[3]) && fourth.account(1)? == RAYDIUM_POOL && through(fourth, 9, 10) && fourth.account(11)? == shares && fourth.number(17)? == 0 {
        return Some((ADDS, [word(1), a, b, fourth.amount(1)?, fourth.amount(9)?, *signer, fourth.amount(25)?, share]));
    }
    (fourth.is(&RAYDIUM, 20, 25, &[4]) && through(fourth, 14, 15) && fourth.account(13)? == shares)
        .then_some((REMOVES, [word(1), a, b, fourth.amount(9)?, fourth.amount(17)?, *signer, fourth.amount(1)?, share]))
}

/// USDC for a Hyperliquid account, which Mayan's market makers deliver, or which comes back to the signer:
/// that account; the signer's account that pays; the token; the amount; the least that arrives; the signer;
/// the most that is kept when it comes back; when it may.
fn bridge(steps: &[Instruction], signer: &Word) -> Option<(u32, [Word; 8])> {
    let [write, open, send, order, close] = steps else { return None };
    let [locked, state, token] = open.makes()?;
    let note = write.account(1)?;
    // The note, 32 bytes long: the account, its perps balance, and what the one who delivers keeps.
    let written = write.is(&MAYAN_NOTES, 3, 46, &MAYAN_WRITE) && write.data[10..14] == [32, 0, 0, 0] && write.data[34..38] == [0; 4];
    let sent = send.is(&TOKEN, 3, 9, &[3]) && send.account(1)? == locked;
    // Then no gas on arrival, and nobody paid for having sent the person here.
    let ordered = order.is(&MAYAN, 10, 198, &MAYAN_ORDER) && order.account(0)? == *signer && order.account(1)? == *signer && order.account(2)? == state
        && order.account(3)? == locked && order.account(5)? == note && order.account(6)? == token
        && order.data[8..16] == send.data[1..9] && order.data[16..25] == [0; 9] && order.data[25..91] == MAYAN_PAYS && order.data[99..107] == [0; 8] && order.data[131..165] == [0; 34];
    if !written || !sent || !ordered || !close.is(&MAYAN_NOTES, 2, 10, &MAYAN_CLOSE) || close.account(1)? != note {
        return None;
    }
    let mut account = NONE;
    account[12..].copy_from_slice(&write.data[14..34]);
    let kept = u64::from_be_bytes(write.data[38..46].try_into().ok()?);
    let arrives = order.number(91)?.checked_sub(kept)?;
    let fees = order.number(107)?.checked_add(order.number(115)?)?;
    Some((BRIDGES, [account, send.account(0)?, token, send.amount(1)?, word(arrives), *signer, word(fees), order.amount(123)?]))
}

/// The signer of a message, the instructions it holds, which go into `steps`, and how many they are.
fn parse<'a>(bytes: &'a [u8], steps: &mut [Instruction<'a>; 9]) -> Option<(Word, usize)> {
    let mut bytes = Bytes(bytes);
    // One signature, still blank, and one signer, who pays the fee. A message with a version, which
    // could name accounts in a table, starts above 127.
    bytes.known(&[1])?;
    bytes.known(&[0; 64])?;
    bytes.known(&[1, 0])?;
    bytes.take(1)?;
    let count = length(&mut bytes)?;
    let keys = bytes.take(count * 32)?;
    let signer = key_at(keys, 0)?;
    bytes.take(32)?;
    let count = length(&mut bytes)?;
    for step in steps.get_mut(..count)? {
        step.keys = keys;
        step.program = key_at(keys, bytes.take(1)?[0])?;
        let count = length(&mut bytes)?;
        step.accounts = bytes.take(count)?;
        let count = length(&mut bytes)?;
        step.data = bytes.take(count)?;
    }
    bytes.0.is_empty().then_some((signer, count))
}

/// What a transaction does, and eight facts, as `liquidity`, `bridge` and `payment` number them.
pub fn read(bytes: &[u8]) -> Option<(u32, [Word; 8])> {
    let mut steps = [Instruction { keys: &[], program: NONE, accounts: &[], data: &[] }; 9];
    let (signer, count) = parse(bytes, &mut steps)?;
    let steps = &steps[..count];
    liquidity(steps, &signer).or_else(|| bridge(steps, &signer)).or_else(|| {
        let (step, around) = single(steps, &signer)?;
        payment(step, around, &signer)
    })
}

/// What a transaction does around the one step it is for.
#[derive(Clone, Copy)]
struct Around {
    /// The account made here for SOL, which gives the signer all it holds at the end.
    wrapped: Option<Word>,
    /// An account a token comes in to, made if there was none, with its owner and its token.
    opened: Option<[Word; 3]>,
}

/// The one step a transaction is for, and what is around it.
fn single<'a, 'b>(steps: &'b [Instruction<'a>], signer: &Word) -> Option<(&'b Instruction<'a>, Around)> {
    if let [create, initialize, inner @ .., close] = steps {
        if create.program == SYSTEM {
            let account = initialize.account(0)?;
            let closed = close.program == TOKEN && close.data == [9] && close.account(0)? == account && close.account(1)? == *signer;
            if !closed || !create.data.starts_with(&[3, 0, 0, 0]) || create.account(1)? != account
                || initialize.program != TOKEN || initialize.data != [1] || initialize.account(1)? != SOL || initialize.account(2)? != *signer {
                return None;
            }
            return after_opening(inner, Some(account));
        }
    }
    after_opening(steps, None)
}

fn after_opening<'a, 'b>(steps: &'b [Instruction<'a>], wrapped: Option<Word>) -> Option<(&'b Instruction<'a>, Around)> {
    if let [open, inner @ ..] = steps {
        if open.program == ASSOCIATED {
            return after_preparing(inner, Around { wrapped, opened: Some(open.makes()?) });
        }
    }
    after_preparing(steps, Around { wrapped, opened: None })
}

fn after_preparing<'a, 'b>(steps: &'b [Instruction<'a>], around: Around) -> Option<(&'b Instruction<'a>, Around)> {
    let [before @ .., step] = steps else { return None };
    before.iter().all(prepares).then_some((step, around))
}

/// What Kamino asks for before a step: fresh prices, and the loan's own accounts, made once. None moves a token.
fn prepares(step: &Instruction) -> bool {
    step.program == KAMINO && (step.data == KAMINO_REFRESH || step.data == KAMINO_LOAN_REFRESH || step.data == KAMINO_LOAN || step.data == KAMINO_FARM
        || step.data.len() == 40 && step.data[..8] == KAMINO_NAME && step.data[8..] == NONE)
}

/// A single Jupiter hop. Zero extra slippage makes quoted_out_amount the actual floor.
fn jupiter_swap(step: &Instruction, signer: &Word) -> Option<u64> {
    let (venue, owner, pays, gets) = match step.data.get(34..)? {
        [17, direction @ 0..=1, 16, 39, 0, 1] if step.is(&JUPITER_SWAP, 22, 40, &ROUTE_V2) && step.account(10)? == ORCA => {
            if *direction == 1 { (6, 12, 14, 16) } else { (6, 12, 16, 14) }
        }
        [105, 16, 39, 0, 1] if step.is(&JUPITER_SWAP, 19, 39, &ROUTE_V2) && step.account(10)? == RAYDIUM => (7, 18, 16, 17),
        _ => return None,
    };
    // No platform fee or positive slippage fee. Exactly one step with 100% of the input.
    (step.data[24..34] == [0, 0, 0, 0, 0, 0, 1, 0, 0, 0]
        && step.account(0)? == *signer && step.account(owner)? == *signer
        && step.account(1)? == step.account(pays)? && step.account(2)? == step.account(gets)?
        && step.account(5)? == TOKEN && step.account(6)? == TOKEN && step.account(11)? == TOKEN
        && step.account(7)? == JUPITER_SWAP && step.account(9)? == JUPITER_SWAP).then_some(venue)
}

/// The venue, or who a transfer pays; the signer's account that pays, or SOL; the token that comes in or
/// is sent; the amount, a withdrawal's in the lender's shares; the least a swap pays; the signer. `loan`
/// says its own.
fn payment(step: &Instruction, around: Around, signer: &Word) -> Option<(u32, [Word; 8])> {
    let Around { wrapped, opened } = around;
    if wrapped.is_none() && opened.is_none() && step.is(&SYSTEM, 2, 12, &[2, 0, 0, 0]) {
        return Some((SENDS, [step.account(1)?, SOL, SOL, step.amount(4)?, NONE, *signer, NONE, NONE]));
    }
    if wrapped.is_none() && step.is(&TOKEN, 4, 10, &[12]) {
        let [account, owner, mint] = opened?;
        let sends = step.account(1)? == mint && step.account(2)? == account;
        return sends.then_some((SENDS, [owner, step.account(0)?, mint, step.amount(1)?, NONE, *signer, NONE, NONE]));
    }
    let (does, venue, [pays, gets], amount, minimum) = match step {
        // The byte before the direction says the amount is what goes in.
        swap if swap.is(&ORCA, 11, 42, &ORCA_SWAP) && swap.data[40] == 1 => (SWAPS, 0, if swap.data[41] == 1 { [3, 5] } else { [5, 3] }, 8, Some(16)),
        swap if swap.is(&RAYDIUM, 8, 17, &[16]) => (SWAPS, 1, [5, 6], 1, Some(9)),
        swap if swap.program == JUPITER_SWAP => (SWAPS, jupiter_swap(swap, signer)?, [1, 2], 8, Some(16)),
        swap if swap.program == SANCTUM && swap.data.len() == 27 && swap.data[0] == 23 => (SWAPS, 2, [3, 4], 19, Some(11)),
        // The stake pool program takes the SOL from the signer itself.
        stake if stake.is(&JITO, 10, 17, &[25]) && stake.account(3)? == *signer => (SWAPS, 5, [3, 4], 1, Some(9)),
        deposit if deposit.is(&KAMINO, 12, 16, &KAMINO_DEPOSIT) => (DEPOSITS, 3, [7, 8], 8, None),
        deposit if deposit.is(&JUPITER, 17, 16, &JUPITER_DEPOSIT) => (DEPOSITS, 4, [1, 2], 8, None),
        withdraw if withdraw.is(&KAMINO, 12, 16, &KAMINO_WITHDRAW) => (WITHDRAWS, 3, [7, 8], 8, None),
        withdraw if withdraw.is(&JUPITER, 18, 16, &JUPITER_WITHDRAW) => (WITHDRAWS, 4, [1, 2], 8, None),
        _ => return loan(step, around, signer),
    };
    let (pays, gets) = (step.account(pays)?, step.account(gets)?);
    let input = if wrapped == Some(pays) || venue == 5 { SOL } else { pays };
    let output = match opened {
        Some([account, owner, mint]) if account == gets && owner == *signer => mint,
        None if wrapped == Some(gets) => SOL,
        _ => return None,
    };
    if wrapped.is_some() && input != SOL && output != SOL {
        return None;
    }
    let minimum = minimum.map_or(Some(NONE), |at| step.amount(at))?;
    Some((does, [word(venue), input, output, step.amount(amount)?, minimum, *signer, NONE, NONE]))
}

/// Which step of a loan; the signer's account that pays, or the token that comes in; the lender's share that
/// collateral taken back is counted in; the amount, all ones for all of it; the signer; the loan.
fn loan(step: &Instruction, around: Around, signer: &Word) -> Option<(u32, [Word; 8])> {
    let does = LOAN_STEPS.iter().position(|(code, accounts, _)| step.is(&KAMINO, *accounts, 16, code))?;
    let own = step.account(LOAN_STEPS[does].2)?;
    let token = match (does, around.wrapped, around.opened) {
        (0 | 4, Some(account), None) if account == own => SOL,
        (1 | 3, None, None) => own,
        (2, None, Some([account, owner, token])) if account == own && owner == *signer => token,
        _ => return None,
    };
    // Only a loan's end, or its collateral's, can be all of it.
    if does < 3 && step.number(8)? == u64::MAX {
        return None;
    }
    let share = if does == 4 { step.account(7)? } else { NONE };
    Some((LOANS, [word(does as u64 + 1), token, share, step.amount(8)?, NONE, *signer, step.account(1)?, NONE]))
}

#[cfg(kani)]
mod proofs {
    use super::*;
    use core::ptr;

    const KEYS: usize = 6;
    const STEPS: usize = 69 + KEYS * 32 + 32;

    /// Any bytes at all, but for how long a shape's lists are: the accounts and the data of each instruction.
    fn message<const LENGTH: usize>(steps: &[(usize, usize)]) -> [u8; LENGTH] {
        let mut bytes: [u8; LENGTH] = kani::any();
        (bytes[68], bytes[STEPS]) = (KEYS as u8, steps.len() as u8);
        let mut at = STEPS + 1;
        for (accounts, data) in steps {
            (bytes[at + 1], bytes[at + 2 + accounts]) = (*accounts as u8, *data as u8);
            // From 128 on, a length takes two bytes.
            if *data > 0x7f {
                bytes[at + 3 + accounts] = (data / 0x80) as u8;
                at += 1;
            }
            at += 3 + accounts + data;
        }
        assert!(at == LENGTH);
        bytes
    }

    /// The account or program whose place in the message the byte `at` gives.
    fn named(bytes: &[u8], at: usize) -> &[u8] {
        &bytes[69 + usize::from(bytes[at]) * 32..][..32]
    }

    fn amount(bytes: &[u8], at: usize) -> Word {
        word(u64::from_le_bytes(bytes[at..at + 8].try_into().unwrap()))
    }

    /// One signature and one signer, who pays the fee, in a message without a version.
    fn only_signer(bytes: &[u8], signer: &Word) -> bool {
        bytes[0] == 1 && bytes[65] == 1 && bytes[66] == 0 && bytes[69..101] == *signer
    }

    /// A message says just what its instructions are read as: their programs, accounts and data, in turn and to its end.
    #[kani::proof]
    #[kani::unwind(66)]
    fn the_instructions_of_a_message_are_read_in_turn() {
        const SHAPE: [(usize, usize); 3] = [(3, 9), (1, 1), (4, 130)];
        let bytes = message::<{ STEPS + 1 + 15 + 5 + 138 }>(&SHAPE);
        let mut steps = [Instruction { keys: &[], program: NONE, accounts: &[], data: &[] }; 9];
        let read = parse(&bytes, &mut steps);
        if let Some((signer, count)) = read {
            assert!(count == 3 && only_signer(&bytes, &signer));
            let mut at = STEPS + 1;
            for (step, (accounts, data)) in steps.iter().zip(SHAPE) {
                assert!(ptr::eq(step.keys, &bytes[69..69 + KEYS * 32]) && step.program == *named(&bytes, at));
                let from = at + 3 + accounts + usize::from(data > 0x7f);
                assert!(ptr::eq(step.accounts, &bytes[at + 2..at + 2 + accounts]) && ptr::eq(step.data, &bytes[from..from + data]));
                at = from + data;
            }
        }
        kani::cover!(read.is_some(), "a message is read");
    }

    /// What an instruction with so many accounts and so much data can say: its accounts, its program and its data.
    type Shape<const ACCOUNTS: usize, const DATA: usize> = ([Word; ACCOUNTS], Word, [u8; DATA]);

    /// Any instruction of this shape. Any two of its accounts can be the same one.
    fn any<const ACCOUNTS: usize, const DATA: usize>((accounts, program, data): &Shape<ACCOUNTS, DATA>) -> Instruction<'_> {
        static PLACES: [u8; 22] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
        Instruction { keys: accounts.as_flattened(), program: *program, accounts: &PLACES[..ACCOUNTS], data }
    }

    fn at(step: &Instruction, place: usize) -> Word {
        step.account(place).unwrap()
    }

    fn owns(step: &Instruction, account: Word, owner: &Word, token: &Word) -> bool {
        step.program == ASSOCIATED && step.data == [1] && at(step, 1) == account && at(step, 2) == *owner && at(step, 3) == *token
    }

    /// Every instruction around the step is one that sets up what the step uses, and gives all of it back.
    fn around_is<const COUNT: usize>(steps: [Instruction; COUNT]) {
        let signer = kani::any();
        let read = single(&steps, &signer);
        if let Some((step, Around { wrapped, opened })) = read {
            let (mut from, mut to) = (0, COUNT - 1);
            if let Some(account) = wrapped {
                let (create, initialize, close) = (&steps[0], &steps[1], &steps[to]);
                assert!(create.program == SYSTEM && create.data[..4] == [3, 0, 0, 0] && at(create, 1) == account);
                assert!(initialize.program == TOKEN && initialize.data == [1] && at(initialize, 0) == account && at(initialize, 1) == SOL && at(initialize, 2) == signer);
                assert!(close.program == TOKEN && close.data == [9] && at(close, 0) == account && at(close, 1) == signer);
                (from, to) = (2, to - 1);
            }
            if let Some([account, owner, token]) = opened {
                assert!(if wrapped.is_some() { owns(&steps[2], account, &owner, &token) } else { owns(&steps[0], account, &owner, &token) });
                from += 1;
            }
            assert!(ptr::eq(step, &steps[to]));
            for (at, before) in steps.iter().enumerate() {
                if at < from || at >= to {
                    continue;
                }
                let (code, rest) = before.data.split_at(8);
                assert!(before.program == KAMINO && (rest.is_empty() && (code == KAMINO_REFRESH || code == KAMINO_LOAN_REFRESH)
                    || code == &KAMINO_FARM[..8] && rest == [0] || code == &KAMINO_LOAN[..8] && rest == [0; 2] || code == KAMINO_NAME && rest == NONE));
            }
        }
        kani::cover!(read.is_some(), "a transaction with one step is read");
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn what_is_around_a_step_with_sol_is_as_signed() {
        let (create, initialize, open, step, close): (Shape<2, 4>, Shape<4, 1>, Shape<4, 1>, Shape<1, 1>, Shape<3, 1>) = kani::any();
        around_is([any(&create), any(&initialize), any(&open), any(&step), any(&close)]);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn what_is_around_a_step_with_tokens_is_as_signed() {
        let (open, refresh, step): (Shape<4, 1>, Shape<1, 8>, Shape<1, 1>) = kani::any();
        around_is([any(&open), any(&refresh), any(&step)]);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn what_prepares_a_loan_is_as_signed() {
        let (farm, loan, name): (Shape<1, 9>, Shape<1, 10>, Shape<1, 40>) = kani::any();
        around_is([any(&farm), any(&loan), any(&name), any(&farm)]);
    }

    fn anything_around() -> Around {
        Around { wrapped: kani::any(), opened: kani::any() }
    }

    /// The account is one made here, if there was none, for this owner and this token.
    fn opens(around: &Around, account: Word, owner: Word, token: Word) -> bool {
        around.opened.is_some_and(|made| made[0] == account && made[1] == owner && made[2] == token)
    }

    /// An accepted step is the program's `code` for what is read, spends the amount from the account named and pays
    /// the least named, or more, into the signer's own account for the token named. Paying from or into the account
    /// made here for SOL is paying in SOL.
    fn payment_is<const ACCOUNTS: usize, const DATA: usize>(kind: u32, venue: u64, program: &Word, code: impl Fn(&[u8]) -> bool, own: impl Fn(&[u8]) -> [usize; 2], spends: usize, least: Option<usize>) {
        let signer = kani::any();
        let step: Shape<ACCOUNTS, DATA> = kani::any();
        let (step, around) = (any(&step), anything_around());
        // Another kind that names as many accounts has its own proof.
        let read = payment(&step, around, &signer).filter(|(does, _)| *does == kind);
        if let Some((_, [read_venue, input, output, spent, minimum, by, ..])) = read {
            let [pays, gets] = own(step.data).map(|slot| at(&step, slot));
            assert!(read_venue == word(venue) && by == signer && step.program == *program && code(step.data));
            // Jito's program takes SOL from the signer.
            assert!(if venue == 5 { input == SOL && pays == signer } else { input == pays || input == SOL && around.wrapped == Some(pays) });
            assert!(opens(&around, gets, signer, output) || output == SOL && around.wrapped == Some(gets));
            assert!(spent == amount(step.data, spends) && minimum == least.map_or(NONE, |from| amount(step.data, from)));
        }
        kani::cover!(read.is_some() && around.wrapped.is_none(), "one between two tokens is accepted");
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_raydium_swap_is_read_as_signed() {
        payment_is::<8, 17>(SWAPS, 1, &RAYDIUM, |data| data[0] == 16, |_| [5, 6], 1, Some(9));
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn an_orca_swap_is_read_as_signed() {
        payment_is::<11, 42>(SWAPS, 0, &ORCA, |data| data[..8] == ORCA_SWAP && data[40] == 1, |data| if data[41] == 1 { [3, 5] } else { [5, 3] }, 8, Some(16));
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_jupiter_swap_is_read_as_signed() {
        let exact = |data: &[u8]| data[..8] == ROUTE_V2 && data[24..30] == [0; 6];
        payment_is::<22, 40>(SWAPS, 6, &JUPITER_SWAP, exact, |_| [1, 2], 8, Some(16));
        payment_is::<19, 39>(SWAPS, 7, &JUPITER_SWAP, exact, |_| [1, 2], 8, Some(16));
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_sanctum_swap_is_read_as_signed() {
        payment_is::<11, 27>(SWAPS, 2, &SANCTUM, |data| data[0] == 23, |_| [3, 4], 19, Some(11));
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_jito_stake_is_read_as_signed() {
        payment_is::<10, 17>(SWAPS, 5, &JITO, |data| data[0] == 25, |_| [3, 4], 1, Some(9));
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_kamino_deposit_is_read_as_signed() {
        payment_is::<12, 16>(DEPOSITS, 3, &KAMINO, |data| data[..8] == KAMINO_DEPOSIT, |_| [7, 8], 8, None);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_kamino_withdrawal_is_read_as_signed() {
        payment_is::<12, 16>(WITHDRAWS, 3, &KAMINO, |data| data[..8] == KAMINO_WITHDRAW, |_| [7, 8], 8, None);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_jupiter_deposit_is_read_as_signed() {
        payment_is::<17, 16>(DEPOSITS, 4, &JUPITER, |data| data[..8] == JUPITER_DEPOSIT, |_| [1, 2], 8, None);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_jupiter_withdrawal_is_read_as_signed() {
        payment_is::<18, 16>(WITHDRAWS, 4, &JUPITER, |data| data[..8] == JUPITER_WITHDRAW, |_| [1, 2], 8, None);
    }

    /// An accepted transfer of a token sends the amount to the account made for the recipient named.
    #[kani::proof]
    #[kani::unwind(35)]
    fn a_solana_token_transfer_is_read_as_signed() {
        let signer = kani::any();
        let step: Shape<4, 10> = kani::any();
        let (step, around) = (any(&step), anything_around());
        let read = payment(&step, around, &signer);
        if let Some((does, [recipient, input, token, sent, _, by, ..])) = read {
            assert!(does == SENDS && step.program == TOKEN && step.data[0] == 12 && by == signer && around.wrapped.is_none());
            assert!(opens(&around, at(&step, 2), recipient, token) && at(&step, 0) == input && at(&step, 1) == token && sent == amount(step.data, 1));
        }
        kani::cover!(read.is_some(), "a transfer is accepted");
    }

    /// An accepted step of a loan is Kamino's code for it, for the amount and the loan it names, paid from the account
    /// named, or into the signer's own for the token named. SOL goes through the account made here for it.
    fn loan_is<const ACCOUNTS: usize>(does: u64) {
        let signer = kani::any();
        let step: Shape<ACCOUNTS, 16> = kani::any();
        let (step, around) = (any(&step), anything_around());
        // Two of the steps name as many accounts, and each has its own proof.
        let read = loan(&step, around, &signer).filter(|(_, facts)| facts[0] == word(does));
        if let Some((kind, [_, token, share, moved, _, by, loan, _])) = read {
            let (code, _, own) = LOAN_STEPS[does as usize - 1];
            let own = at(&step, own);
            assert!(kind == LOANS && step.program == KAMINO && step.data[..8] == code && by == signer && at(&step, 1) == loan);
            assert!(moved == amount(step.data, 8) && (does > 3 || step.data[8..] != [255; 8]) && share == if does == 5 { at(&step, 7) } else { NONE });
            assert!(match does {
                1 | 5 => token == SOL && around.wrapped == Some(own),
                3 => opens(&around, own, signer, token) && around.wrapped.is_none(),
                _ => token == own,
            });
        }
        kani::cover!(read.is_some(), "a step of a loan is accepted");
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn posting_sol_for_a_loan_is_read_as_signed() {
        loan_is::<17>(1);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn posting_shares_for_a_loan_is_read_as_signed() {
        loan_is::<12>(2);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn borrowing_is_read_as_signed() {
        loan_is::<15>(3);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn repaying_a_loan_is_read_as_signed() {
        loan_is::<13>(4);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn taking_collateral_back_is_read_as_signed() {
        loan_is::<17>(5);
    }

    fn quantity(bytes: &[u8]) -> Word {
        let mut word = NONE;
        word[16..].copy_from_slice(&u128::from_le_bytes(bytes[8..24].try_into().unwrap()).to_be_bytes());
        word
    }

    /// Adding pays at most the two amounts from the signer's accounts, to Softfork's pool, for a position whose own token the signer holds.
    #[kani::proof]
    #[kani::unwind(35)]
    fn adding_to_an_orca_position_is_read_as_signed() {
        let signer = kani::any();
        let (first, second, third, add): (Shape<6, 1>, Shape<6, 1>, Shape<6, 1>, Shape<11, 40>) = kani::any();
        let steps = [any(&first), any(&second), any(&third), any(&add)];
        let [first, second, third, add] = &steps;
        let read = liquidity(&steps, &signer);
        if let Some((does, [venue, a, b, most_a, most_b, by, liquidity, position])) = read {
            assert!(does == ADDS && venue == NONE && by == signer && add.program == ORCA && add.data[..8] == ORCA_ADD && at(add, 0) == ORCA_POOL);
            assert!(owns(first, at(add, 5), &signer, &a) && owns(second, at(add, 6), &signer, &b) && owns(third, at(add, 4), &signer, &at(third, 3)));
            assert!(at(add, 3) == position && liquidity == quantity(add.data) && most_a == amount(add.data, 24) && most_b == amount(add.data, 32));
        }
        kani::cover!(read.is_some(), "liquidity is added");
    }

    /// Taking out pays the signer's own accounts at least the two amounts, and then the fees.
    #[kani::proof]
    #[kani::unwind(35)]
    fn removing_from_an_orca_position_is_read_as_signed() {
        let signer = kani::any();
        let (first, second, remove, collect): (Shape<6, 1>, Shape<6, 1>, Shape<11, 40>, Shape<9, 8>) = kani::any();
        let steps = [any(&first), any(&second), any(&remove), any(&collect)];
        let [first, second, remove, collect] = &steps;
        let read = liquidity(&steps, &signer);
        if let Some((does, [venue, a, b, least_a, least_b, by, liquidity, position])) = read {
            assert!(does == REMOVES && venue == NONE && by == signer && remove.program == ORCA && remove.data[..8] == ORCA_REMOVE && collect.program == ORCA && collect.data == ORCA_COLLECT);
            assert!(owns(first, at(remove, 5), &signer, &a) && owns(second, at(remove, 6), &signer, &b) && at(collect, 4) == at(remove, 5) && at(collect, 6) == at(remove, 6));
            assert!(at(remove, 3) == position && liquidity == quantity(remove.data) && least_a == amount(remove.data, 24) && least_b == amount(remove.data, 32));
        }
        kani::cover!(read.is_some(), "liquidity is removed");
    }

    /// Both ways at Raydium the pool's own token is paid from or into the signer's account for it. `ways` has what
    /// the step does, its code, where the three accounts and the two amounts stand, and where the last amount does.
    fn raydium<const ACCOUNTS: usize, const DATA: usize>(kind: u32, code: u8, own: [usize; 3], [first_amount, second_amount, last]: [usize; 3], also: impl Fn(&Instruction) -> bool) {
        let signer = kani::any();
        let (first, second, third): (Shape<6, 1>, Shape<6, 1>, Shape<6, 1>) = kani::any();
        let step: Shape<ACCOUNTS, DATA> = kani::any();
        let steps = [any(&first), any(&second), any(&third), any(&step)];
        let [first, second, third, step] = &steps;
        let read = liquidity(&steps, &signer);
        if let Some((does, [venue, a, b, of_a, of_b, by, other, share])) = read {
            assert!(does == kind && venue == word(1) && by == signer && step.program == RAYDIUM && step.data[0] == code && also(step));
            assert!(owns(first, at(step, own[0]), &signer, &a) && owns(second, at(step, own[1]), &signer, &b) && owns(third, at(step, own[2]), &signer, &share));
            assert!(of_a == amount(step.data, first_amount) && of_b == amount(step.data, second_amount) && other == amount(step.data, last));
        }
        kani::cover!(read.is_some(), "liquidity is moved");
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn adding_at_raydium_is_read_as_signed() {
        // The first token is the one whose amount is fixed.
        raydium::<14, 33>(ADDS, 3, [9, 10, 11], [1, 9, 25], |step| at(step, 1) == RAYDIUM_POOL && step.data[17..25] == [0; 8]);
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn removing_at_raydium_is_read_as_signed() {
        raydium::<20, 25>(REMOVES, 4, [14, 15, 13], [9, 17, 1], |_| true);
    }

    /// The order takes the amount from the account named, delivers to the Hyperliquid account in its note at
    /// least what is read, and is the signer's own: what nobody delivers comes back to them.
    #[kani::proof]
    #[kani::unwind(68)]
    fn a_mayan_bridge_is_read_as_signed() {
        let signer = kani::any();
        let (write, open, send, close): (Shape<3, 46>, Shape<6, 1>, Shape<3, 9>, Shape<2, 10>) = kani::any();
        let order: Shape<10, 198> = kani::any();
        let steps = [any(&write), any(&open), any(&send), any(&order), any(&close)];
        let [write, open, send, order, _] = &steps;
        let read = bridge(&steps, &signer);
        if let Some((does, [account, input, token, spent, arrives, by, fees, deadline])) = read {
            assert!(does == BRIDGES && by == signer && write.program == MAYAN_NOTES && write.data[..8] == MAYAN_WRITE && order.program == MAYAN && order.data[..8] == MAYAN_ORDER);
            assert!(at(order, 0) == signer && at(order, 1) == signer && at(order, 5) == at(write, 1));
            // The tokens go to the order's own account, which the order names too.
            assert!(send.program == TOKEN && send.data[0] == 3 && at(send, 0) == input && owns(open, at(send, 1), &at(order, 2), &token) && at(order, 3) == at(send, 1) && at(order, 6) == token);
            assert!(spent == amount(send.data, 1) && spent == amount(order.data, 8) && deadline == amount(order.data, 123));
            assert!(account[..12] == [0; 12] && account[12..] == write.data[14..34] && order.data[25..91] == MAYAN_PAYS);
            let number = |from: usize| u64::from_le_bytes(order.data[from..from + 8].try_into().unwrap());
            let kept = u64::from_be_bytes(write.data[38..46].try_into().unwrap());
            assert!(kept <= number(91) && arrives == word(number(91) - kept) && fees == word(number(107) + number(115)));
        }
        kani::cover!(read.is_some(), "a bridge is accepted");
    }

    #[kani::proof]
    #[kani::unwind(35)]
    fn a_sol_transfer_is_read_as_signed() {
        let signer = kani::any();
        let step: Shape<2, 12> = kani::any();
        let step = any(&step);
        let read = payment(&step, anything_around(), &signer);
        if let Some((does, [recipient, input, token, sent, _, by, ..])) = read {
            assert!(does == SENDS && input == SOL && token == SOL && step.program == SYSTEM && by == signer);
            assert!(step.data[..4] == [2, 0, 0, 0] && at(&step, 1) == recipient && sent == amount(step.data, 4));
        }
        kani::cover!(read.is_some(), "a transfer is accepted");
    }
}
