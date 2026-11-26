import { generatePrivateKey } from "viem/accounts";
import { readFileSync, writeFileSync } from "node:fs";
const env = readFileSync(".env", "utf8");
if (/^PRIVATE_KEY=0x(?!0{64})[0-9a-f]{64}$/m.test(env)) { console.log("key already set"); process.exit(0); }
writeFileSync(".env", env.replace(/^PRIVATE_KEY=.*$/m, `PRIVATE_KEY=${generatePrivateKey()}`));
console.log("New private key saved in .env");
