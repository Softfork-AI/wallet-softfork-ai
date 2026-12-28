import { readFileSync } from "node:fs";

const SITE = new URL("../site/", import.meta.url);

/** A page's script and the modules it imports, as one classic script, so a test can run it in a context of
 * its own and replace any part of it. `given` names the modules whose exports that context brings itself. */
export function pageSource(entry: string, given: string[] = []) {
  const read = new Set<string>();
  const inline = (url: URL): string => {
    const name = url.href.slice(SITE.href.length);
    if (read.has(name) || given.includes(name)) return "";
    read.add(name);
    const text = readFileSync(url, "utf8");
    const imported = [...text.matchAll(/^import .+ from "(.+)";$/gm)].map(([, path]) => inline(new URL(path, url)));
    return imported.join("") + text.replace(/^import .+;\n/gm, "").replace(/^export (?=(async )?(function|class|const|let) )/gm, "");
  };
  return inline(new URL(entry, SITE));
}

/** One function of such a script, to put back after a test replaced it. */
export function functionSource(source: string, name: string) {
  const found = new RegExp(`^(async )?function ${name}\\(.*?^}$`, "ms").exec(source);
  if (!found) throw new Error(`No function ${name}`);
  return found[0];
}
