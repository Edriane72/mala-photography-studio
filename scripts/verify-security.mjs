import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { build } from "esbuild";

const fail = [];
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const check = (ok, message) => ok || fail.push(message);

const headers = readFileSync("public/_headers", "utf8");
for (const h of ["Strict-Transport-Security", "X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy", "Permissions-Policy", "Content-Security-Policy", "frame-ancestors 'none'", "immutable"])
  check(headers.includes(h), `_headers is missing ${h}`);

const images = walk("public/media").filter((f) => /\.(webp|jpg|png)$/.test(f));
for (const f of images) {
  const m = await sharp(f).metadata();
  check(!m.exif && !m.xmp && !m.iptc, `Metadata left in ${f}`);
}
for (const f of walk("public/media").filter((f) => /\.(mp4|webm)$/.test(f))) {
  const info = spawnSync(process.env.FFMPEG_PATH || "ffmpeg", ["-i", f], { encoding: "utf8" }).stderr || "";
  check(!/location|com\.apple|gps/i.test(info), `Location metadata in ${f}`);
}

check(existsSync("dist"), "Run npm run build first");
for (const f of walk("dist").filter((f) => /\.(js|html|json|css)$/.test(f))) {
  const s = readFileSync(f, "utf8");
  check(!/WEB3FORMS_ACCESS_KEY|RESEND_API_KEY|TURNSTILE_SECRET|re_[A-Za-z0-9]{20,}|sk_live_/.test(s), `Possible secret in ${f}`);
  check(!/<script[^>]+src=["']https?:\/\/(?!challenges\.cloudflare)/.test(s), `External script in ${f}`);
  check(!/fonts\.(googleapis|gstatic)\.com/.test(s), `Google Fonts call in ${f}`);
}

// Bundle the real TypeScript modules and attack them.
const load = async (entry) => {
  const out = await build({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node" });
  return import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
};
const { readParams } = await load("src/lib/params.ts");
for (const payload of ["<script>alert(1)</script>", "javascript:alert(1)", '"><img src=x onerror=alert(1)>', "../../etc/passwd", "__proto__", "constructor"]) {
  const q = encodeURIComponent(payload);
  const r = readParams(`?occasion=${q}&category=${q}&story=${q}`);
  check(r.occasion === null && r.category === null && r.story === null, `URL parameter accepted: ${payload}`);
}
check(readParams("?story=mariot-wedding").story === "mariot-wedding", "Valid story slug rejected");
check(!walk("src").some((f) => /\.innerHTML\s*=|insertAdjacentHTML/.test(readFileSync(f, "utf8"))), "innerHTML used in source");

const { handle } = await load("functions/api/inquire.ts");
const good = { occasion: "wedding", package: "Full package", date: "2027-06-01", venue: "Bulacan", name: "Test Person", contact: "test@mala.test", note: "<script>x</script>hi", elapsed: 9000 };
const post = (body, ip, env = {}) => handle(new Request("https://site.test/api/inquire", { method: "POST", body: JSON.stringify(body) }), env, ip);
check((await post({ ...good, company: "bot" }, "a")).status === 400, "Honeypot not enforced");
check((await post({ ...good, elapsed: 100 }, "b")).status === 400, "Fill-time not enforced");
check((await post({ ...good, occasion: "<x>" }, "c")).status === 400, "Occasion not allowlisted");
check((await post(good, "d")).status === 503, "Unconfigured delivery must not report success");
let status;
for (let i = 0; i < 4; i++) status = (await post(good, "e")).status;
check(status === 429, "Rate limit not enforced");

const realFetch = globalThis.fetch;
let sent = "";
globalThis.fetch = async (_url, init) => ((sent = init.body), new Response("{}"));
const delivered = await post(good, "f", { WEB3FORMS_ACCESS_KEY: "secret-key" });
globalThis.fetch = realFetch;
check(delivered.status === 200 && !sent.includes("<script>"), "Payload not sanitised");
check(!(await delivered.text()).includes("secret-key"), "Secret echoed to client");

if (fail.length) { console.error(fail.join("\n")); process.exit(1); }
console.log(`Security OK: headers, ${images.length} images free of metadata, no secrets in dist/, URL and API attacks rejected.`);
