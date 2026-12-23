#!/usr/bin/env node
/**
 * Generates the app's PREVIEW images with fal.ai FLUX:
 *   12 creator covers (2:3, six women and six men) and 3 home banners (25:16).
 *   The 12 avatars are cropped from the covers, so each creator has one consistent face.
 *
 * Every person is an original, AI-generated, fictional adult (no real people, no celebrity
 * likeness). Styling is fashionable and glamorous but fully clothed, non-explicit and
 * app-store appropriate. The fal.ai safety checker is always on; flagged results are retried
 * with a new seed and never saved.
 *
 * Existing files are only replaced after the new image has downloaded AND passed validation
 * (real PNG/JPEG data, expected format, exact expected dimensions, sane file size).
 *
 * Usage (from apps/mobile):
 *   pnpm assets:generate --check          # verify configuration only, generates nothing
 *   pnpm assets:generate                  # generate everything (FAL_KEY from the root .env or the shell)
 *   pnpm assets:generate mina banner-chats  # regenerate specific ids only
 *
 * Output paths are the ones the app already loads (src/lib/preview-creators.ts, src/app/home.tsx),
 * so no application code changes are needed afterwards.
 */
import { access, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(join(ROOT, "../../.env")); // shell variables win
} catch {
  // no root .env: use the shell environment
}
const MODEL = process.env.FAL_MODEL ?? "fal-ai/flux/dev";
const MAX_SAFETY_RETRIES = 3;
const MIN_BYTES = 10_000; // anything smaller is not a real photo
const MAX_BYTES = 6_000_000; // keep the app bundle reasonable

// ---------------------------------------------------------------------------
// Art direction
// ---------------------------------------------------------------------------

// Shared direction so the whole set reads as one premium, consistent shoot.
const PERSON = {
  woman:
    "original fictional adult Korean woman in her mid-20s, beautiful, elegant and charming, professional natural makeup, beautifully styled hair",
  man:
    "original fictional adult Korean man in his mid-20s, handsome, confident and charming, clear skin, sharp well-groomed look, stylish modern Korean haircut",
};
const STYLE =
  "not a real person, no resemblance to any celebrity, premium K-influencer and fashion-model aesthetic with a K-pop-inspired polish, " +
  "fashionable fully-clothed outfit, tasteful and non-revealing, editorial lifestyle photography, soft natural light, " +
  "realistic skin texture, 85mm lens, shallow depth of field, high-end magazine quality, one person only, no text, no logo, no watermark";

// One distinct character per preview creator, matching their tagline. Order matches
// `home.creators` in the i18n dictionaries and PREVIEW_ART in src/lib/preview-creators.ts.
const CHARACTERS = [
  ["mina", "woman", "long dark wavy hair, cream knit cardigan over a white silk top, delicate gold necklace", "cozy Seoul cafe table with latte art coffee, warm morning light"],
  ["jun", "man", "softly tousled dark hair, black leather jacket over a plain white tee, thin silver chain", "backstage of an intimate concert venue with warm stage lights, holding an acoustic guitar"],
  ["ara", "woman", "half-up hairstyle with a ribbon, round glasses, oversized pastel shirt", "aesthetic study cafe with a laptop and notebook, soft afternoon window light"],
  ["sora", "woman", "long straight hair moving in the breeze, belted beige trench coat", "Han River park at golden-hour sunset, Seoul skyline softly blurred behind"],
  ["hana", "woman", "low bun with face-framing strands, linen apron over a striped shirt", "bright minimalist home cafe pouring hand-drip coffee"],
  ["min", "man", "neat side-parted dark hair, thin metal-frame glasses, soft beige knit sweater", "traditional hanok room with paper windows, tea set and stacked books"],
  ["yuna", "woman", "glossy high ponytail, tailored pastel lilac blazer", "tidy modern desk with a planner and pastel stationery, clean studio light"],
  ["tae", "man", "fluffy light-brown hair, rolled-sleeve white shirt with a striped apron, bright dimpled smile", "sunny kitchen counter with freshly baked pastries and flowers"],
  ["eun", "man", "short textured hair, athletic build, long-sleeve sage green training top", "bright wellness kitchen with fresh vegetables, plants and soft daylight"],
  ["rio", "man", "wavy dark hair, oversized denim jacket over a hoodie, playful grin", "amusement park at dusk with glowing carousel lights"],
  ["jin", "man", "sleek swept-back dark hair, minimal black turtleneck and long coat, vintage film camera on a strap", "modern Seoul architecture rooftop with clean lines and blue sky"],
  ["bomi", "woman", "soft waves with a pearl hair clip, floral midi dress with a knit cardigan", "spring picnic blanket in a park with fresh fruit and cherry blossoms"],
];

