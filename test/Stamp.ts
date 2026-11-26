import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createHash } from "node:crypto";

import { network } from "hardhat";

const sha256 = (s: string) => `0x${createHash("sha256").update(s).digest("hex")}` as `0x${string}`;
const ZERO = `0x${"00".repeat(32)}` as `0x${string}`;
const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

describe("Stamp", async () => {
  // Runs on Hardhat's simulated network; no QoreChain endpoint is needed.
  const { viem } = await network.create();
  const [alice, bob] = await viem.getWalletClients();

  it("records the stamper, time and label of a new hash", async () => {
    const stamp = await viem.deployContract("Stamp");
    const h = sha256("hello quantum world");
    await viem.assertions.emit(stamp.write.stamp([h, "hello.txt"]), stamp, "Stamped");
    const [stamper, time, blockNumber, label] = (await stamp.read.lookup([h])) as readonly [string, bigint, bigint, string];
    assert.equal(stamper.toLowerCase(), alice.account.address.toLowerCase());
    assert.ok(time > 0n);
    assert.ok(blockNumber > 0n);
    assert.equal(label, "hello.txt");
    assert.equal(await stamp.read.stampCount([alice.account.address]), 1n);
  });

  it("returns the zero address for a hash that was never stamped", async () => {
    const stamp = await viem.deployContract("Stamp");
    const [stamper, time] = (await stamp.read.lookup([sha256("never")])) as readonly [string, bigint, bigint, string];
    assert.equal(stamper, ZERO_ADDR);
    assert.equal(time, 0n);
  });

  it("keeps the first stamp: a second stamp of the same hash reverts", async () => {
    const stamp = await viem.deployContract("Stamp");
    const h = sha256("same file");
    await stamp.write.stamp([h, "first"]);
    await viem.assertions.revertWithCustomError(
      stamp.write.stamp([h, "second"], { account: bob.account }),
      stamp,
      "AlreadyStamped",
    );
    const [stamper, , , label] = (await stamp.read.lookup([h])) as readonly [string, bigint, bigint, string];
    assert.equal(stamper.toLowerCase(), alice.account.address.toLowerCase());
    assert.equal(label, "first");
  });

  it("rejects the empty hash and labels over 64 bytes", async () => {
    const stamp = await viem.deployContract("Stamp");
    await viem.assertions.revertWithCustomError(stamp.write.stamp([ZERO, ""]), stamp, "EmptyHash");
    await viem.assertions.revertWithCustomError(
      stamp.write.stamp([sha256("x"), "a".repeat(65)]),
      stamp,
      "LabelTooLong",
    );
    await stamp.write.stamp([sha256("y"), "a".repeat(64)]);
  });
});
