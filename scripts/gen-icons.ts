/**
 * Generates PWA icons from the accent colour (ACCENT_COLOR env, hex).
 * Runs automatically before `next build`; run by hand with `npm run icons`.
 */
import { loadEnvConfig } from "@next/env";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

loadEnvConfig(process.cwd());

const DEFAULT = "#5B5EF4";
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

/**
 * App icon (512 units): deep navy, soft accent glow, gradient "V",
 * and scanner corner brackets. `scale` shrinks the artwork for maskable icons
 * (Android crops to a circle/squircle, so everything must sit in the centre 80%).
 */
function appIconSvg({ rounded, scale = 1 }: { rounded: boolean; scale?: number }) {
  const off = (512 * (1 - scale)) / 2;
  const light = mix(c1, "#ffffff", 0.55);
  const i = 118; // bracket inset
  const L = 62; // bracket arm length
  const e = 512 - i;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${mix(c1, "#0b0d18", 0.78)}"/>
      <stop offset="1" stop-color="#06070b"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.56" r="0.5">
      <stop offset="0" stop-color="${c1}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${c1}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="v" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="${light}"/>
    </linearGradient>
    <linearGradient id="br" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c2}"/>
      <stop offset="1" stop-color="${c1}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#glow)"/>
  <g transform="translate(${off} ${off}) scale(${scale})">
    <g fill="none" stroke="url(#br)" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${i} ${i + L}V${i}H${i + L}"/>
      <path d="M${e - L} ${i}H${e}V${i + L}"/>
      <path d="M${i} ${e - L}V${e}H${i + L}"/>
      <path d="M${e - L} ${e}H${e}V${e - L}"/>
    </g>
    <path d="M168 170h58l30 104 30-104h58l-58 172h-60z" fill="url(#v)"/>
  </g>
</svg>`;
}

/** Favicon (tiny sizes): bold white V on the accent gradient, no fine detail. */
function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
  </linearGradient></defs>
  <rect width="64" height="64" rx="15" fill="url(#g)"/>
  <path d="M13 15h11l8 24 8-24h11L37 50H27z" fill="#fff"/>
</svg>`;
}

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
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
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
  const maskable = appIconSvg({ rounded: false, scale: 0.8 });
  const fav = faviconSvg();

  await png(path.join(dir, "icon-192.png"), 192, app);
  await png(path.join(dir, "icon-512.png"), 512, app);
  await png(path.join(dir, "maskable-192.png"), 192, maskable);
  await png(path.join(dir, "maskable-512.png"), 512, maskable);
  // iOS rounds the corners itself and needs an opaque square.
  await png(path.join(pub, "apple-touch-icon.png"), 180, square);
  await png(path.join(dir, "favicon-32.png"), 32, fav);
  writeFileSync(path.join(dir, "icon.svg"), fav);
  writeFileSync(
    path.join(pub, "favicon.ico"),
    ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await pngBuffer(size, fav) })))),
  );
  console.log(`icons generated (accent ${c1})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