const BANNERS = [
  ["banner-morning", "morning.jpg", "woman", "smiling while holding a coffee cup by a sunlit window in the early morning, cream knit loungewear"],
  ["banner-chats", "chats.jpg", "man", "relaxed on a sofa at night smiling at his phone, warm lamp light, Seoul city lights through the window, cozy oversized knit"],
  ["banner-discover", "discover.jpg", "woman", "walking down a trendy Seongsu-dong street, chic autumn outfit with a long camel coat, candid street-style photo"],
];

// Sizes keep the aspect ratios the app layouts use (multiples of 16 for FLUX):
//   covers 2:3 (StoryCard / CreatorTile), avatars 1:1 (round profile, cropped), banners 25:16 (BannerSlider).
// Each avatar is cropped from its cover, so both always show the same face.
const JOBS = [
  ...CHARACTERS.map(([name, who, look, scene], i) => ({
    id: name,
    kind: "cover",
    file: `assets/images/creators/${name}-cover.jpg`,
    avatar: `assets/images/creators/${name}-avatar.png`,
    width: 768,
    height: 1152,
    format: "jpeg",
    seed: 1000 + i,
    prompt:
      `Vertical waist-up portrait of an ${PERSON[who]}, ${look}. Face centered in the upper third of the frame, ` +
      `looking at the camera with a warm expression. Setting: ${scene}. ${STYLE}.`,
  })),
  ...BANNERS.map(([id, fileName, who, scene], i) => ({
    id,
    kind: "banner",
    file: `assets/images/banners/${fileName}`,
    width: 1200,
    height: 768,
    format: "jpeg",
    seed: 2000 + i,
    prompt:
      `Wide banner photo of an ${PERSON[who]}, ${scene}. The person is on the right third of the frame, ` +
      `with calm empty space on the left. ${STYLE}.`,
  })),
];

/** Square head-and-shoulders crop from the top of the cover (uses macOS `sips`). */
async function cropAvatar(job) {
  const out = join(ROOT, job.avatar);
  const tmp = `${out}.tmp.png`;
  const size = Math.round(job.width * 0.66);
  await run("sips", [
    "-s", "format", "png",
    "-c", String(size), String(size),
    "--cropOffset", String(Math.round(job.height * 0.06)), String(Math.round((job.width - size) / 2)),
    join(ROOT, job.file), "--out", tmp,
  ]);
  await run("sips", ["-Z", "256", tmp]);
  const info = imageInfo(await readFile(tmp));
  if (info?.width !== 256 || info?.height !== 256) {
    await unlink(tmp).catch(() => {});
    throw new Error("avatar crop failed");
  }
  await rename(tmp, out);
}

// ---------------------------------------------------------------------------
// Validation: read real dimensions from PNG / JPEG headers (no dependencies)
// ---------------------------------------------------------------------------

