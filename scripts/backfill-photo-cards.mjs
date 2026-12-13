#!/usr/bin/env node
/**
 * Give existing product photos the small "card" copy that new uploads get.
 *
 * Since the upload change in lib/upload.ts, every new photo is stored twice:
 *
 *   <name>-card.webp        long edge 720px (540×720 for a 3:4 photo)
 *   <name>-r540x900.webp    the original, named so the site knows the card exists
 *
 * Product cards, the admin list, the cart and checkout then load the card copy
 * (about 40% of the bytes) and only the product gallery loads the original.
 * Photos uploaded before that change have neither, so they are always sent
 * full size. This script gives them the same pair:
 *
 *   1. download the original and make the card copy with sharp, using the
 *      same size and quality as the browser uploader;
 *   2. upload `<name>-card.webp`;
 *   3. copy the original to `<name>-r<card>x<original>.webp`;
 *   4. point the `product_images` row at the new name (the `?v=` query is kept).
 *
 * The row is only changed after both objects exist, and only if it still holds
 * the URL that was read, so a photo replaced in the admin meanwhile is left
 * alone. The old object is not deleted, so undoing a row is just writing its
 * old URL back; every change is written to a log file for that.
 *
 * Usage:
 *   node scripts/backfill-photo-cards.mjs            # preview, writes nothing
 *   node scripts/backfill-photo-cards.mjs --apply    # do it
 *   node scripts/backfill-photo-cards.mjs --limit 5 --apply
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the
 * environment or `.env.local`. A preview without the service-role key uses the
 * anon key, which only sees photos of published products.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import sharp from "sharp";

const BUCKET = "product-images";
/* Must match `encodeWebp` in lib/upload.ts. */
const CARD_LONG_EDGE = 720;
const CARD_QUALITY = 84;
const CARD_MIN_ORIGINAL_WIDTH = 640;
const MAX_BYTES = 4 * 1024 * 1024;
const CONCURRENCY = 4;
const RESPONSIVE = /-r[1-9]\d*x[1-9]\d*\.webp$/;

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const limitAt = args.indexOf("--limit");
const limit = limitAt >= 0 ? Number(args[limitAt + 1]) : Infinity;
if (!(limit > 0)) fail("--limit needs a positive number.");

const env = { ...readEnvFile(".env.local"), ...process.env };
const base = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
const serviceKey = usableKey(env.SUPABASE_SERVICE_ROLE_KEY);
const key = serviceKey ?? usableKey(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
if (!base) fail("NEXT_PUBLIC_SUPABASE_URL is not set.");
if (apply && !serviceKey) fail("--apply needs SUPABASE_SERVICE_ROLE_KEY (in the environment or .env.local).");
if (!key) fail("Set SUPABASE_SERVICE_ROLE_KEY, or NEXT_PUBLIC_SUPABASE_ANON_KEY for a preview.");

const objectPrefix = `${base}/storage/v1/object/public/${BUCKET}/`;
const headers = key.startsWith("sb_")
  ? { apikey: key }
  : { apikey: key, Authorization: `Bearer ${key}` };

const rows = await listRows();
const todo = rows.filter(({ image_url }) => {
  const path = objectPath(image_url);
  return path && path.endsWith(".webp") && !RESPONSIVE.test(path);
});
const foreign = rows.filter(({ image_url }) => !objectPath(image_url)).length;
const selected = todo.slice(0, limit);

console.log(
  `${rows.length} photo rows. ${rows.length - todo.length - foreign} already have a card copy, ` +
    `${foreign} are not in the ${BUCKET} bucket, ${todo.length} need one.` +
    (selected.length < todo.length ? ` Doing the first ${selected.length}.` : ""),
);
console.log(apply ? "Applying changes.\n" : "Preview only: nothing will be written. Add --apply to do it.\n");

const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(CONCURRENCY, selected.length) }, async () => {
    while (next < selected.length) {
      const row = selected[next++];
      const result = await processRow(row).catch((error) => ({
        id: row.id,
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      }));
      results.push(result);
      const detail =
        result.status === "failed" ? result.error
        : result.status === "skipped" ? result.reason
        : `${kb(result.originalBytes)} → card ${kb(result.cardBytes)}`;
      console.log(`${result.status.padEnd(8)} ${objectPath(row.image_url)}  ${detail}`);
    }
  }),
);

