//! Lending, savings, staking, Curve, Pendle, Sky, Wormhole and the Alephium Bridge. Every contract Softfork calls there is
//! listed with its functions, and every function with what each word of its call must be. So a call can
//! reach no other contract or market, and nothing in it can name another account than the signer's.
use super::{address, hyperliquid::word, number, Call, Word, APPROVE, COIN, NONE, TRANSFER, WETH};
use Is::*;

/// Its facts: the contract, what the call does there, a token and how much of it, the token it is for
/// and the least of that, and the number of a claim's request or what Wormhole's message costs.
pub const USES: u32 = 27;

/// What a call does.
pub const SUPPLIES: u32 = 1; // Compound pays back a loan first
pub const WITHDRAWS: u32 = 2; // Compound lends what was not supplied
pub const BORROWS: u32 = 3;
pub const REPAYS: u32 = 4;
pub const COUNTS_AS_COLLATERAL: u32 = 5;
pub const FREES_COLLATERAL: u32 = 6;
pub const WITHDRAWS_SHARES: u32 = 7; // the amount counts the lender's own shares
pub const REPAYS_SHARES: u32 = 8;
pub const PLEDGES: u32 = 9; // collateral for a loan of the other token
pub const RELEASES: u32 = 10;
pub const CONVERTS: u32 = 11; // at the contract's own rate
pub const REQUESTS: u32 = 12; // a withdrawal, claimed later
pub const CLAIMS: u32 = 13;
pub const SWAPS: u32 = 14;
pub const ADDS_THREE: u32 = 15; // how much of each of three coins, then the least of the pool's token
pub const REMOVES_THREE: u32 = 16; // how much of the pool's token, then the least of each coin
pub const BRIDGES: u32 = 17;
pub const CLAIMS_BRIDGED: u32 = 18; // the token and how much of it, in eight decimals, and the number bridges give the token's network
pub const BRIDGES_TO_ALEPHIUM: u32 = 19; // then how many bytes the account paid there has, and its bytes in the last two facts

pub const REPAYS_UP_TO: u32 = 20; // and sends back what the loan does not need

/// What one word of a call must be.
#[derive(Clone, Copy)]
#[cfg_attr(kani, derive(kani::Arbitrary))]
enum Is {
    /// The account that signs.
    Signer,
    Exactly(Word),
    /// The contract's own term at this place.
    Term(usize),
    /// Anything, which is then the fact at this place.
    Fact(usize),
    /// The same, but never nothing: the least a call pays.
    Least(usize),
    /// The place of a token among the contract's terms, which is then the fact at this one.
    Coin(usize),
    /// Anything: a number that keeps two messages apart.
    Free,
}

struct Function {
    selector: [u8; 4],
    does: u32,
    words: &'static [Is],
    /// The fact that is the coin sent with the call. Without one, none may be.
    sends: Option<usize>,
    /// The facts that are the contract's own terms, each with the term's place.
    names: &'static [(usize, usize)],
}

const fn takes(selector: u32, does: u32, words: &'static [Is], names: &'static [(usize, usize)]) -> Function {
    Function { selector: selector.to_be_bytes(), does, words, sends: None, names }
}

const fn sends(fact: usize, function: Function) -> Function {
    Function { sends: Some(fact), ..function }
}

struct Contract {
    chain_id: u64,
    address: Word,
    /// The tokens it is for, or what tells a loan market from the others.
    terms: [Word; 5],
    functions: &'static [Function],
}

const EVERYTHING: Word = [255; 32];
const ZERO: Is = Exactly(NONE);
const TOKEN: &[(usize, usize)] = &[(2, 0)];
const PAIR: &[(usize, usize)] = &[(2, 0), (4, 1)];
const BACK: &[(usize, usize)] = &[(2, 1), (4, 0)];

