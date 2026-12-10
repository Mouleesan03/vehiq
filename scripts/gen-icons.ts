/**
 * Generates the PWA icons, favicon and in-app logo.
 * Runs automatically before `next build`; run by hand with `npm run icons`.
 *
 * Env:
 *   ICON_STYLE  "brand" (default): the owner's artwork in scripts/brand/vq.svg
 *               "vq": V + Q monogram, lime on dark green
 *               "gear": a gear with the app's initial
 *               "vehiq": the Vehiq "V" with scanner corners
 *   ICON_TEXT   1–2 characters inside the gear (default: first letter of APP_NAME → "V")
 *   ACCENT_COLOR hex colour used for the artwork
 */
import { loadEnvConfig } from "@next/env";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";

loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);

// ── Colours ──────────────────────────────────────────────────────────
const DEFAULT = "#7C3AED";
const raw = (process.env.ACCENT_COLOR ?? "").trim();
const accent = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw) ? raw : DEFAULT;

function hex6(h: string) {
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h;
}
function mix(a: string, b: string, t: number) {
  const pa = hex6(a).slice(1).match(/../g)!.map((x) => parseInt(x, 16));
  const pb = hex6(b).slice(1).match(/../g)!.map((x) => parseInt(x, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const c1 = hex6(accent);
const c2 = mix(accent, "#22d3ee", 0.45);
const navyTop = mix(c1, "#0b0d18", 0.78);

// ── Style + text ─────────────────────────────────────────────────────
const styleEnv = (process.env.ICON_STYLE ?? "brand").trim().toLowerCase();
const style: "brand" | "vq" | "gear" | "vehiq" =
  styleEnv === "vehiq" || styleEnv === "gear" || styleEnv === "vq" ? styleEnv : "brand";
const appInitial = (process.env.APP_NAME ?? "Vehiq").trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "V";
const iconText = ((process.env.ICON_TEXT ?? "").trim() || appInitial).toUpperCase().slice(0, 2);

/** Text → SVG path (Inter ExtraBold), centred on (cx, cy) with the given cap height. */
function letterPath(text: string, cx: number, cy: number, capHeight: number): string {
  const file = require.resolve("@fontsource/inter/files/inter-latin-800-normal.woff");
  const buf = readFileSync(file);
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const probe = font.getPath(text, 0, 0, 100).getBoundingBox();
  const size = (capHeight / (probe.y2 - probe.y1)) * 100;
  const bb = font.getPath(text, 0, 0, size).getBoundingBox();
  const x = cx - (bb.x1 + bb.x2) / 2;
  const y = cy - (bb.y1 + bb.y2) / 2;
  return font.getPath(text, x, y, size).toPathData(2);
}

/**
 * Gear silhouette as ONE smooth path (so gradients flow across it without seams):
 * radius follows a soft square wave around the circle — 8 rounded teeth.
 */
function gearPath(): string {
  const N = 8; // teeth
  const body = 166; // root radius
  const tooth = 46; // tooth height
  const sharpness = 7; // higher = squarer teeth
  const width = -0.22; // < 0 = wider teeth, narrower gaps
  const pts: string[] = [];
  const steps = 720;
  for (let k = 0; k < steps; k++) {
    const t = (k / steps) * Math.PI * 2;
    const wave = 1 / (1 + Math.exp(-sharpness * (Math.cos(N * t) - width)));
    const r = body + tooth * wave;
    const x = 256 + r * Math.sin(t);
    const y = 256 - r * Math.cos(t);
    pts.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

function gear(fill: string): string {
  return `<path d="${gearPath()}" fill="${fill}"/>`;
}

// ── Artwork (512-unit canvas) ────────────────────────────────────────
function background(rounded: boolean) {
  const rx = rounded ? 112 : 0;
  return `<rect width="512" height="512" rx="${rx}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${rx}" fill="url(#glow)"/>`;
}

const defs = `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${navyTop}"/><stop offset="1" stop-color="#06070b"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.55" r="0.5">
      <stop offset="0" stop-color="${c1}" stop-opacity="0.5"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${mix(c1, "#ffffff", 0.7)}"/>
    </linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${mix(c1, "#0b0d18", 0.45)}"/>
    </linearGradient>
    <linearGradient id="acc" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/>
    </linearGradient>
    <linearGradient id="v" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${mix(c1, "#ffffff", 0.55)}"/>
    </linearGradient>
  </defs>`;

function gearMark() {
  const cap = iconText.length > 1 ? 120 : 150;
  return `${gear("url(#metal)")}
    <path d="${letterPath(iconText, 256, 256, cap)}" fill="url(#ink)"/>`;
}

function vehiqMark() {
  const i = 118;
  const L = 62;
  const e = 512 - i;
  return `<g fill="none" stroke="url(#acc)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${i} ${i + L}V${i}H${i + L}"/><path d="M${e - L} ${i}H${e}V${i + L}"/>
      <path d="M${i} ${e - L}V${e}H${i + L}"/><path d="M${e - L} ${e}H${e}V${e - L}"/>
    </g>
    <path d="M168 170h58l30 104 30-104h58l-58 172h-60z" fill="url(#v)"/>`;
}

// ── V + Q monogram ───────────────────────────────────────────────────
const LIME = "#E2F78B";
const GREEN_TOP = "#0D3A19";
const GREEN_BOTTOM = "#031609";

/**
 * A "Q" ring with the "V" running through it. The V's left arm ends in a round tip inside
 * the ring; a dark outline cuts the ring where the arms cross, so the letters interlock.
 */
function vqMark() {
  const left = `x1="114" y1="24" x2="262" y2="300"`;
  const right = `x1="416" y1="24" x2="334" y2="168"`;
  return `<defs>
      <clipPath id="vqtop"><rect x="0" y="96" width="512" height="416"/></clipPath>
      <mask id="vqcut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
        <rect width="512" height="512" fill="#fff"/>
        <line ${left} stroke="#000" stroke-width="102" stroke-linecap="round"/>
        <line ${right} stroke="#000" stroke-width="86"/>
      </mask>
    </defs>
    <g transform="translate(-5 -16)" clip-path="url(#vqtop)" fill="none" stroke="${LIME}">
      <g mask="url(#vqcut)">
        <circle cx="262" cy="296" r="92" stroke-width="58"/>
        <line x1="322" y1="364" x2="404" y2="456" stroke-width="56"/>
      </g>
      <line ${left} stroke-width="74" stroke-linecap="round"/>
      <line ${right} stroke-width="60"/>
    </g>`;
}

function vqIconSvg({ rounded, scale = 1 }: { rounded: boolean; scale?: number }) {
  const off = (512 * (1 - scale)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="vqbg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${GREEN_TOP}"/><stop offset="1" stop-color="${GREEN_BOTTOM}"/>
  </linearGradient></defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#vqbg)"/>
  <g transform="translate(${off} ${off}) scale(${scale})">${vqMark()}</g>
</svg>`;
}

// ── Owner's artwork (scripts/brand/vq.svg) ──────────────────────────
/**
 * The source file is a rounded tile with a thin white frame. We keep its gradient and
 * letters, drop the frame, and redraw the tile so every icon size (rounded, square,
 * Android maskable) is clean.
 */
function brandParts() {
  const src = readFileSync(path.join(process.cwd(), "scripts/brand/vq.svg"), "utf8");
  const grad = src.match(/<linearGradient[\s\S]*?<\/linearGradient>/)?.[0];
  const paths = [...src.matchAll(/<path class="(cls-\d)" d="([^"]+)"\/>/g)];
  if (!grad || paths.length < 4) throw new Error("scripts/brand/vq.svg: unexpected format");
  const fill: Record<string, string> = { "cls-2": "#ffffff", "cls-3": "#f5f3ff" };
  // paths[0] = white frame, paths[1] = gradient tile; the rest are the letters.
  const letters = paths
    .slice(2)
    .map(([, cls, d]) => `<path d="${d}" fill="${fill[cls] ?? "#ffffff"}"/>`)
    .join("");
  // Tile box inside the frame (source units).
  return { grad: grad.replace('id="linear-gradient"', 'id="brandbg"'), letters, x: 7.6, y: 7.6, size: 422 };
}

function brandIconSvg({ rounded, scale = 1, radius = 0.2 }: { rounded: boolean; scale?: number; radius?: number }) {
  const b = brandParts();
  const cx = b.x + b.size / 2;
  const cy = b.y + b.size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.size} ${b.size}">
  <defs>${b.grad}</defs>
  <rect x="${b.x}" y="${b.y}" width="${b.size}" height="${b.size}" rx="${rounded ? b.size * radius : 0}" fill="url(#brandbg)"/>
  <g transform="translate(${cx} ${cy}) scale(${scale}) translate(${-cx} ${-cy})">${b.letters}</g>
</svg>`;
}

/** `scale` < 1 keeps the mark inside Android's maskable safe zone. */
function appIconSvg({ rounded, scale = 1 }: { rounded: boolean; scale?: number }) {
  if (style === "brand") return brandIconSvg({ rounded, scale });
  if (style === "vq") return vqIconSvg({ rounded, scale });
  const off = (512 * (1 - scale)) / 2;
  const mark = style === "gear" ? gearMark() : vehiqMark();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${defs}
  ${background(rounded)}
  <g transform="translate(${off} ${off}) scale(${scale})">${mark}</g>
</svg>`;
}

/** Favicon (16–48 px): no background detail, just the bold shape. */
function faviconSvg() {
  if (style === "brand") return brandIconSvg({ rounded: true, scale: 1.08, radius: 0.22 });
  // Tiny sizes: same mark, solid background, slightly bigger in the frame.
  if (style === "vq") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="120" fill="${GREEN_BOTTOM}"/>
  <g transform="translate(-28 -28) scale(1.11)">${vqMark()}</g>
</svg>`;
  }
  if (style === "gear") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${defs}
  ${gear("url(#acc)")}
  <path d="${letterPath(iconText, 256, 256, iconText.length > 1 ? 130 : 165)}" fill="#ffffff"/>
</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
  </linearGradient></defs>
  <rect width="64" height="64" rx="15" fill="url(#g)"/>
  <path d="M13 15h11l8 24 8-24h11L37 50H27z" fill="#fff"/>
</svg>`;
}

// ── Output ───────────────────────────────────────────────────────────
async function png(file: string, size: number, svgText: string) {
  await sharp(Buffer.from(svgText), { density: 600 }).resize(size, size).png().toFile(file);
}

async function pngBuffer(size: number, svgText: string) {
  return sharp(Buffer.from(svgText), { density: 600 }).resize(size, size).png().toBuffer();
}

/** Multi-size .ico with embedded PNGs (supported by every current browser). */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function main() {
  const pub = path.join(process.cwd(), "public");
  const dir = path.join(pub, "icons");
  mkdirSync(dir, { recursive: true });

  const app = appIconSvg({ rounded: true });
  const square = appIconSvg({ rounded: false });
  const maskable = appIconSvg({ rounded: false, scale: 0.78 });
  const fav = faviconSvg();

  await png(path.join(dir, "icon-192.png"), 192, app);
  await png(path.join(dir, "icon-512.png"), 512, app);
  await png(path.join(dir, "maskable-192.png"), 192, maskable);
  await png(path.join(dir, "maskable-512.png"), 512, maskable);
  // iOS rounds the corners itself and needs an opaque square.
  await png(path.join(pub, "apple-touch-icon.png"), 180, square);
  await png(path.join(dir, "favicon-32.png"), 32, fav);
  writeFileSync(path.join(dir, "icon.svg"), fav);
  // In-app logo (login, header, install banner) uses the exact same artwork.
  writeFileSync(path.join(dir, "logo.svg"), app);
  writeFileSync(
    path.join(pub, "favicon.ico"),
    ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await pngBuffer(size, fav) })))),
  );
  console.log(`icons generated (${style}${style === "gear" ? ` "${iconText}"` : ""}, accent ${c1})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