function imageInfo(buf) {
  // PNG: 8-byte signature, then IHDR with width/height
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { format: "png", width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // JPEG: walk segments to the first SOFn marker
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) return { format: "jpeg", height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}

function validate(job, buf) {
  if (buf.length < MIN_BYTES) return `file too small (${buf.length} bytes)`;
  if (buf.length > MAX_BYTES) return `file too large (${buf.length} bytes)`;
  const info = imageInfo(buf);
  if (!info) return "not a valid PNG or JPEG";
  if (info.format !== job.format) return `expected ${job.format}, got ${info.format}`;
  if (info.width !== job.width || info.height !== job.height) {
    return `expected ${job.width}x${job.height}, got ${info.width}x${info.height}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

async function generate(job, key, attempt = 0) {
  const res = await fetch(`https://fal.run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: job.prompt,
      image_size: { width: job.width, height: job.height },
      num_images: 1,
      seed: job.seed + attempt * 97,
      enable_safety_checker: true, // always on
      output_format: job.format,
    }),
  });
  if (!res.ok) throw new Error(`fal.ai returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();

  if (data.has_nsfw_concepts?.[0]) {
    if (attempt >= MAX_SAFETY_RETRIES) throw new Error("flagged by the safety checker on every attempt; skipped");
    console.warn(`\n   flagged by the safety checker, retrying with a new seed (${attempt + 1}/${MAX_SAFETY_RETRIES})`);
    return generate(job, key, attempt + 1);
  }

  const url = data.images?.[0]?.url;
  if (!url) throw new Error("no image in the fal.ai response");
  const img = await fetch(url);
  if (!img.ok) throw new Error(`image download failed (${img.status})`);
  const buf = Buffer.from(await img.arrayBuffer());

  const problem = validate(job, buf);
  if (problem) throw new Error(`validation failed: ${problem}`);

  // Write to a temp file first; only swap it in once the full, validated image is on disk.
  const out = join(ROOT, job.file);
  const tmp = `${out}.tmp`;
  await mkdir(dirname(out), { recursive: true });
  await writeFile(tmp, buf);
  const reread = await readFile(tmp);
  const recheck = validate(job, reread);
  if (recheck) {
    await unlink(tmp).catch(() => {});
    throw new Error(`validation failed after write: ${recheck}`);
  }
  await rename(tmp, out);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const ids = new Set(args.filter((a) => !a.startsWith("--")));
const knownIds = new Set(JOBS.map((j) => j.id));
const unknown = [...ids].filter((id) => !knownIds.has(id));
if (unknown.length) {
  console.error(`Unknown id(s): ${unknown.join(", ")}\nValid ids: ${[...knownIds].join(", ")}`);
  process.exit(1);
}
const jobs = ids.size ? JOBS.filter((j) => ids.has(j.id)) : JOBS;
const key = process.env.FAL_KEY;

if (checkOnly) {
  console.log(`Configuration check (no images generated)\n  model: ${MODEL}\n  FAL_KEY: ${key ? "set" : "NOT set"}\n`);
  const counts = { cover: 0, banner: 0 };
  let missing = 0;
  for (const job of jobs) {
    counts[job.kind]++;
    let state = "exists";
    try {
      await access(join(ROOT, job.file));
    } catch {
      state = "MISSING (will be created)";
      missing++;
    }
    console.log(`  ${job.kind.padEnd(6)} ${job.width}x${job.height} ${job.format.padEnd(4)} ${job.file}  [${state}]`);
  }
  console.log(
    `\n  ${jobs.length} images planned: ${counts.cover} covers (plus ${counts.cover} cropped avatars), ${counts.banner} banners` +
      `${missing ? `, ${missing} target file(s) missing` : ", all target paths exist"}.`,
  );
  console.log(key ? "\nReady. Run: pnpm assets:generate" : "\nAdd FAL_KEY to generate (see below).");
  if (!key) printSetup();
  process.exit(0);
}

if (!key) {
  console.error("FAL_KEY is not set, so no images were generated and no files were changed.");
  printSetup();
  process.exit(1);
}

console.log(`Generating ${jobs.length} image(s) with ${MODEL} (safety checker on)\n`);
let failed = 0;
for (const job of jobs) {
  process.stdout.write(`→ ${job.file} … `);
  try {
    await generate(job, key);
    if (job.avatar) await cropAvatar(job);
    console.log("done");
  } catch (e) {
    failed++;
    console.log(`FAILED (existing file kept)\n   ${e.message}`);
  }
}
console.log(`\n${jobs.length - failed}/${jobs.length} images generated. Review them before committing.`);
process.exit(failed ? 1 : 0);

function printSetup() {
  console.log(`
Setup:
  1. Create an API key at https://fal.ai/dashboard/keys
  2. In the root .env:   FAL_KEY=your-key
  3. From apps/mobile:   pnpm assets:generate --check   (verify)
                         pnpm assets:generate           (generate all images)
`);
}