/// Aave takes only what its pool lists. Loans are at the variable rate, which it numbers 2.
const AAVE: &[Function] = &[
    takes(0x617b_a037, SUPPLIES, &[Fact(2), Fact(3), Signer, ZERO], &[]),
    takes(0x6932_8dec, WITHDRAWS, &[Fact(2), Fact(3), Signer], &[]),
    takes(0xa415_bcad, BORROWS, &[Fact(2), Fact(3), Exactly(number(2)), ZERO, Signer], &[]),
    takes(0x573a_de81, REPAYS, &[Fact(2), Fact(3), Exactly(number(2)), Signer], &[]),
    takes(0x5a3b_74b9, COUNTS_AS_COLLATERAL, &[Fact(2), Exactly(number(1))], &[]),
    takes(0x5a3b_74b9, FREES_COLLATERAL, &[Fact(2), ZERO], &[]),
];
const COMPOUND: &[Function] = &[takes(0xf2b9_fdb8, SUPPLIES, &[Fact(2), Fact(3)], &[]), takes(0xf3fe_f3a3, WITHDRAWS, &[Fact(2), Fact(3)], &[])];

const VENUS: &[Function] = &[
    takes(0xa071_2d68, SUPPLIES, &[Fact(3)], TOKEN),
    takes(0x852a_12e3, WITHDRAWS, &[Fact(3)], TOKEN),
    takes(0xdb00_6a75, WITHDRAWS_SHARES, &[Fact(3)], TOKEN),
    takes(0xc5eb_eaec, BORROWS, &[Fact(3)], TOKEN),
    takes(0x0e75_2702, REPAYS, &[Fact(3)], TOKEN),
];
const VENUS_BNB: &[Function] = &[
    sends(3, takes(0x1249_c58b, SUPPLIES, &[], TOKEN)),
    takes(0x852a_12e3, WITHDRAWS, &[Fact(3)], TOKEN),
    takes(0xdb00_6a75, WITHDRAWS_SHARES, &[Fact(3)], TOKEN),
    takes(0xc5eb_eaec, BORROWS, &[Fact(3)], TOKEN),
    sends(3, takes(0x4e4d_9fea, REPAYS, &[], TOKEN)),
];
/// Repays a whole BNB loan and sends the rest back.
const VENUS_WHOLE: &[Function] = &[sends(3, takes(0x9f35_c3d5, REPAYS_UP_TO, &[Signer], TOKEN))];
/// Its terms are a market's token, then the market.
const VENUS_COLLATERAL: &[Function] = &[
    takes(0xc299_8238, COUNTS_AS_COLLATERAL, &[Exactly(number(32)), Exactly(number(1)), Term(1)], TOKEN),
    takes(0xede4_edd0, FREES_COLLATERAL, &[Term(1)], TOKEN),
];

/// A loan market's terms: what it lends, the collateral, the price source, the rate and the liquidation level.
const LOANS: &[Function] = &[
    PLEDGE, RELEASE,
    takes(0x50d8_cd4b, BORROWS, &[Term(0), Term(1), Term(2), Term(3), Term(4), Fact(3), ZERO, Signer, Signer], PAIR),
    takes(0x20b7_6e81, REPAYS, &[Term(0), Term(1), Term(2), Term(3), Term(4), Fact(3), ZERO, Signer, Exactly(number(9 * 32)), ZERO], PAIR),
    takes(0x20b7_6e81, REPAYS_SHARES, &[Term(0), Term(1), Term(2), Term(3), Term(4), ZERO, Fact(3), Signer, Exactly(number(9 * 32)), ZERO], PAIR),
];
const PLEDGE: Function = takes(0x238d_6579, PLEDGES, &[Term(0), Term(1), Term(2), Term(3), Term(4), Fact(3), Signer, Exactly(number(8 * 32)), ZERO], BACK);
const RELEASE: Function = takes(0x8720_316d, RELEASES, &[Term(0), Term(1), Term(2), Term(3), Term(4), Fact(3), Signer, Signer], BACK);
/// Lista takes slisBNB as collateral through a contract of its own.
const COLLATERAL: &[Function] = &[PLEDGE, RELEASE];

