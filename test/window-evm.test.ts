import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInContext } from "node:vm";
import { readWalletCall } from "../src/wallet-check.ts";
import { approveTestRequest, evmAddress, evmTransaction, evmWindow, walletCheck, walletWindow } from "./window.ts";

test("the wallet window sends exact EVM fields on the reviewed network and reports only a valid transaction hash", async () => {
  const { context, calls, listeners } = evmWindow({ chain: "0x1" });
  await runInContext("submitEvmTransaction()", context);
  assert.deepEqual(calls.find((call) => call.method === "wallet_switchEthereumChain")?.params, [{ chainId: "0x38" }]);
  assert.deepEqual(calls.find((call) => call.method === "eth_sendTransaction")?.params, [{ from: evmAddress, to: evmTransaction.to, data: evmTransaction.data, value: "0x0", chainId: "0x38", gas: "0x186a0", gasPrice: "0x3b9aca00" }]);
  assert.equal(context.result.txHash, `0x${"ab".repeat(32)}`);
  assert.equal(context.result.chainId, 56);
  assert.equal(context.result.walletId, "metamask");
  assert.equal(listeners.size, 0);
  const invalid = evmWindow({ hash: "wrong transaction hash" });
  await assert.rejects(runInContext("submitEvmTransaction()", invalid.context), /valid transaction hash/);
  assert.equal(invalid.context.result, undefined);
});

test("MetaMask is asked once to share the account a request was prepared for, which is named if it stays unshared", async () => {
  const other = "0x" + "2".repeat(40);
  const unshared = (name: string) => ({ message: `${name} is not sharing 0x111…11111, the account this request was prepared for. Select it in the wallet and try again.` });
  // MetaMask ticks what it already shares and the accounts the request names, so most people just press Connect.
  const connect = (named: string[]) => [other, ...named];
  const refuse = (code: number) => () => { throw Object.assign(new Error("Refused"), { code }); };
  for (const [name, answer, asked, refusal] of [
    ["MetaMask", connect, ["eth_requestAccounts", "wallet_requestPermissions", "eth_accounts"], null],
    ["MetaMask", () => [other], ["eth_requestAccounts", "wallet_requestPermissions", "eth_accounts"], unshared("MetaMask")],
    ["MetaMask", refuse(4001), ["eth_requestAccounts", "wallet_requestPermissions"], { code: 4001 }],
    ["MetaMask", refuse(-32002), ["eth_requestAccounts", "wallet_requestPermissions"], { code: -32002 }],
    // What MetaMask answers when it does not hold the named account.
    ["MetaMask", refuse(-32603), ["eth_requestAccounts", "wallet_requestPermissions"], unshared("MetaMask")],
    ["Phantom", connect, ["eth_requestAccounts"], unshared("Phantom")],
  ] as const) {
    for (const submit of ["submitEvmTransaction()", "orderWallet()"]) {
      const context = walletWindow({});
      const methods: string[] = [];
      let shared = [other];
      context.item = { name, evm: { request: async ({ method, params }: { method: string; params?: any[] }) => {
        methods.push(method);
        if (method === "wallet_requestPermissions") {
          const caveats = params![0].eth_accounts.caveats ?? [];
          shared = answer(caveats.flatMap((caveat: any) => caveat.type === "restrictReturnedAccounts" ? caveat.value : []));
        }
        if (method === "eth_chainId") return "0x38";
        if (method === "eth_sendTransaction") return `0x${"ab".repeat(32)}`;
        return shared;
      } } };
      context.request = { kind: "submitEvmTransaction", expectedAddress: evmAddress, transaction: evmTransaction, summary: "Bridge 1 ALPH", walletId: name.toLowerCase() };
      runInContext("current.session = request; discoverWallets = async () => [item]; postResult = async () => {};", context);
      const signed = runInContext(submit, context);
      if (refusal) await assert.rejects(signed, refusal);
      else await signed;
      assert.deepEqual(methods.slice(0, asked.length), asked);
      assert.equal(methods.includes("eth_sendTransaction"), !refusal && submit === "submitEvmTransaction()");
    }
  }
});

