// Fills dist/ with what wallet.softfork.ai serves: the files in site/, with the app's
// address in the pages.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const site = new URL("../site/", import.meta.url), dist = new URL("../dist/", import.meta.url);

rmSync(dist, { recursive: true, force: true });
cpSync(site, dist, { recursive: true });
for (const name of readdirSync(dist).filter((name) => name.endsWith(".html"))) {
  const page = new URL(name, dist);
  writeFileSync(page, readFileSync(page, "utf8").replaceAll("__SOFTFORK_APP_ORIGIN__", "https://app.softfork.ai"));
}
