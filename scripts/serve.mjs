// Local preview that serves dist/ with the production headers from _headers, so CSP can be checked.
import { createServer } from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve("dist");
const port = Number(process.env.PORT || 4321);
const rules = [];
for (const line of readFileSync(path.join(root, "_headers"), "utf8").split(/\r?\n/)) {
  if (!line.trim()) continue;
  if (!/^\s/.test(line)) rules.push({ prefix: line.trim().replace("*", ""), headers: [] });
  else rules.at(-1).headers.push(line.trim().split(/:\s(.+)/).slice(0, 2));
}
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".woff": "font/woff" };

createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(root, url.endsWith("/") ? url + "index.html" : url);
  let stat;
  try {
    if (!file.startsWith(root)) throw 0;
    stat = statSync(file);
    if (!stat.isFile()) throw 0;
  } catch {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(readFileSync(path.join(root, "404.html")));
    return;
  }
  for (const rule of rules) if (url.startsWith(rule.prefix)) for (const [k, v] of rule.headers) {
    // HSTS and upgrade-insecure-requests only make sense over https.
    if (k === "Strict-Transport-Security") continue;
    res.setHeader(k, v.replace(" upgrade-insecure-requests;", ""));
  }
  res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
  res.setHeader("Accept-Ranges", "bytes");
  const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
  if (range) {
    const start = +range[1], end = range[2] ? Math.min(+range[2], stat.size - 1) : stat.size - 1;
    res.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Length": stat.size });
    createReadStream(file).pipe(res);
  }
}).listen(port, () => console.log(`http://localhost:${port}`));
