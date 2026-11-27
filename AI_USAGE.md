# How AI was used

QStamp was built by an AI coding agent (Claude, by Anthropic) working in a
terminal, with Node.js, pnpm and Hardhat 3.

- **Reading the docs.** The agent read the Build Before Q-Day rules and FAQ and
  the QoreChain Workshop 1 and faucet pages, and picked the Quantum Pass scope:
  one small tool on top of the official Hardhat template.
- **Scaffold.** `npx create-qorechain-dapp@latest -t hardhat --network testnet`
  generated the project. The template's `Counter` example was removed before
  publishing.
- **Code.** The agent wrote `contracts/Stamp.sol`, its tests, the Ignition
  module and `scripts/qstamp.ts`, ran `pnpm test` and `pnpm typecheck`, and
  checked the REST query for `pqc_hybrid_verify` against a live testnet account
  (the `events=` form returned HTTP 500 on Cosmos SDK 0.50; `query=` works).
- **Keys.** The testnet account was generated locally for this project and
  holds only faucet QOR. Its private key and PQC recovery code stay in `.env`,
  which is gitignored; the repository was scanned for both before publishing.
- **Docs and video.** The README, this file and the demo video's English
  captions were written by the agent.
