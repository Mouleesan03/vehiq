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

/** pad = fraction of the canvas left around the mark (maskable needs ~20%). */
function svg({ rounded, pad }: { rounded: boolean; pad: number }) {
  const s = 1 - pad * 2;
  const off = 64 * pad; // keep the mark centred while shrinking it
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
  </linearGradient></defs>
  <rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="url(#g)"/>
  <g transform="translate(${off} ${off}) scale(${s})">
    <path d="M17 19.5h8.2L32 38.4l6.8-18.9H47L36.2 46h-8.4z" fill="#fff"/>
  </g>
</svg>`;
}

async function png(file: string, size: number, opts: { rounded: boolean; pad: number }) {
  await sharp(Buffer.from(svg(opts)), { density: 600 }).resize(size, size).png().toFile(file);
}

async function main() {
  const pub = path.join(process.cwd(), "public");
  const dir = path.join(pub, "icons");
  mkdirSync(dir, { recursive: true });
  await png(path.join(dir, "icon-192.png"), 192, { rounded: true, pad: 0 });
  await png(path.join(dir, "icon-512.png"), 512, { rounded: true, pad: 0 });
  await png(path.join(dir, "maskable-192.png"), 192, { rounded: false, pad: 0.12 });
  await png(path.join(dir, "maskable-512.png"), 512, { rounded: false, pad: 0.12 });
  await png(path.join(pub, "apple-touch-icon.png"), 180, { rounded: false, pad: 0.06 });
  await png(path.join(dir, "favicon-32.png"), 32, { rounded: true, pad: 0 });
  writeFileSync(path.join(dir, "icon.svg"), svg({ rounded: true, pad: 0 }));
  console.log(`icons generated (accent ${c1})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