const VAULT: &[Function] = &[takes(0x6e55_3f65, SUPPLIES, &[Fact(3), Signer], TOKEN), VAULT_PAYS, VAULT_PAYS_SHARES];
const VAULT_BNB: &[Function] = &[sends(3, takes(0xf340_fa01, SUPPLIES, &[Signer], TOKEN)), VAULT_PAYS, VAULT_PAYS_SHARES];
const VAULT_PAYS: Function = takes(0xb460_af94, WITHDRAWS, &[Fact(3), Signer, Signer], TOKEN);
const VAULT_PAYS_SHARES: Function = takes(0xba08_7652, WITHDRAWS_SHARES, &[Fact(3), Signer, Signer], TOKEN);

const STAKING: Function = sends(3, takes(0xd0e3_0db0, CONVERTS, &[], PAIR));
/// Lido's stETH, whose one word names who referred the staker.
const LIDO: &[Function] = &[sends(3, takes(0xa190_3eab, CONVERTS, &[ZERO], PAIR))];
const WRAPPER: &[Function] = &[takes(0xea59_8cb0, CONVERTS, &[Fact(3)], PAIR), takes(0xde0e_9a3e, CONVERTS, &[Fact(3)], BACK)];
/// One request, of stETH or of wstETH.
const LIDO_QUEUE: &[Function] = &[
    takes(0xd668_1042, REQUESTS, &[Exactly(number(64)), Signer, Exactly(number(1)), Fact(3)], &[(2, 1), (4, 0)]),
    takes(0x19aa_6257, REQUESTS, &[Exactly(number(64)), Signer, Exactly(number(1)), Fact(3)], &[(2, 2), (4, 0)]),
    takes(0xf844_4436, CLAIMS, &[Fact(6)], &[(4, 0)]),
];
const LISTA: &[Function] = &[STAKING, takes(0x7454_00c9, REQUESTS, &[Fact(3)], BACK), takes(0x9160_82e5, CLAIMS, &[Fact(6)], &[(4, 0)])];
const ETHERFI: &[Function] = &[STAKING, takes(0x397a_1b28, REQUESTS, &[Signer, Fact(3)], BACK)];
const ETHERFI_WRAPPED: &[Function] = &[takes(0xccc1_43b8, REQUESTS, &[Fact(3), Signer], PAIR)];
const ETHERFI_REQUESTS: &[Function] = &[takes(0xb13a_cedd, CLAIMS, &[Fact(6)], &[(4, 0)])];
const ROCKET_POOL: &[Function] = &[STAKING];
const ROCKET_POOL_TOKEN: &[Function] = &[takes(0x4296_6c68, CONVERTS, &[Fact(3)], PAIR)];
const SKY: &[Function] = &[takes(0xf2c0_7aae, CONVERTS, &[Signer, Fact(3)], PAIR), takes(0x68f3_0150, CONVERTS, &[Signer, Fact(3)], BACK)];

const CURVE: &[Function] = &[
    takes(0x3df0_2124, SWAPS, &[Coin(2), Coin(4), Fact(3), Least(5)], &[]),
    takes(0x4515_cef3, ADDS_THREE, &[Fact(2), Fact(3), Fact(4), Least(5)], &[]),
    takes(0xecb5_86a5, REMOVES_THREE, &[Fact(2), Least(3), Least(4), Least(5)], &[]),
];

/// Its terms: wstETH, the fixed-rate token, its market and what redeems it. A call names no other route
/// or order, so everything after its amounts is the same each time.
const PENDLE: &[Function] = &[
    takes(0xc81f_847a, SWAPS, &[Signer, Term(2), Least(5), ZERO, Exactly(EVERYTHING), ZERO, Exactly(number(256)), Exactly(word(100_000_000_000_000)), Exactly(number(320)), Exactly(number(640)),
        Term(0), Fact(3), Term(0), ZERO, Exactly(number(160)), ZERO, ZERO, Exactly(number(128)), ZERO, ZERO,
        ZERO, ZERO, Exactly(number(160)), Exactly(number(192)), Exactly(number(224)), ZERO, ZERO, ZERO], PAIR),
    takes(0x594a_88cc, SWAPS, &[Signer, Term(2), Fact(3), Exactly(number(160)), Exactly(number(480)),
        Term(0), Least(5), Term(0), ZERO, Exactly(number(160)), ZERO, ZERO, Exactly(number(128)), ZERO, ZERO,
        ZERO, ZERO, Exactly(number(160)), Exactly(number(192)), Exactly(number(224)), ZERO, ZERO, ZERO], BACK),
    takes(0x47f1_de22, SWAPS, &[Signer, Term(3), Fact(3), Exactly(number(128)),
        Term(0), Least(5), Term(0), ZERO, Exactly(number(160)), ZERO, ZERO, Exactly(number(128)), ZERO, ZERO], BACK),
];