test("the injected wallet simulates an approved continuation or retry before opening its signature request", async () => {
  const allowanceError = "execution reverted: ERC20: insufficient allowance";
  for (const [actionRef, preflightErrors, simulations, refusal] of [
    [{ approvalActionId: "allowance", walletId: "metamask" }, Array(5).fill(allowanceError), 5, /insufficient token allowance.*Nothing was sent.*Refresh the review/],
    [{ approvalActionId: "allowance", walletId: "metamask" }, [allowanceError, allowanceError], 3, null],
    [{ approvalActionId: "allowance", walletId: "metamask" }, ["execution reverted: liquidity"], 1, /contract refused.*Nothing was sent/],
    [{ actionId: "earlier-attempt", walletId: "metamask" }, [], 1, null],
  ] as const) {
    const { context, calls } = evmWindow({ preflightErrors: [...preflightErrors] });
    context.setTimeout = (callback: () => void, delay: number) => setTimeout(callback, delay < 20_000 ? 0 : delay);
    approveTestRequest(context, "evm", actionRef);
    await runInContext("runAndReport()", context);
    const { from, to, data } = evmTransaction;
    assert.deepEqual(calls.find((call) => call.method === "eth_call")?.params, [{ from, to, data, value: "0x0" }, "pending"]);
    assert.equal(calls.filter((call) => call.method === "eth_call").length, simulations);
    if (refusal) {
      assert.equal(calls.some((call) => call.method === "eth_sendTransaction"), false);
      assert.equal(context.result.submissionAttempted, false);
      assert.equal(context.result.walletRejected, false);
      assert.match(context.result.error, refusal);
    } else {
      assert.ok(calls.findIndex((call) => call.method === "eth_call") < calls.findIndex((call) => call.method === "eth_sendTransaction"));
      assert.equal(calls.filter((call) => call.method === "eth_sendTransaction").length, 1);
      assert.equal(context.result.ok, true);
    }
  }
});

test("the browser approval gates the exact Uniswap wallet arguments", async () => {
  const router = "0xE592427A0AEce92De3Edee1F18E0157C05861564";
  const handle = "a".repeat(32);
  const actionId = "b".repeat(64);
  const word = (value: bigint) => value.toString(16).padStart(64, "0");
  const call = (minimum: bigint) => "0x414bf389" + [
    0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2n, 0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48n,
    500n, BigInt(evmAddress), 1_795_000_000n, 10n ** 18n, minimum, 0n,
  ].map(word).join("");
  const approved = { ...evmTransaction, to: router, chainId: 1, data: call(2_475_000_000n) };
  const reference = { conversationId: "chat", selectionEventId: "selection" };
  for (const change of ["none", "minimum", "deadline", "native value", "fee", "request", "missing", "kind"] as const) {
    const { context, calls } = evmWindow({ chain: "0x1" });
    const transaction = {
      ...approved,
      data: change === "minimum" ? call(2_450_000_000n)
        : change === "deadline" ? approved.data.replace(word(1_795_000_000n), word(1_795_000_001n)) : approved.data,
      value: change === "native value" ? "0x1" : approved.value,
      gasPrice: change === "fee" ? "0x4b9aca00" : approved.gasPrice,
    };
    context.request = {
      ...context.request, transaction, kind: change === "kind" ? "sign" : "submitEvmTransaction",
      walletAction: change === "missing" ? undefined : { kind: "evm", actionRef: reference, data: transaction },
      walletActionId: change === "request" ? "c".repeat(64) : actionId,
    };
    const walletAction = { kind: "evm", actionRef: reference, data: approved };
    context.approval = { handle, actionId, walletId: "metamask", walletAction };
    runInContext(`current.session = request; current.approvalHandle = ${change === "missing" ? "undefined" : JSON.stringify(handle)};
      takeWalletApproval = async () => approval;`, context);
    if (change === "none") {
      await runInContext("run()", context);
      const sends = calls.filter(({ method }) => method === "eth_sendTransaction");
      assert.equal(sends.length, 1);
      assert.equal((sends[0].params?.[0] as { data: string }).data, approved.data);
    } else {
      await assert.rejects(runInContext("run()", context), /approval|approved/, change);
      assert.deepEqual(calls, [], change);
    }
  }
});