const count = (status) => results.filter((result) => result.status === status).length;
const done = results.filter(({ status }) => status === (apply ? "updated" : "would"));
const saved = done.reduce((total, { originalBytes, cardBytes }) => total + originalBytes - cardBytes, 0);
console.log(
  `\n${apply ? "Updated" : "Would update"} ${done.length}, skipped ${count("skipped")}, failed ${count("failed")}. ` +
    `Cards are ${kb(saved)} smaller in total than the originals.`,
);

if (apply) {
  const log = join(tmpdir(), `photo-cards-backfill-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(log, JSON.stringify(results, null, 2));
  console.log(`Log (old and new URL for every row): ${log}`);
}
if (count("failed")) process.exitCode = 1;

async function processRow({ id, image_url: url }) {
  const path = objectPath(url);
  const response = await fetch(objectPrefix + encodePath(path));
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`);
  const original = Buffer.from(await response.arrayBuffer());

  const { width, height, format } = await sharp(original).metadata();
  if (format !== "webp") return { id, status: "skipped", reason: `stored as ${format}, not WebP` };
  if (!width || !height) throw new Error("could not read the image size");
  if (width <= CARD_MIN_ORIGINAL_WIDTH) return { id, status: "skipped", reason: `only ${width}px wide` };

  const scale = Math.min(1, CARD_LONG_EDGE / Math.max(width, height));
  const card = await sharp(original)
    .resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) })
    .webp({ quality: CARD_QUALITY })
    .toBuffer({ resolveWithObject: true });
  if (card.info.width >= width) return { id, status: "skipped", reason: "card would not be smaller" };
  if (card.data.length > MAX_BYTES) throw new Error("card copy is over 4 MB");

  const stem = path.slice(0, -".webp".length);
  const cardPath = `${stem}-card.webp`;
  const responsivePath = `${stem}-r${card.info.width}x${width}.webp`;
  const query = url.slice(url.split(/[?#]/)[0].length);
  const newUrl = objectPrefix + encodePath(responsivePath) + query;
  const summary = {
    id,
    oldUrl: url,
    newUrl,
    originalBytes: original.length,
    cardBytes: card.data.length,
  };
  if (!apply) return { ...summary, status: "would" };

  await upload(cardPath, card.data);
  await copy(path, responsivePath);

  const update = await fetch(
    `${base}/rest/v1/product_images?id=eq.${encodeURIComponent(id)}&image_url=eq.${encodeURIComponent(url)}`,
    {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ image_url: newUrl }),
    },
  );
  if (!update.ok) throw new Error(`row update failed: HTTP ${update.status} ${await update.text()}`);
  const updated = await update.json();
  if (updated.length !== 1) {
    return { ...summary, status: "skipped", reason: "the row changed while this ran; left as it is" };
  }
  return { ...summary, status: "updated" };
}

async function listRows() {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const response = await fetch(
      `${base}/rest/v1/product_images?select=id,image_url&order=id&limit=1000&offset=${from}`,
      { headers },
    );
    if (!response.ok) fail(`Could not list photos: HTTP ${response.status} ${await response.text()}`);
    const page = await response.json();
    all.push(...page);
    if (page.length < 1000) return all;
  }
}

/** Upload, treating "already exists" as done so a re-run can finish a partial one. */
async function upload(path, body) {
  const response = await fetch(`${base}/storage/v1/object/${BUCKET}/${encodePath(path)}`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "image/webp", "Cache-Control": "max-age=31536000", "x-upsert": "false" },
    body,
  });
  if (!response.ok && !(await alreadyExists(response))) {
    throw new Error(`card upload failed: HTTP ${response.status}`);
  }
}

async function copy(from, to) {
  const response = await fetch(`${base}/storage/v1/object/copy`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ bucketId: BUCKET, sourceKey: from, destinationKey: to }),
  });
  if (!response.ok && !(await alreadyExists(response))) {
    throw new Error(`copy failed: HTTP ${response.status}`);
  }
}

async function alreadyExists(response) {
  const text = await response.text();
  return response.status === 409 || /duplicate|already exists/i.test(text);
}

/** The bucket-relative object key of a stored URL, or null if it is not ours. */
function objectPath(url) {
  if (typeof url !== "string" || !url.startsWith(objectPrefix)) return null;
  return decodeURIComponent(url.slice(objectPrefix.length).split(/[?#]/)[0]);
}

function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line))
      .filter(Boolean)
      .map(([, name, value]) => [name, value.replace(/^(["'])(.*)\1$/, "$2")]),
  );
}

/* A redacted placeholder such as "[SENSITIVE...]" is not a key. */
function usableKey(value) {
  return value && !/^\[|^\s*$/.test(value) ? value.trim() : undefined;
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