/// Its terms: the token here and there, and the other network's number at Wormhole. It pays the same
/// account there, takes no fee of its own, and sends what the message costs with the call.
const WORMHOLE: &[Function] = &[sends(6, takes(0x0f52_87b0, BRIDGES, &[Term(0), Fact(3), Term(2), Signer, ZERO, Free], PAIR))];
/// It pays the account the call names on Alephium, which it numbers 255, and takes no fee of its own.
const ALEPHIUM_BRIDGE: &[Function] = &[
    takes(0x07c1_ee72, BRIDGES_TO_ALEPHIUM, &[Fact(2), Fact(3), Exactly(number(255)), Exactly(number(192)), ZERO, Free, Fact(4), Fact(6), Fact(7)], &[]),
    sends(3, takes(0x2482_0ef8, BRIDGES_TO_ALEPHIUM, &[Exactly(number(255)), Exactly(number(128)), ZERO, Free, Fact(4), Fact(6), Fact(7)], TOKEN)),
];
/// `completeTransfer(bytes)`, the same on both bridges.
const COMPLETE: [u8; 4] = [0xc6, 0x87, 0x85, 0x19];

const USDC: Word = address("a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48");
const USDT: Word = address("dac17f958d2ee523a2206206994597c13d831ec7");
const DAI: Word = address("6b175474e89094c44da98b954eedeac495271d0f");
const USDS: Word = address("dc035d45d973e3ec169d2276ddab16f1e407384f");
const WBTC: Word = address("2260fac5e5542a773aa44fbcfedf7c193bc2c599");
const CBBTC: Word = address("cbb7c0000ab88b473b1f5afd9ef808440eed33bf");
const STETH: Word = address("ae7ab96520de3a18e5e111b5eaab095312d7fe84");
const WSTETH: Word = address("7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0");
const EETH: Word = address("35fa164735182de50811e8e2e824cfb9b6118ac2");
const WEETH: Word = address("cd5fe23c85820f7b72d0926fc9b05b43e359b7ee");
const RETH: Word = address("ae78736cd615f374d3085123a210448e74fc6393");
const FIXED_STETH: Word = address("b253eff1104802b97ac7e3ac9fdd73aece295a2c");
const BASE_USDC: Word = address("833589fcd6edb6e08f4c7c32d4f71b54bda02913");
const BASE_WETH: Word = address("4200000000000000000000000000000000000006");
const BNB_USDT: Word = address("55d398326f99059ff775485246999027b3197955");
const BNB_USDC: Word = address("8ac76a51cc950d9822d68b83fe1ad97b32cd580d");
const BNB_ETH: Word = address("2170ed0880ac9a755fd29b2688956bd959f933f8");
const BNB_WETH: Word = address("4db5a66e937a9f4473fa95b1caf1d1e1d62e29ea");
const BTCB: Word = address("7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c");
const SLISBNB: Word = address("b0b84d294e0c75a6abe60171b70edeb2efd14a1b");

const fn contract(chain_id: u64, at: &str, functions: &'static [Function], [first, second]: [Word; 2]) -> Contract {
    Contract { chain_id, address: address(at), terms: [first, second, NONE, NONE, NONE], functions }
}