test("the wallet page signs only the KyberSwap transaction it read as the approved swap", async () => {
  const { base } = JSON.parse(readFileSync(new URL("./fixtures/kyberswap_builds.json", import.meta.url), "utf8"));
  const from = "0x742d35cc6634c0532925a3b844bc454e4438f44e";
  const other = "1".repeat(40);
  const swap = { ...evmTransaction, chainId: 8453 as const, from, to: base.data.routerAddress, value: "0x0", data: base.data.data };
  const call = readWalletCall(walletCheck, swap)!;
  assert.deepEqual({ ...call, minimum: undefined }, { operation: "kyberswap_swap", input: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    output: `0x${"ee".repeat(20)}`, amount: "100000000", minimum: undefined });
  const approve = { ...swap, to: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    data: `0x095ea7b3${"0".repeat(24)}${swap.to.slice(2).toLowerCase()}${(100_000_000).toString(16).padStart(64, "0")}` };
  const approval = { operation: "kyberswap_approve", input: approve.to, spender: swap.to.toLowerCase(), amount: "100000000" };
  const refused = /Nothing was sent/;
  for (const [change, transaction, approved, refusal] of [
    ["the swap", swap, call, null],
    ["the approval", approve, approval, null],
    ["an older page that names no terms", swap, undefined, null],
    ["another receiver", { ...swap, data: swap.data.replaceAll(from.slice(2), other) }, undefined, refused],
    ["another amount", swap, { ...call, amount: "5000000" }, refused],
    ["a lower minimum than shown", swap, { ...call, minimum: `${call.operation === "kyberswap_swap" && BigInt(call.minimum) + 1n}` }, refused],
    ["coin the swap does not use", { ...swap, value: "0x1" }, undefined, refused],
    ["another network", { ...swap, chainId: 1 }, undefined, refused],
    ["another contract", { ...swap, to: `0x${other}` }, call, refused],
    ["an approval instead of the swap", approve, call, refused],
    ["a larger approval", { ...approve, data: `${approve.data.slice(0, -64)}${"f".repeat(64)}` }, approval, refused],
    ["an approval with more behind it", { ...approve, data: `${approve.data}00` }, undefined, refused],
  ] as const) {
    const { context, calls } = evmWindow({ chain: `0x${transaction.chainId.toString(16)}`, currentAccounts: [from] });
    Object.assign(context.request, { transaction, expectedAddress: from });
    approveTestRequest(context, "evm");
    if (approved) context.approval.intent = { operation: "checked_call", call: approved };
    if (refusal) await assert.rejects(runInContext("run()", context), refusal, change);
    else await runInContext("run()", context);
    assert.equal(calls.filter(({ method }) => method === "eth_sendTransaction").length, refusal ? 0 : 1, change);
  }
});

test("the wallet window adds Base or BNB Chain to a wallet that does not know it, then sends there", async () => {
  const { gasPrice: _gasPrice, ...transaction } = evmTransaction;
  for (const [sent, chainId, name] of [
    [{ ...transaction, chainId: 8453, maxFeePerGas: "0x989680", maxPriorityFeePerGas: "0xf4240" }, "0x2105", "Base"],
    [evmTransaction, "0x38", "BNB Chain"],
  ] as const) {
    const { context, calls } = evmWindow({ chain: "0x1", unknownChain: true });
    context.request = { ...context.request, transaction: sent };
    runInContext("current.session = request;", context);
    await runInContext("submitEvmTransaction()", context);
    const [added] = calls.find((call) => call.method === "wallet_addEthereumChain")!.params as [{ chainId: string; chainName: string }];
    assert.deepEqual([added.chainId, added.chainName], [chainId, name]);
    assert.equal((calls.find((call) => call.method === "eth_sendTransaction")?.params?.[0] as { chainId: string }).chainId, chainId);
    assert.equal(context.result.chainId, sent.chainId);
  }
});

