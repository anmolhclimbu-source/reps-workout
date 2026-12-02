import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const outDir = path.resolve("out");
const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else files.push(full);
  }
  return files;
}

const files = await walk(outDir);
const urls = new Set();
for (const file of files) {
  const rel = path.relative(outDir, file).split(path.sep).join("/");
  if (rel === "precache.json" || rel === "sw.js") continue;
  const asset = `${base}/${rel}`.replace(/\/{2,}/g, "/");
  urls.add(asset);
  if (rel === "index.html") urls.add(`${base}/`.replace(/\/{2,}/g, "/") || "/");
  else if (rel.endsWith("/index.html")) {
    const dir = `${base}/${rel.slice(0, -"index.html".length)}`.replace(/\/{2,}/g, "/");
    urls.add(dir);
  }
}

const list = [...urls].sort();
await writeFile(path.join(outDir, "precache.json"), JSON.stringify(list));

const swPath = path.join(outDir, "sw.js");
const sw = await readFile(swPath, "utf8");
await writeFile(swPath, sw.replaceAll("__BUILDID__", String(Date.now())));

if (base) {
  const manifestPath = path.join(outDir, "manifest.webmanifest");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const prefix = (value) => (typeof value === "string" && value.startsWith("/") ? `${base}${value}` : value);
  manifest.start_url = `${base}/`;
  manifest.scope = `${base}/`;
  manifest.icons = (manifest.icons ?? []).map((icon) => ({ ...icon, src: prefix(icon.src) }));
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
}

console.log(`precached ${list.length} files`);