const fn aave(chain_id: u64, at: &str) -> Contract { contract(chain_id, at, AAVE, [NONE; 2]) }
const fn vault(chain_id: u64, at: &str, token: Word) -> Contract { contract(chain_id, at, VAULT, [token, NONE]) }
const fn venus(at: &str, token: Word) -> Contract { contract(56, at, VENUS, [token, NONE]) }
const fn venus_collateral(market: &str, token: Word) -> Contract { contract(56, "fd36e2c2a6789db23113685031d7f16329158384", VENUS_COLLATERAL, [token, address(market)]) }

const fn morpho(collateral: Word, lends: Word, prices: &str) -> Contract {
    let terms = [lends, collateral, address(prices), address("870ac11d48b15db9a138cf899d20f13f79ba00bc"), word(860_000_000_000_000_000)];
    Contract { chain_id: 1, address: address("bbbbbbbbbb9cc5e90e3b3af64bdaf62c37eeffcb"), terms, functions: LOANS }
}
const fn morpho_on_base(collateral: Word, lends: Word, prices: &str) -> Contract {
    let mut market = morpho(collateral, lends, prices);
    (market.chain_id, market.terms[3]) = (8453, address("46415998764c29ab2a25cbea6254146d50d22687"));
    market
}
const fn lista(at: &str, functions: &'static [Function], collateral: Word, lends: Word, prices: &str) -> Contract {
    let terms = [lends, collateral, address(prices), address("fe7dae87ebb11a7beb9f534bb23267992d9cde7c"), word(800_000_000_000_000_000)];
    Contract { chain_id: 56, address: address(at), terms, functions }
}
const LISTA_LOANS: &str = "8f73b65b4caaf64fba2af91cc5d4a2a1318e5d8c";
const LISTA_PRICES: &str = "f3afd82a4071f272f403dc176916141f44e6c750";
const SLISBNB_PRICES: &str = "21650e416dc6c89486b2e654c86cc2c36c597b58";

