# QStamp: post-quantum file timestamps on QoreChain

![QStamp](docs/qstamp.png)

Prove that a file existed at a point in time, without uploading it, and make the
proof survive a broken classical key.

```text
$ pnpm qstamp stamp offer-letter.pdf "signed offer v2"
file:     offer-letter.pdf
sha256:   0x...
stamp tx: 0x... (block ..., success)

$ pnpm qstamp check offer-letter.pdf
stamped:  2026-11-30T... (EVM block ...)
label:    signed offer v2
by:       0x6CD0... (qor1dngd...)
hybrid:   verified - window opened in tx ... (height ...)
```

## The problem

A timestamp on a normal EVM chain is only as strong as the secp256k1 key that
sent it. Once that key can be forged (a future quantum computer, or plain
theft), anyone can "stamp in your name", and an old stamp no longer says much
about who made it.

On QoreChain an account can only send EVM transactions inside an
**authorisation window** that was opened with a **hybrid signature**
(secp256k1 + ML-DSA-87, the NIST post-quantum signature). QStamp records the
stamp from inside such a window and, when you check a file, reads back the
hybrid-signed transaction that opened it. A stolen classical key alone cannot
open a window, so it cannot stamp in your name.

## What it does

| Command | What happens | Network |
| --- | --- | --- |
| `pnpm qstamp hash <file>` | SHA-256 of the file, computed locally | none |
| `pnpm qstamp stamp <file> [label]` | Sends `Stamp.stamp(hash, label)` from inside your open EVM window. A hash can be stamped once; the first stamp is the proof of the earliest time | QoreChain testnet (EVM) |
| `pnpm qstamp check <file>` | Reads the stamp (who, when, block, label), then finds the stamper's hybrid-verified window transaction at or before the stamp via the Cosmos REST API (`pqc_hybrid_verify` events) and prints its status | QoreChain testnet (EVM + REST) |

The file never leaves your computer: only its 32-byte hash goes on chain.

## How it uses QoreChain

- **Hybrid-signed EVM window.** `pnpm window register` registers the account's
  ML-DSA-87 key, `pnpm window open` opens a scoped window (blocks,
  transactions, total spend) with a hybrid signature. The deploy and every
  stamp run inside it.
- **Reading the proof back.** `check` queries
  `/cosmos/tx/v1beta1/txs?query=pqc_hybrid_verify.address='<qor1>'` and shows
  the window transaction that covered the stamp, with its verification status.
- **Contract.** [`contracts/Stamp.sol`](contracts/Stamp.sol): hash → stamper,
  time, block, label (64 bytes max). Second stamps of the same hash, empty
  hashes and long labels revert with custom errors.

## Testnet address

| What | Address |
| --- | --- |
| Stamper / deployer account | `qor1dngd0455f6nhumrw39p7y87q07du0jn8uz2xnn` (`0x6CD0D7D6944eA77e6C6e8943e21fc07f9bc7ca67`) |
| `Stamp` contract (chain 9800, qorechain-diana) | added after the testnet deploy |

## Run it

Requirements: Node.js 22 or later, pnpm, a testnet account with some QOR from
the faucet.

```sh
pnpm install
cp .env.example .env        # PRIVATE_KEY and QORE_PQC_RECOVERY_CODE
pnpm test                   # contract tests on Hardhat's simulated network
pnpm window recovery-code   # once: prints a QRC1 code for the ML-DSA-87 key; put it in .env
pnpm window register        # once per account
pnpm window open            # opens a scoped window; wait ~10 s before the next step
pnpm deploy:stamp           # deploys Stamp with Hardhat Ignition
pnpm qstamp stamp <file> "a label"
pnpm qstamp check <file>
```

`QSTAMP_ADDRESS` in `.env` overrides the contract address; otherwise it is read
from `ignition/deployments/chain-9800/deployed_addresses.json`.

Window notes (from the QoreChain Hardhat template): opening a window advances
the account's nonce, so open it first and deploy after; opening replaces any
earlier window; `blocks` is a block count, not a duration. Never commit `.env`.

## Project layout

```
contracts/Stamp.sol          hash -> stamper, time, block, label
test/Stamp.ts                contract tests (node:test + viem)
ignition/modules/Stamp.ts    deploy module
scripts/qstamp.ts            hash / stamp / check
scripts/window.ts            EVM window helper from the template (pnpm window)
hardhat.config.ts            compiler settings and the QoreChain networks
```

## Built with (credits)

- [`create-qorechain-dapp`](https://docs.qorechain.io/) Hardhat template
  (testnet): project layout, `hardhat.config.ts`, `scripts/window.ts` and the
  window notes above.
- [`@qorechain/sdk`](https://www.npmjs.com/package/@qorechain/sdk) and
  [`@qorechain/evm`](https://www.npmjs.com/package/@qorechain/evm): ML-DSA-87
  keys, window messages, `evmToQor`, `evmWindowStatus`.
- [Hardhat 3](https://hardhat.org), [viem](https://viem.sh), Hardhat Ignition.

QStamp's own code is `contracts/Stamp.sol`, `test/Stamp.ts`,
`ignition/modules/Stamp.ts` and `scripts/qstamp.ts`, written during Build
Before Q-Day (November 2026). How AI was used: [AI_USAGE.md](AI_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