test("the wallet window sends only the reviewed EIP-1559 fee fields on Ethereum", async () => {
  const { context, calls, listeners } = evmWindow({ chain: "0x38" });
  const { gasPrice: _gasPrice, ...transaction } = evmTransaction;
  context.request = { ...context.request, transaction: { ...transaction, chainId: 1, maxFeePerGas: "0x02540be400", maxPriorityFeePerGas: "0x059682f00" } };
  runInContext("current.session = request;", context);
  await runInContext("submitEvmTransaction()", context);
  assert.deepEqual(calls.find((call) => call.method === "wallet_switchEthereumChain")?.params, [{ chainId: "0x1" }]);
  assert.deepEqual(calls.find((call) => call.method === "eth_sendTransaction")?.params, [{
    from: evmAddress, to: evmTransaction.to, data: evmTransaction.data, value: "0x0", chainId: "0x1", gas: "0x186a0",
    maxFeePerGas: "0x2540be400", maxPriorityFeePerGas: "0x59682f00",
  }]);
  assert.equal(context.result.chainId, 1);
  assert.equal(listeners.size, 0);
});

test("the wallet window rejects mixed, partial or malformed EVM fee models before wallet submission", async () => {
  const { gasPrice: _gasPrice, ...transaction } = evmTransaction;
  for (const fees of [
    {}, { gasPrice: "0x0" }, { gasPrice: 1000000000 }, { gasPrice: null }, { gasPrice: "0xnothex" },
    { maxFeePerGas: "0xa" }, { maxPriorityFeePerGas: "0x1" },
    { maxFeePerGas: "0xa", maxPriorityFeePerGas: "0xb" },
    { maxFeePerGas: "0x0", maxPriorityFeePerGas: "0x1" },
    { maxFeePerGas: "0xa", maxPriorityFeePerGas: "0x0" },
    { maxFeePerGas: "0xa", maxPriorityFeePerGas: null },
    { maxFeePerGas: 10, maxPriorityFeePerGas: "0x1" },
    { maxFeePerGas: "0xa", maxPriorityFeePerGas: "0xnothex" },
    { gasPrice: "0x1", maxFeePerGas: "0xa", maxPriorityFeePerGas: "0x1" },
    { gasPrice: "0x1", maxFeePerGas: "0xa" },
    { gasPrice: "0x1", maxPriorityFeePerGas: "0x1" },
  ]) {
    const { context, calls } = evmWindow();
    context.request = { ...context.request, transaction: { ...transaction, ...fees } };
    runInContext("current.session = request;", context);
    await assert.rejects(runInContext("submitEvmTransaction()", context), /invalid EVM transaction/);
    assert.equal(calls.length, 0, "invalid fee models are rejected before requesting the wallet");
    assert.equal(context.result, undefined);
  }
});

test("the wallet window refuses account or network changes and malformed EVM requests before submission", async () => {
  for (const options of [{ chain: "0x1", switchChain: false }, { currentAccounts: [evmTransaction.to] }, { changeOnCheck: true }]) {
    const { context, calls } = evmWindow(options);
    await assert.rejects(runInContext("submitEvmTransaction()", context), /changed accounts or networks/);
    assert.equal(calls.some((call) => call.method === "eth_sendTransaction"), false);
  }
  for (const mutation of [{ chainId: 42161 }, { from: evmTransaction.to }, { to: `0x${"00".repeat(20)}` }, { gasLimit: "0x0" }, { data: "0xnothex" }, { arbitrary: "unverified" }]) {
    const { context, calls } = evmWindow();
    context.request = { ...context.request, transaction: { ...evmTransaction, ...mutation } };
    runInContext("current.session = request;", context);
    await assert.rejects(runInContext("submitEvmTransaction()", context), /invalid EVM transaction/);
    assert.equal(calls.some((call) => call.method === "eth_sendTransaction"), false);
  }
});

