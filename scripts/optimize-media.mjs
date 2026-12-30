// Turns the raw masters in assets/ into small, metadata-free files in public/media/.
// Incremental: a job only re-runs when its source bytes or its recipe change (.media-cache.json).
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = path.join(ROOT, "assets");
const PUB = path.join(ROOT, "public");
const MEDIA = path.join(PUB, "media");
const CACHE_FILE = path.join(ROOT, ".media-cache.json");
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

const cache = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, "utf8")) : {};
const hashes = new Map();
const problems = [];
const expected = new Set(); // anything else in public/media is deleted at the end

// Held until the studio confirms: these carry another studio's mark ("RDC Photography").
const HELD_PHOTOS = ["weddings/balai-lipai", "weddings/national-museum", "weddings/artboard-1-png", "weddings/thumbnail", "weddings/1", "weddings/2-1", "debut/sophia-ss", "debut/rian-ss-1"];

// Only photos the site actually uses are published.
const sourceFiles = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sourceFiles(path.join(d, e.name)) : [path.join(d, e.name)]));
const used = new Set(
  sourceFiles(path.join(ROOT, "src"))
    .filter((f) => !f.endsWith("media-manifest.ts"))
    .flatMap((f) => readFileSync(f, "utf8").match(/(?:weddings|debut|agot|intimate|christening|maria|birthday)\/[a-z0-9-]+/g) ?? [])
    .map((id) => id.replace(/-(480|1600)$/, "")),
);
for (const id of HELD_PHOTOS) if (used.has(id)) throw new Error(`Held photo is still referenced in src/: ${id}`);

const sha = (file) =>
  hashes.get(file) ??
  hashes
    .set(file, new Promise((ok, no) => {
      const h = createHash("sha256");
      createReadStream(file).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", no);
    }))
    .get(file);

async function job(id, sources, recipe, outputs, run) {
  const key = createHash("sha256")
    .update(JSON.stringify([recipe, await Promise.all(sources.map(sha))]))
    .digest("hex");
  outputs.forEach((o) => expected.add(path.resolve(o)));
  if (cache[id] === key && outputs.every(existsSync)) return false;
  outputs.forEach((o) => mkdirSync(path.dirname(o), { recursive: true }));
  await run();
  cache[id] = key;
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 1));
  console.log("  built", id);
  return true;
}

