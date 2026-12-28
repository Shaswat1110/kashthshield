// Signs the sample passports. Run: node scripts/sign_passports.mjs
// The private key stays in the home folder, outside the project, and is never printed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import nacl from "tweetnacl";

const KEY_FILE = join(homedir(), ".kashthshield", "signing-key.json");
const INPUT = join(import.meta.dirname, "passports");
const OUTPUT = join(import.meta.dirname, "../public/passports");
const PUBLIC_KEY_FILE = join(import.meta.dirname, "../src/passport/publicKey.ts");

const base64 = (bytes) => Buffer.from(bytes).toString("base64");

/** Returns the reason we must not sign this payload, or null when it is fine. */
export function reasonToRefuse(payload) {
  if (!Array.isArray(payload.farms) || payload.farms.length === 0) return "it has no farms";
  if (!Number.isFinite(payload.netKg) || payload.netKg <= 0) return "net weight must be more than 0 kg";
  for (const farm of payload.farms) {
    const reviewed = farm.clearance === "reviewed" && typeof farm.reviewReason === "string" && farm.reviewReason.trim();
    if (farm.satelliteResult === "review" && !reviewed) return `"${farm.name}" needs a review with a reason`;
    // Anything else, such as "high" or "nodata", is never signed.
    if (!["clear", "review"].includes(farm.satelliteResult)) return `"${farm.name}" has the result "${farm.satelliteResult}"`;
    if (!["clear", "reviewed"].includes(farm.clearance)) return `"${farm.name}" is not cleared`;
  }
  return null;
}

function loadOrCreateKey() {
  if (!existsSync(KEY_FILE)) {
    mkdirSync(dirname(KEY_FILE), { recursive: true, mode: 0o700 });
    const secretKey = base64(nacl.sign.keyPair().secretKey);
    writeFileSync(KEY_FILE, JSON.stringify({ secretKey }), { mode: 0o600, flag: "wx" });
  }
  const { secretKey } = JSON.parse(readFileSync(KEY_FILE, "utf8"));
  return nacl.sign.keyPair.fromSecretKey(Buffer.from(secretKey, "base64"));
}

function main() {
  // Check every payload before writing anything.
  const payloads = readdirSync(INPUT).filter((name) => name.endsWith(".json")).sort().map((name) => {
    const payload = JSON.parse(readFileSync(join(INPUT, name), "utf8"));
    const problem = !/^[a-z0-9-]{1,40}$/.test(payload.id) || name !== `${payload.id}.json`
      ? "its id must match the file name (small letters, digits and hyphens)"
      : reasonToRefuse(payload);
    if (problem) throw new Error(`Refused to sign ${name}: ${problem}.`);
    return payload;
  });

  const { publicKey, secretKey } = loadOrCreateKey();
  const keyId = createHash("sha256").update(publicKey).digest("hex").slice(0, 8);

  mkdirSync(OUTPUT, { recursive: true });
  for (const data of payloads) {
    const payload = JSON.stringify(data);
    const signature = base64(nacl.sign.detached(Buffer.from(payload, "utf8"), secretKey));
    writeFileSync(join(OUTPUT, `${data.id}.json`), JSON.stringify({ payload, signature, keyId }, null, 2) + "\n");
    console.log(`Signed ${data.id}`);
  }
  writeFileSync(PUBLIC_KEY_FILE, `// Written by scripts/sign_passports.mjs. This is the public half of the key, so it is safe to share.
export const PUBLIC_KEY = "${base64(publicKey)}";
export const KEY_ID = "${keyId}";
`);
}

if (import.meta.main) main();