const CONTRACTS: [Contract; 56] = [
    aave(1, "87870bca3f3fd6335c3f4ce8392d69350b4fa4e2"),
    aave(8453, "a238dd80c259a72e81d7e4664a9801593f98d1c5"),
    aave(56, "6807dc923806fe8fd134338eabca509979a7e0cb"),
    // SparkLend, which runs Aave's contracts
    aave(1, "c13e21b648a5ee794902342038ff3adab66be987"),
    contract(1, "c3d688b66703497daa19211eedff47f25384cdc3", COMPOUND, [NONE; 2]),
    // Venus
    contract(56, "a07c5b74c9b40447a954e1466938b865b6bbea36", VENUS_BNB, [COIN, NONE]),
    contract(56, "5efa1e46f4fd738ff721f5aebc895b970f13e8a1", VENUS_WHOLE, [COIN, NONE]),
    venus("fd5840cd36d94d7229439859c0112a4185bc0255", BNB_USDT),
    venus("eca88125a5adbe82614ffc12d0db554e2e2867c8", BNB_USDC),
    venus("882c173bc7ff3b7786ca16dfed3dfffb9ee7847b", BTCB),
    venus("f508fcd89b8bd15579dc79a6827cb4686a3592c8", BNB_ETH),
    venus_collateral("a07c5b74c9b40447a954e1466938b865b6bbea36", COIN),
    venus_collateral("fd5840cd36d94d7229439859c0112a4185bc0255", BNB_USDT),
    venus_collateral("eca88125a5adbe82614ffc12d0db554e2e2867c8", BNB_USDC),
    venus_collateral("882c173bc7ff3b7786ca16dfed3dfffb9ee7847b", BTCB),
    venus_collateral("f508fcd89b8bd15579dc79a6827cb4686a3592c8", BNB_ETH),
    // Morpho's loan markets, then its vaults
    morpho(CBBTC, USDC, "a6d6950c9f177f1de7f7757fb33539e3ec60182a"),
    morpho(WETH, USDC, "0f948cba8231db7898ef36a4212581ad7b1b4580"),
    morpho(WBTC, USDC, "dddd770badd886df3864029e4b377b5f6a2b6b83"),
    morpho(WBTC, USDT, "008bf4b1cda0cc9f0e882e0697f036667652e1ef"),
    morpho(WSTETH, USDC, "e087ad7fe989cf63f8383579d160a20ee7e69f9f"),
    morpho(WSTETH, USDT, "95db30fab9a3754e42423000df27732cb2396992"),
    morpho_on_base(CBBTC, BASE_USDC, "663becd10dae6c4a3dcd89f1d76c1174199639b9"),
    morpho_on_base(BASE_WETH, BASE_USDC, "fea2d58cefcb9fcb597723c6bae66ffe4193afe4"),
    vault(1, "beef088055857739c12cd3765f20b7679def0f51", USDC),
    vault(1, "8c106eedad96553e64287a5a6839c3cc78afa3d0", USDC),
    vault(1, "beef003c68896c7d2c3c60d363e8d71a49ab2bf9", USDT),
    vault(8453, "beef0e0834849acc03f0089f01f4f1eeb06873c9", BASE_USDC),
    vault(8453, "050ce30b927da55177a4914ec73480238bad56f0", BASE_USDC),
    // Lista's
    lista(LISTA_LOANS, LOANS, BTCB, BNB_USDC, LISTA_PRICES),
    lista(LISTA_LOANS, LOANS, BTCB, BNB_USDT, LISTA_PRICES),
    lista(LISTA_LOANS, LOANS, SLISBNB, BNB_USDT, SLISBNB_PRICES),
    lista("33f7a980a246f9b8fea2254e3065576e127d4d5f", COLLATERAL, SLISBNB, BNB_USDT, SLISBNB_PRICES),
    contract(56, "367384c54756a25340c63057d87ea22d47fd5701", VAULT_BNB, [COIN, NONE]),
    // Sky's and Spark's savings
    vault(1, "a3931d71877c0e7a3148cb7eb4463524fec27fbd", USDS),
    vault(1, "83f20f44975d03b1b09e64809b757c47f942beea", DAI),
    vault(1, "28b3a8fb53b741a8fd78c0fb9a6b2393d896a43d", USDC),
    vault(1, "e2e7a17dff93280dec073c995595155283e3c372", USDT),
    vault(1, "fe6eb3b609a7c8352a241f7f3a21cea4e9209b8f", WETH),
    // Lido
    contract(1, "ae7ab96520de3a18e5e111b5eaab095312d7fe84", LIDO, [COIN, STETH]),
    contract(1, "7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0", WRAPPER, [STETH, WSTETH]),
    Contract { terms: [COIN, STETH, WSTETH, NONE, NONE], ..contract(1, "889edc2edab5f40e902b864ad4d7ade8e412f9b1", LIDO_QUEUE, [NONE; 2]) },
    contract(56, "1adb950d8bb3da4be104211d5ab038628e477fe6", LISTA, [COIN, SLISBNB]),
    // ether.fi
    contract(1, "308861a430be4cce5502d0a12724771fc6daf216", ETHERFI, [COIN, EETH]),
    contract(1, "cd5fe23c85820f7b72d0926fc9b05b43e359b7ee", WRAPPER, [EETH, WEETH]),
    contract(1, "fbfe6b9cee0e555bad7e2e7309effc75200cbe38", ETHERFI_WRAPPED, [WEETH, COIN]),
    contract(1, "7d5706f6ef3f89b3951e23e557cdfbc3239d4e2c", ETHERFI_REQUESTS, [COIN, NONE]),
    // Rocket Pool
    contract(1, "ce15294273cfb9d9b628f4d61636623decdf4fdc", ROCKET_POOL, [COIN, RETH]),
    contract(1, "ae78736cd615f374d3085123a210448e74fc6393", ROCKET_POOL_TOKEN, [RETH, COIN]),
    contract(1, "3225737a9bbb6473cb4a45b7244aca2befdb276a", SKY, [DAI, USDS]),
    Contract { terms: [DAI, USDC, USDT, NONE, NONE], ..contract(1, "bebc44782c7db0a1a60cb6fe97d0b483032ff1c7", CURVE, [NONE; 2]) },
    Contract {
        terms: [WSTETH, FIXED_STETH, address("34280882267ffa6383b363e278b027be083bbe3b"), address("04b7fa1e727d7290d6e24fa9b426d0c940283a95"), NONE],
        ..contract(1, "888888888889758f76e7103c6cbf23abbf58f946", PENDLE, [NONE; 2])
    },
    Contract { terms: [WETH, BNB_WETH, number(4), NONE, NONE], ..contract(1, "3ee18b2214aff97000d974cf647e7c347e8fa585", WORMHOLE, [NONE; 2]) },
    Contract { terms: [BNB_WETH, WETH, number(2), NONE, NONE], ..contract(56, "b6f6d86a8f9879a9c87f643768d9efc38c1da6e7", WORMHOLE, [NONE; 2]) },
    contract(1, "579a3bde631c3d8068cbfe3dc45b0f14ec18dd43", ALEPHIUM_BRIDGE, [COIN, NONE]),
    contract(56, "2971f580c34d3d584e0342741c6a622f69424dd8", ALEPHIUM_BRIDGE, [COIN, NONE]),
];

