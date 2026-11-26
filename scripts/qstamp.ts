/**
 * qstamp.ts - stamp a file's SHA-256 on QoreChain testnet, and check it later.
 *
 *   pnpm qstamp hash  <file>            print the file's SHA-256 (nothing is sent)
 *   pnpm qstamp stamp <file> [label]    record the hash (needs a live EVM window: pnpm window open)
 *   pnpm qstamp check <file>            read the stamp back, and the hybrid-signed
 *                                       transaction that authorised the stamper's window
 *
 * The file never leaves this computer: only its 32-byte hash goes on chain.
 * The contract address comes from QSTAMP_ADDRESS, or from the Ignition
 * deployment (ignition/deployments/chain-9800/deployed_addresses.json).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { evmToQor } from "@qorechain/sdk";
import { evmWindowStatus } from "@qorechain/evm";

const REST = "https://api-testnet.qore.host";
const EXPLORER = "https://explore.qore.network";
const diana = defineChain({
  id: 9800,
  name: "QoreChain testnet (diana)",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: ["https://evm-testnet.qore.host"] } },
});
const abi = parseAbi([
  "function stamp(bytes32 fileHash, string label)",
  "function lookup(bytes32 fileHash) view returns (address stamper, uint64 time, uint64 blockNumber, string label)",
  "event Stamped(bytes32 indexed fileHash, address indexed stamper, uint64 time, string label)",
]);
const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

export function fileHash(path: string): Hex {
  return `0x${createHash("sha256").update(readFileSync(path)).digest("hex")}`;
}

function contractAddress(): Hex {
  const env = process.env.QSTAMP_ADDRESS?.trim();
  if (env) return env as Hex;
  const f = "ignition/deployments/chain-9800/deployed_addresses.json";
  if (!existsSync(f)) throw new Error("No Stamp deployment yet: run `pnpm deploy:stamp` (or set QSTAMP_ADDRESS)");
  const a = (JSON.parse(readFileSync(f, "utf8")) as Record<string, string>)["StampModule#Stamp"];
  if (!a) throw new Error(`${f} has no StampModule#Stamp`);
  return a as Hex;
}

const publicClient = () => createPublicClient({ chain: diana, transport: http() });

async function lookup(hash: Hex) {
  const [stamper, time, blockNumber, label] = await publicClient().readContract({
    address: contractAddress(),
    abi,
    functionName: "lookup",
    args: [hash],
  });
  return { stamper, time, blockNumber, label };
}

type Attr = { key: string; value: string };
type TxResp = {
  txhash: string;
  height: string;
  code: number;
  timestamp?: string;
  events?: { type: string; attributes: Attr[] }[];
};

function decode(s: string): string {
  // Older Cosmos SDK versions return event attributes in base64.
  if (/^[A-Za-z0-9+/]+=*$/.test(s) && s.length % 4 === 0) {
    const d = Buffer.from(s, "base64").toString("utf8");
    if (/^[\x20-\x7e]*$/.test(d)) return d;
  }
  return s;
}

/** Hybrid-verified transactions of `qor` (pqc_hybrid_verify.address), newest first. The testnet REST takes `query=` (Cosmos SDK 0.50). */
export async function hybridTxs(
  qor: string,
  limit = 30,
): Promise<{ hash: string; height: bigint; status: string; time?: string }[]> {
  const q = encodeURIComponent(`pqc_hybrid_verify.address='${qor}'`);
  const urls = [
    `${REST}/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_DESC&pagination.limit=${limit}`,
  ];
  let body: { tx_responses?: TxResp[] } | undefined;
  for (const u of urls) {
    const res = await fetch(u);
    if (res.ok) {
      body = (await res.json()) as { tx_responses?: TxResp[] };
      break;
    }
  }
  if (!body) throw new Error("transaction search failed on the public REST endpoint");
  const out: { hash: string; height: bigint; status: string; time?: string }[] = [];
  for (const t of body.tx_responses ?? []) {
    const ev = (t.events ?? []).find((e) => e.type === "pqc_hybrid_verify");
    if (!ev || t.code !== 0) continue;
    const status =
      ev.attributes.map((a) => [decode(a.key), decode(a.value)]).find(([k]) => k === "status")?.[1] ?? "?";
    out.push({ hash: t.txhash, height: BigInt(t.height), status, time: t.timestamp });
  }
  return out;
}

async function cmdHash(file: string) {
  console.log(`${fileHash(file)}  ${basename(file)}`);
}

async function cmdStamp(file: string, label?: string) {
  const key = process.env.PRIVATE_KEY?.trim() as Hex | undefined;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("Set PRIVATE_KEY in .env");
  const account = privateKeyToAccount(key);
  const hash = fileHash(file);
  const name = (label ?? basename(file)).slice(0, 64);
  const prev = await lookup(hash);
  if (prev.stamper !== ZERO_ADDR) {
    console.log(`already stamped at ${new Date(Number(prev.time) * 1000).toISOString()} by ${prev.stamper}`);
    return;
  }
  const qor = evmToQor(account.address);
  const w = await evmWindowStatus({ rest: REST, address: qor });
  if (!w.found || !w.live) {
    throw new Error("No live EVM window for this account: run `pnpm window open`, wait ~10 s, then stamp again");
  }
  const wallet = createWalletClient({ account, chain: diana, transport: http() });
  const tx = await wallet.writeContract({ address: contractAddress(), abi, functionName: "stamp", args: [hash, name] });
  const receipt = await publicClient().waitForTransactionReceipt({ hash: tx });
  console.log(`file:     ${basename(file)}`);
  console.log(`sha256:   ${hash}`);
  console.log(`stamp tx: ${tx} (block ${receipt.blockNumber}, ${receipt.status})`);
  console.log(`explorer: ${EXPLORER}/tx/${tx}`);
}

async function cmdCheck(file: string) {
  const hash = fileHash(file);
  const r = await lookup(hash);
  console.log(`file:     ${basename(file)}`);
  console.log(`sha256:   ${hash}`);
  if (r.stamper === ZERO_ADDR) {
    console.log("stamp:    none - this exact file was never stamped");
    process.exitCode = 2;
    return;
  }
  const qor = evmToQor(r.stamper);
  console.log(`stamped:  ${new Date(Number(r.time) * 1000).toISOString()} (EVM block ${r.blockNumber})`);
  console.log(`label:    ${r.label}`);
  console.log(`by:       ${r.stamper} (${qor})`);
  // The stamp itself is an EVM transaction; it was admitted because the stamper
  // had opened an EVM window with a hybrid (secp256k1 + ML-DSA-87) signature.
  const hybrid = (await hybridTxs(qor)).filter((t) => t.height <= r.blockNumber);
  if (!hybrid.length) {
    console.log("hybrid:   no hybrid-verified window found for this stamper before the stamp");
    return;
  }
  const h = hybrid[0];
  console.log(`hybrid:   ${h.status} - window opened in tx ${h.hash} (height ${h.height})`);
  console.log(`explorer: ${EXPLORER}/tx/${h.hash}`);
}

// Run as a command only (the test imports hybridTxs and fileHash).
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [cmd, file, label] = process.argv.slice(2);
  const commands: Record<string, () => Promise<void>> = {
    hash: () => cmdHash(file),
    stamp: () => cmdStamp(file, label),
    check: () => cmdCheck(file),
  };
  if (!commands[cmd ?? ""] || !file) {
    console.error("Use: pnpm qstamp hash|stamp|check <file> [label]");
    process.exit(1);
  }
  commands[cmd]().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
