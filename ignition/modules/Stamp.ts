import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys Stamp. On QoreChain the deployer needs a registered ML-DSA-87 key
 * and a live EVM authorisation window first (pnpm window register, pnpm window open).
 */
export default buildModule("StampModule", (m) => {
  const stamp = m.contract("Stamp");
  return { stamp };
});