/// Puts what `words` of a call say in `facts`, or refuses them.
fn matches(function: &[Is], terms: &[Word; 5], signer: &Word, words: &[u8], facts: &mut [Word; 8]) -> bool {
    words.len() == 32 * function.len() && function.iter().zip(words.chunks_exact(32)).all(|(is, word)| match is {
        Signer => word == signer,
        Exactly(wanted) => word == wanted,
        Term(at) => word == terms[*at],
        Fact(at) => {
            facts[*at].copy_from_slice(word);
            true
        }
        Least(at) => {
            facts[*at].copy_from_slice(word);
            word != NONE
        }
        Coin(at) => match terms.get(usize::from(word[31])) {
            Some(token) if word[..31] == NONE[..31] && *token != NONE => {
                facts[*at] = *token;
                true
            }
            _ => false,
        },
        Free => true,
    })
}

/// Nothing for a contract not listed here, no facts for a call to one of them that is not as listed.
/// Some are tokens as well, and `read_token` reads a permission on any token or a transfer of it.
pub fn read(call: &Call) -> Option<Option<[Word; 8]>> {
    if call.data.starts_with(&APPROVE) || call.data.starts_with(&TRANSFER) {
        return None;
    }
    let mut listed = CONTRACTS.iter().filter(|contract| contract.chain_id == call.chain_id && contract.address == call.to).peekable();
    let does = listed.peek()?.functions[0].does;
    if matches!(does, BRIDGES | BRIDGES_TO_ALEPHIUM) && call.data.starts_with(&COMPLETE) {
        return Some(bridged(call, does == BRIDGES_TO_ALEPHIUM));
    }
    Some(listed.find_map(|contract| {
        let mut facts = [NONE; 8];
        let function = contract.functions.iter().find(|function| {
            call.data.strip_prefix(&function.selector).is_some_and(|words| matches(function.words, &contract.terms, &call.from, words, &mut facts))
        })?;
        match function.sends {
            Some(at) => facts[at] = call.value,
            None if call.value != NONE => return None,
            None => {}
        }
        for (fact, term) in function.names {
            facts[*fact] = contract.terms[*term];
        }
        (facts[0], facts[1]) = (call.to, number(function.does));
        Some(facts)
    }))
}

