import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const fail = [];
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);

// A build runs the Zod content collections.
const build = spawnSync("npx astro build", { shell: true, encoding: "utf8" });
if (build.status !== 0) fail.push("Build / Zod validation failed:\n" + build.stdout + build.stderr);

const banned = /example\.com|sister business|san josel|màla|bentro|amarant|hello@example|lorem ipsum|href="#"|https:\/\/www\.youtube\.com\/"/i;
// The schema file names the banned words in order to ban them.
const sources = [...walk("src"), ...walk("functions"), ...walk("public"), ...walk("dist")].filter(
  (f) => /\.(astro|tsx?|json|html|css|svg)$/.test(f) && !f.endsWith("schemas.ts"),
);
for (const file of sources) {
  const hit = readFileSync(file, "utf8").match(banned);
  if (hit) fail.push(`${file}: banned text "${hit[0]}"`);
}

const refs = new Set();
for (const file of walk("dist").filter((f) => /\.(html|json|css)$/.test(f))) {
  for (const [ref] of readFileSync(file, "utf8").matchAll(/\/media\/[A-Za-z0-9_\-/.]+\.(webp|mp4|webm|jpg|png)/g)) refs.add(ref);
  for (const [, stem] of readFileSync(file, "utf8").matchAll(/data-src="(\/media\/hero\/[a-z]+)"/g)) ["mp4", "webm"].forEach((e) => refs.add(`${stem}.${e}`));
}
for (const ref of refs) if (!existsSync(path.join("dist", ref))) fail.push(`Missing media: ${ref}`);

const total = walk("public/media").reduce((n, f) => n + statSync(f).size, 0);
if (total > 280e6) fail.push(`public/media is ${(total / 1e6).toFixed(1)} MB`);
for (const f of walk("dist")) if (statSync(f).size > 25 * 1024 * 1024) fail.push(`${f} exceeds 25 MiB`);

const html = existsSync("dist/index.html") ? readFileSync("dist/index.html", "utf8") : "";
for (const tag of ["header", "main", "footer", "h1"]) {
  const n = (html.match(new RegExp(`<${tag}[ >]`, "g")) || []).length;
  if (n !== 1) fail.push(`Expected one <${tag}>, found ${n}`);
}

if (fail.length) { console.error(fail.join("\n")); process.exit(1); }
console.log(`Content OK: ${sources.length} files scanned, ${refs.size} media references exist, public/media ${(total / 1e6).toFixed(1)} MB.`);