test("the wallet window preserves the reviewed nonce and refuses malformed or out-of-range nonces", async () => {
  for (const nonce of ["0x0", "0x02", "0xfffffffffffffffe"]) {
    const { context, calls } = evmWindow();
    context.request = { ...context.request, transaction: { ...evmTransaction, nonce } };
    runInContext("current.session = request;", context);
    await runInContext("submitEvmTransaction()", context);
    const sent = calls.find((call) => call.method === "eth_sendTransaction")?.params?.[0] as {nonce: string};
    assert.equal(sent.nonce, `0x${BigInt(nonce).toString(16)}`);
  }
  for (const nonce of [null, 1, "", "0x", "0xnothex", "0xffffffffffffffff", "0x10000000000000000"]) {
    const { context, calls } = evmWindow();
    context.request = { ...context.request, transaction: { ...evmTransaction, nonce } };
    runInContext("current.session = request;", context);
    await assert.rejects(runInContext("submitEvmTransaction()", context), /invalid EVM transaction/);
    assert.equal(calls.length, 0);
  }
});

test("the wallet window identifies EVM failures before dispatch without claiming ambiguous submissions were rejected", async () => {
  for (const setup of [
    "discoverWallets = async () => [];",
    "evmAccounts = async () => { throw new Error('Account connection failed'); };",
    "provider.request = async ({method}) => { if (method === 'eth_chainId') return '0x1'; throw new Error('Network is not installed'); };",
  ]) {
    const {context, calls} = evmWindow();
    approveTestRequest(context, "evm");
    runInContext(setup, context);
    await runInContext("runAndReport()", context);
    assert.equal(context.result.ok, false);
    assert.equal(context.result.submissionAttempted, false);
    assert.equal(context.result.walletRejected, false);
    assert.equal(calls.some(call => call.method === "eth_sendTransaction"), false);
  }
  for (const options of [{chain:"0x1",switchChain:false}, {currentAccounts:[evmTransaction.to]}, {changeOnCheck:true}]) {
    const {context, calls} = evmWindow(options);
    approveTestRequest(context, "evm");
    await runInContext("runAndReport()", context);
    assert.equal(context.result.submissionAttempted, false);
    assert.equal(calls.some(call => call.method === "eth_sendTransaction"), false);
  }
  for (const error of ["Object.assign(new Error('Unexpected error'), {code:-32603})", "new Error('The request was rejected in the wallet.')", "Object.assign(new Error('User rejected'), {code:4001})"]) {
    const {context} = evmWindow();
    approveTestRequest(context, "evm");
    runInContext(`const originalRequest = provider.request; provider.request = async (request) => { if (request.method === 'eth_sendTransaction') throw ${error}; return originalRequest(request); };`, context);
    await runInContext("runAndReport()", context);
    assert.equal(runInContext("footer.hidden && walletNote.hidden", context), true, "no pending wallet prompt after a rejection or error");
    assert.equal(context.result.submissionAttempted, true);
    assert.equal(context.result.walletRejected, error.includes("4001"));
    if (error.includes("-32603")) assert.doesNotMatch(context.result.error, /before signing|nothing was sent/);
  }
  const invalid = evmWindow({hash:"invalid"});
  approveTestRequest(invalid.context, "evm");
  await runInContext("runAndReport()", invalid.context);
  assert.equal(invalid.context.result.submissionAttempted, true);
  assert.equal(invalid.context.result.walletRejected, false);
});