/// A transfer another network sent, whose signed message names who is paid: here only the signer. The
/// Alephium Bridge's names the network it is for as well, and how many bytes the account has.
fn bridged(call: &Call, alephium: bool) -> Option<[Word; 8]> {
    let bytes = call.data.get(4 + 2 * 32..)?;
    // The message starts after its signatures. It carries its kind, an amount, a token, that token's network and who is paid.
    let start = 6 + 66 * usize::from(*bytes.get(5)?) + if alephium { 53 } else { 51 };
    let carried: &[u8; 99] = bytes.get(start..start + 99)?.try_into().ok()?;
    let word = |at: usize| -> Word { carried[at..at + 32].try_into().unwrap_or(NONE) };
    let paid = if alephium { carried[67..69] == [0, 20] && carried[69..89] == call.from[12..] } else { carried[67..] == call.from };
    let network = number(u32::from(carried[65]) << 8 | u32::from(carried[66]));
    // The message fills the call: nothing follows it but the zeros up to a whole word.
    let length = u32::from_be_bytes(call.data[64..68].try_into().ok()?);
    let whole = call.data[36..68] == number(length) && (length as usize).div_ceil(32) == bytes.len().div_ceil(32) && bytes.len() % 32 == 0;
    (call.value == NONE && call.data[4..36] == number(32) && whole && carried[0] == 1 && paid)
        .then(|| [call.to, number(CLAIMS_BRIDGED), word(33), word(1), network, NONE, NONE, NONE])
}

#[cfg(kani)]
fn half(word: &[u8], half: usize) -> u128 { u128::from_be_bytes(word[16 * half..][..16].try_into().unwrap()) }

/// Whatever a function's words must be, and whatever a call's are: one that is read pays and names no
/// one but the signer where the list says so, and its facts are its own words.
#[cfg(kani)]
#[kani::proof]
#[kani::unwind(33)]
fn a_listed_call_is_read_as_the_list_says() {
    let function: [Is; 3] = kani::any();
    let place = |is: &Is| match is { Term(at) => *at < 5, Fact(at) | Least(at) | Coin(at) => *at < 8, _ => true };
    kani::assume(function.iter().all(place));
    // No list gives two words one fact.
    let fact = |is: &Is| match is { Fact(at) | Least(at) | Coin(at) => Some(*at), _ => None };
    kani::assume((0..3).all(|one| (0..one).all(|other| fact(&function[one]).is_none() || fact(&function[one]) != fact(&function[other]))));
    let (terms, signer, words): ([Word; 5], Word, [u8; 96]) = (kani::any(), kani::any(), kani::any());
    let mut facts = [NONE; 8];
    let read = matches(&function, &terms, &signer, &words, &mut facts);
    let at: usize = kani::any();
    kani::assume(at < 3);
    let word = &words[32 * at..][..32];
    let same = |other: &Word| half(word, 0) == half(other, 0) && half(word, 1) == half(other, 1);
    assert!(!read || match &function[at] {
        Signer => same(&signer),
        Exactly(wanted) => same(wanted),
        Term(term) => same(&terms[*term]),
        Fact(fact) => same(&facts[*fact]),
        Least(fact) => same(&facts[*fact]) && !same(&NONE),
        Coin(fact) => half(word, 0) == 0 && half(word, 1) < 5 && facts[*fact] == terms[word[31] as usize],
        Free => true,
    });
    kani::cover!(read && matches!(function[0], Signer) && matches!(function[1], Fact(_)), "a call for the signer is read");
}

/// Whatever the message says, one that is read pays the signer.
#[cfg(kani)]
#[kani::proof]
#[kani::unwind(33)]
fn a_bridged_transfer_is_claimed_only_for_its_signer() {
    // One signature is enough: where the message starts moves with their number alone.
    let (data, alephium): ([u8; 4 + 64 + 6 + 66 + 53 + 99], bool) = (kani::any(), kani::any());
    kani::assume(data[4 + 64 + 5] <= 1);
    let call = Call { chain_id: 1, from: kani::any(), to: kani::any(), value: kani::any(), data: &data };
    let read = bridged(&call, alephium);
    if let Some([_, _, token, amount, ..]) = read {
        let carried = &data[4 + 64 + 6 + 66 * usize::from(data[4 + 64 + 5]) + if alephium { 53 } else { 51 }..];
        assert!(carried[0] == 1 && carried[1..33] == amount && carried[33..65] == token && call.value == NONE);
        assert!(if alephium { carried[69..89] == call.from[12..] } else { carried[67..99] == call.from });
    }
    kani::cover!(read.is_some() && alephium, "a claim from the Alephium Bridge is read");
    kani::cover!(read.is_some() && !alephium, "a claim from Wormhole is read");
}
