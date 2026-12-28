// Says whether wallet.softfork.ai serves the files in dist/, byte for byte. Run `pnpm build` first.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const dist = new URL("../dist/", import.meta.url);
const pages: Record<string, string> = { "index.html": "", "wallet-approval.html": "wallet-approval", "trading-key.html": "trading-key" };
const differ: string[] = [];
for (const file of readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())) {
  const name = relative(fileURLToPath(dist), join(file.parentPath, file.name));
  const response = await fetch(`https://wallet.softfork.ai/${pages[name] ?? name}`, { cache: "no-store" });
  if (!response.ok || !readFileSync(new URL(name, dist)).equals(Buffer.from(await response.arrayBuffer()))) differ.push(name);
}
console.log(differ.length ? `The live site serves another ${differ.join(", ")}.` : "The live site serves exactly these files.");
process.exitCode = differ.length ? 1 : 0;