function ffmpeg(args) {
  const r = spawnSync(FFMPEG, ["-v", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr || r.error}`);
}

const budget = (file, maxBytes) => {
  const size = statSync(file).size;
  if (size > maxBytes) problems.push(`${path.relative(ROOT, file)} is ${(size / 1e6).toFixed(2)} MB (limit ${(maxBytes / 1e6).toFixed(2)} MB)`);
};

/* ---------------------------------------------------------------- photos */
const slugify = (name) =>
  name
    .replace(/\.[a-z]+$/i, "")
    .replace(/^\((\d+)\)$/, "cut-$1")
    .replace(/\+/g, " and ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const photos = {};
const seen = new Set();
// [published folder name, where its originals are]
const SETS = [
  ["weddings", "photos/weddings"], ["debut", "photos/debut"],
  ["agot", "facebook_stories/04_mr_and_mrs_agot"], ["intimate", "facebook_stories/05_intimate_wedding"],
  ["christening", "facebook_stories/06_christening"], ["maria", "facebook_stories/02_portrait"], ["birthday", "facebook_stories/03_birthday"],
];
for (const [folder, from] of SETS) {
  const dir = path.join(ASSETS, from);
  for (const name of readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort()) {
    let slug = slugify(name);
    if (seen.has(`${folder}/${slug}`)) slug += `-${path.extname(name).slice(1).toLowerCase()}`;
    const id = `${folder}/${slug}`;
    seen.add(id);
    if (!used.has(id)) continue;
    const src = path.join(dir, name);
    const small = path.join(MEDIA, "photos", folder, `${slug}-480.webp`);
    const large = path.join(MEDIA, "photos", folder, `${slug}-1600.webp`);
    // Some exports have a white mat baked into the file; the gallery shows photos without one.
    const matted = ["weddings/cut-2", "weddings/untitled-1"].includes(id);
    await job(`photo:${id}`, [src], matted ? "webp-v4-trim" : "webp-v4", [small, large], async () => {
      // sharp drops EXIF/GPS/XMP unless asked to keep it; rotate() applies orientation first.
      const base = matted ? await sharp(src).rotate().trim({ background: "#ffffff", threshold: 25 }).toBuffer() : src;
      const save = (w, h, out) => sharp(base).rotate().resize(w, h, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85, effort: 5, smartSubsample: true }).toFile(out);
      await save(960, 1800, small);
      await save(1920, 2400, large);
    });
    const { width: smallWidth } = await sharp(small).metadata();
    const m = await sharp(large).metadata();
    budget(small, 350_000);
    budget(large, 900_000);
    photos[id] = {
      small: `/media/photos/${folder}/${slug}-480.webp`,
      large: `/media/photos/${folder}/${slug}-1600.webp`,
      smallWidth,
      width: m.width,
      height: m.height,
    };
  }
}

/* ---------------------------------------------------------------- video */
const V = (name) => path.join(ASSETS, "videos", `${name}.mp4`);
const SRC = {
  moses: V("wedding_cinematography_moses_and_laine"),
  sherry: V("drone_videography_sherry_rein"),
  angela: V("debut_angela_xviii"),
  commercial: V("commercial_and_brand_video"),
  honor: V("featured_honor_ph_sde"),
  baguio: V("featured_baguio_pre_wedding"),
  candice: V("featured_batangas_pre_debut_candice"),
  sde: V("same_day_edit_wedding"),
  mv: V("case_study_mv_hindi_pala_ako"),
  dylan: V("case_study_dylan_xxi"),
  travel: V("travel_and_lifestyle_film"),
  about: V("about_joswa_reel"),
  teaser: path.join(ASSETS, "facebook_stories", "01_stories", "03_video.mp4"),
  gerald: path.join(ASSETS, "facebook_stories", "01_stories", "04_video.mp4"),
  rings: path.join(ASSETS, "facebook_stories", "01_stories", "05_video.mp4"),
};
// Some masters carry black bars baked into the picture; cut them off before any resizing.
// The Honor PH master is also stored sideways inside a portrait frame.
const FIX = { teaser: "crop=1044:1748:18:86,", sde: "crop=1920:1014:0:32,", sherry: "crop=1920:864:0:108,", honor: "crop=972:1920:54:0,transpose=2," };
const fix = (key) => FIX[key] ?? "";
const cover = (w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
const NOMETA = ["-map_metadata", "-1", "-map_chapters", "-1"];
const x264 = (crf, max) => ["-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", String(crf), "-maxrate", `${max}k`, "-bufsize", `${max * 2}k`, "-movflags", "+faststart"];
const vp9 = (crf, max) => ["-c:v", "libvpx-vp9", "-deadline", "good", "-cpu-used", "2", "-row-mt", "1", "-pix_fmt", "yuv420p", "-crf", String(crf), "-b:v", `${max}k`];
const SHARP = ["-sws_flags", "lanczos+accurate_rnd"];

async function poster(id, video, at = 0) {
  const out = path.join(MEDIA, "posters", `${id}.webp`);
  const tmp = out + ".png";
  await job(`poster:${id}`, [video], ["poster-v4", at], [out], async () => {
    ffmpeg(["-ss", String(at), "-i", video, "-frames:v", "1", tmp]);
    await sharp(tmp).webp({ quality: 90, smartSubsample: true }).toFile(out);
    unlinkSync(tmp);
  });
  budget(out, 700_000);
}

// Hero loops: [source, start seconds, duration]
const HERO = {
  weddings: [["moses", 15.5, 4], ["moses", 46, 4], ["sherry", 121.5, 4]],
  brands: [["commercial", 5.5, 4], ["commercial", 23, 4], ["honor", 8, 4]],
};
for (const [id, cuts] of Object.entries(HERO)) {
  const mp4 = path.join(MEDIA, "hero", `${id}.mp4`);
  const webm = path.join(MEDIA, "hero", `${id}.webm`);
  const sources = cuts.map(([k]) => SRC[k]);
  await job(`hero:${id}`, sources, ["hero-v5", cuts, cuts.map(([k]) => fix(k))], [mp4, webm], async () => {
    const inputs = cuts.flatMap(([k, ss, t]) => ["-ss", String(ss), "-t", String(t), "-i", SRC[k]]);
    const chain =
      cuts.map(([k], i) => `[${i}:v]${fix(k)}${cover(1920, 1080)},fps=24,format=yuv420p[v${i}]`).join(";") +
      `;${cuts.map((_, i) => `[v${i}]`).join("")}concat=n=${cuts.length}:v=1:a=0[v]`;
    const common = [...inputs, "-filter_complex", chain, "-map", "[v]", "-an", ...NOMETA];
    ffmpeg([...SHARP, ...common, ...x264(21, 6000), mp4]);
    ffmpeg([...common, ...vp9(31, 4500), webm]);
  });
  budget(mp4, 10_000_000);
  budget(webm, 8_000_000);
  await poster(`hero-${id}`, mp4);
}

const stills = ["Cielo_01", "Cielo_02", "Cielo_03"].map((n) => path.join(ASSETS, "photos", "debut", `${n}.jpg`));
{
  const mp4 = path.join(MEDIA, "hero", "debuts.mp4");
  const webm = path.join(MEDIA, "hero", "debuts.webm");
  await job("hero:debuts", stills, "stills-v3", [mp4, webm], async () => {
    const chain =
      stills.map((_, i) => `[${i}:v]${cover(3840, 2160)},zoompan=z='1+0.0008*on':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=96:s=1920x1080:fps=24,scale=in_range=full:out_range=tv,format=yuv420p[v${i}]`).join(";") +
      `;${stills.map((_, i) => `[v${i}]`).join("")}concat=n=${stills.length}:v=1:a=0[v]`;
    const common = [...stills.flatMap((s) => ["-i", s]), "-filter_complex", chain, "-map", "[v]", "-an", "-color_range", "tv", ...NOMETA];
    ffmpeg([...common, ...x264(21, 6000), mp4]);
    ffmpeg([...common, ...vp9(31, 4500), webm]);
  });
  budget(mp4, 10_000_000);
  budget(webm, 8_000_000);
  await poster("hero-debuts", mp4);
}

// Phones held upright only ever see the middle of the frame, so they get just that
// part, cut from the masters: same detail on screen, far less to download.
for (const [id, cuts] of Object.entries(HERO)) {
  const mp4 = path.join(MEDIA, "hero", `${id}-phone.mp4`);
  const webm = path.join(MEDIA, "hero", `${id}-phone.webm`);
  await job(`hero:${id}-phone`, cuts.map(([k]) => SRC[k]), ["hero-phone-v2", cuts, cuts.map(([k]) => fix(k))], [mp4, webm], async () => {
    const inputs = cuts.flatMap(([k, ss, t]) => ["-ss", String(ss), "-t", String(t), "-i", SRC[k]]);
    const chain =
      cuts.map(([k], i) => `[${i}:v]${fix(k)}${cover(608, 1080)},fps=24,format=yuv420p[v${i}]`).join(";") +
      `;${cuts.map((_, i) => `[v${i}]`).join("")}concat=n=${cuts.length}:v=1:a=0[v]`;
    const common = [...inputs, "-filter_complex", chain, "-map", "[v]", "-an", ...NOMETA];
    ffmpeg([...SHARP, ...common, ...x264(22, 3000), mp4]);
    ffmpeg([...SHARP, ...common, ...vp9(32, 2200), webm]);
  });
  budget(mp4, 4_500_000);
  budget(webm, 3_500_000);
}
{
  const mp4 = path.join(MEDIA, "hero", "debuts-phone.mp4");
  const webm = path.join(MEDIA, "hero", "debuts-phone.webm");
  await job("hero:debuts-phone", stills, "stills-phone-v2", [mp4, webm], async () => {
    const chain =
      stills.map((_, i) => `[${i}:v]${cover(1216, 2160)},zoompan=z='1+0.0008*on':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=96:s=608x1080:fps=24,scale=in_range=full:out_range=tv,format=yuv420p[v${i}]`).join(";") +
      `;${stills.map((_, i) => `[v${i}]`).join("")}concat=n=${stills.length}:v=1:a=0[v]`;
    const common = [...stills.flatMap((s) => ["-i", s]), "-filter_complex", chain, "-map", "[v]", "-an", "-color_range", "tv", ...NOMETA];
    ffmpeg([...common, ...x264(22, 3000), mp4]);
    ffmpeg([...common, ...vp9(32, 2200), webm]);
  });
  budget(mp4, 4_500_000);
  budget(webm, 3_500_000);
}

// 4s silent hover previews for the reel ribbon.
const REELS = { baguio: 8, sde: 93, sherry: 80, honor: 8, teaser: 4, gerald: 3, rings: 9, moses: 46, mv: 19, commercial: 5, travel: 32 };
for (const [id, start] of Object.entries(REELS)) {
  const out = path.join(MEDIA, "previews", `${id}.mp4`);
  await job(`preview:${id}`, [SRC[id]], ["preview-v4", start, fix(id)], [out], async () => {
    ffmpeg([...SHARP, "-ss", String(start), "-t", "4", "-i", SRC[id], "-vf", `${fix(id)}${cover(720, 1280)}`, "-an", ...NOMETA, ...x264(18, 7000), out]);
  });
  budget(out, 4_000_000);
  await poster(`reel-${id}`, out);
}

// Short excerpts with sound for the cinema modal. Full masters stay off the repo.
// Each keeps its source's own resolution and shape, so nothing is shrunk or cut off.
const FILMS = {
  moses: [44, 1920, 980], mv: [16, 1920, 1080],
  sde: [86, 1920, 1014], sherry: [76, 1920, 864],
  baguio: [6, 1080, 1920], honor: [6, 1920, 972],
  commercial: [4, 1920, 1080], travel: [30, 1280, 720],
  teaser: [2, 1044, 1748], gerald: [0, 720, 1280], rings: [4, 1080, 1920],
};
const durations = {};
for (const [id, [start, w, h]] of Object.entries(FILMS)) {
  const out = path.join(MEDIA, "films", `${id}.mp4`);
  await job(`film:${id}`, [SRC[id]], ["excerpt-v5", start, w, h, fix(id)], [out], async () => {
    ffmpeg([...SHARP, "-ss", String(start), "-t", "15", "-i", SRC[id], "-vf", `${fix(id)}${cover(w, h)}`, ...NOMETA, ...x264(18, 11000), "-c:a", "aac", "-b:a", "192k", "-af", "afade=t=in:d=0.3,afade=t=out:st=14:d=1", out]);
  });
  budget(out, 24_000_000);
  await poster(`film-${id}`, out, 2);
  const probe = spawnSync(FFMPEG, ["-i", SRC[id]], { encoding: "utf8" }).stderr.match(/Duration: (\d+):(\d+):(\d+)/);
  const total = +probe[1] * 3600 + +probe[2] * 60 + +probe[3];
  durations[id] = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// About ambient clip: already tiny, scaled for the frame and stripped.
const about = path.join(MEDIA, "about", "about-joswa.mp4");
await job("about", [SRC.about], "about-v2", [about], async () => {
  ffmpeg(["-i", SRC.about, "-an", ...NOMETA, ...x264(21, 4000), about]);
});
budget(about, 4_000_000);
await poster("about-joswa", about, 1);
await poster("still-mv", SRC.mv, 19);

/* ---------------------------------------------------------------- brand + colour lab */
const brand = path.join(MEDIA, "brand");
const arc = path.join(ASSETS, "brand", "maroon_arc_pattern.jpg");
const mono = path.join(ASSETS, "brand", "mala_ml_monogram_gold.jpg");
await job("brand", [arc, mono], "brand-v3", ["arc.webp", "monogram.webp", "og.jpg", "apple-touch-icon.png"].map((f) => path.join(brand, f)), async () => {
  // Keep only the raised lines of the pattern, as a warm tint on transparency, and mirror
  // the piece both ways so it repeats without seams.
  const { data, info } = await sharp(arc).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const reds = [];
  for (let i = 0; i < data.length; i += 4) reds.push(data[i]);
  const base = reds.sort((a, b) => a - b)[reds.length >> 1];
  for (let i = 0; i < data.length; i += 4) data.set([214, 112, 72, Math.max(0, Math.min(255, (data[i] - base - 1) * 28))], i);
  const piece = await sharp(data, { raw: info }).png().toBuffer();
  const flipped = (op) => sharp(piece)[op]().toBuffer();
  await sharp({ create: { width: info.width * 2, height: info.height * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: piece, left: 0, top: 0 },
      { input: await flipped("flop"), left: info.width, top: 0 },
      { input: await flipped("flip"), left: 0, top: info.height },
      { input: await sharp(await flipped("flip")).flop().toBuffer(), left: info.width, top: info.height },
    ])
    .webp({ quality: 85, alphaQuality: 90 })
    .toFile(path.join(brand, "arc.webp"));
  await sharp(mono).webp({ quality: 86 }).toFile(path.join(brand, "monogram.webp"));
  await sharp(mono).resize(180, 180, { fit: "cover" }).png().toFile(path.join(brand, "apple-touch-icon.png"));
  const mark = await sharp(mono).resize(360).toBuffer();
  const text = Buffer.from(
    `<svg width="1200" height="630"><g font-family="Georgia,serif" text-anchor="middle"><text x="600" y="490" fill="#E7BD57" font-size="62" letter-spacing="24">MÁLA</text><text x="600" y="545" fill="#F6ECE2" font-size="24" letter-spacing="10">PHOTOGRAPHY STUDIO</text></g></svg>`,
  );
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#2F0804" } })
    .composite([{ input: mark, top: 100, left: 420 }, { input: text, top: 0, left: 0 }])
    .jpeg({ quality: 84 })
    .toFile(path.join(brand, "og.jpg"));
});

// "Before" side of the colour-grade slider is a SIMULATED flat profile made from the finished frame.
const gradeSrc = path.join(ASSETS, "photos", "weddings", "Mariot wedding_03.jpg");
const flat = path.join(MEDIA, "photos", "lab", "flat-simulated-1200.webp");
const graded = path.join(MEDIA, "photos", "lab", "graded-1200.webp");
await job("lab", [gradeSrc], "lab-v2", [flat, graded], async () => {
  await sharp(gradeSrc).rotate().resize(1600).webp({ quality: 85 }).toFile(graded);
  await sharp(gradeSrc).rotate().resize(1600).modulate({ saturation: 0.45 }).linear(0.68, 42).webp({ quality: 85 }).toFile(flat);
});

// Gold-foil logo: drop the maroon backdrop from the artwork, and sample its texture for lettering.
const goldMark = path.join(brand, "monogram-gold.webp");
const foil = path.join(brand, "foil.webp");
await job("brand-gold", [mono], "gold-v1", [goldMark, foil], async () => {
  const { data, info } = await sharp(mono).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) data[i + 3] = Math.max(0, Math.min(255, (data[i] - 70) * 4));
  await sharp(data, { raw: info }).trim().webp({ quality: 95, alphaQuality: 100 }).toFile(goldMark);
  const bar = { left: Math.round(info.width * 0.61), top: Math.round(info.height * 0.1), width: Math.round(info.width * 0.08), height: Math.round(info.height * 0.7) };
  const piece = await sharp(mono).extract(bar).toBuffer();
  await sharp({ create: { width: bar.width * 2, height: bar.height, channels: 3, background: "#d9a93f" } })
    .composite([{ input: piece, left: 0, top: 0 }, { input: await sharp(piece).flop().toBuffer(), left: bar.width, top: 0 }])
    .webp({ quality: 92 })
    .toFile(foil);
});

/* ---------------------------------------------------------------- manifest + totals */
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name)));
for (const f of walk(MEDIA)) if (!expected.has(path.resolve(f))) { unlinkSync(f); console.log("  removed", path.relative(ROOT, f)); }
mkdirSync(path.join(ROOT, "src", "data"), { recursive: true });
writeFileSync(
  path.join(ROOT, "src", "data", "media-manifest.ts"),
  `// Generated by scripts/optimize-media.mjs — do not edit by hand.
export const photos = ${JSON.stringify(photos, null, 2)} as const;

export const filmSizes = ${JSON.stringify(Object.fromEntries(Object.entries(FILMS).map(([id, [, w, h]]) => [id, [w, h]])))} as const;

export const filmDurations = ${JSON.stringify(durations, null, 2)} as const;

// changes whenever any published media file changes; appended to media URLs
export const mediaVersion = "${createHash("sha256").update(walk(MEDIA).sort().map((f) => path.relative(MEDIA, f) + createHash("sha256").update(readFileSync(f)).digest("hex")).join()).digest("hex").slice(0, 8)}";

export type PhotoId = keyof typeof photos;
`,
);

const byDir = {};
for (const f of walk(MEDIA)) {
  const k = path.relative(MEDIA, f).split(path.sep)[0];
  byDir[k] = (byDir[k] || 0) + statSync(f).size;
}
const total = Object.values(byDir).reduce((a, b) => a + b, 0);
console.log(`\n${Object.keys(photos).length} photos`);
for (const [k, v] of Object.entries(byDir)) console.log(`  ${k.padEnd(9)} ${(v / 1e6).toFixed(2)} MB`);
console.log(`  total     ${(total / 1e6).toFixed(2)} MB`);
if (total > 280_000_000) problems.push(`public/media totals ${(total / 1e6).toFixed(2)} MB (limit 280 MB)`);
if (problems.length) {
  console.error("\nBudget failures:\n - " + problems.join("\n - "));
  process.exit(1);
}
console.log("All budgets met.");
