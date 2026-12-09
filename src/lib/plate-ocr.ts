"use client";

import type { Worker } from "tesseract.js";

let workerPromise: Promise<Worker> | null = null;

/** Lazily create (and reuse) one Tesseract worker. Call early to warm it up. */
export function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import("tesseract.js");
      const worker = await createWorker("eng");
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- ",
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        user_defined_dpi: "300",
      });
      return worker;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

export type Variant = "stretch" | "otsu";

/**
 * Prepare a plate crop for Tesseract:
 * grayscale → contrast stretch → (otsu: black/white threshold) → dark text on
 * light background (inverts white-on-black plates) → white margin → ~900px wide.
 */
export function preprocess(src: HTMLCanvasElement, variant: Variant = "stretch"): HTMLCanvasElement {
  const targetW = 900;
  const scale = Math.min(3, Math.max(0.5, targetW / src.width));
  const w = Math.round(src.width * scale);
  const h = Math.round(src.height * scale);
  const pad = Math.round(h * 0.12);

  const work = document.createElement("canvas");
  work.width = w;
  work.height = h;
  const wctx = work.getContext("2d", { willReadFrequently: true })!;
  wctx.imageSmoothingQuality = "high";
  wctx.drawImage(src, 0, 0, w, h);
  const img = wctx.getImageData(0, 0, w, h);
  const d = img.data;
  const n = w * h;

  const gray = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const g = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
    gray[j] = g;
    hist[g]++;
  }
  // Robust min/max (ignore 1% outliers: glare, shadows).
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]) < n * 0.01; lo++);
  for (let acc = 0; hi > 0 && (acc += hist[hi]) < n * 0.01; hi--);
  const range = Math.max(1, hi - lo);
  for (let j = 0; j < n; j++) gray[j] = ((gray[j] - lo) * 255) / range;

  let threshold = 128;
  if (variant === "otsu") {
    const h2 = new Uint32Array(256);
    for (let j = 0; j < n; j++) h2[gray[j]]++;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * h2[t];
    let sumB = 0;
    let wB = 0;
    let best = 0;
    for (let t = 0; t < 256; t++) {
      wB += h2[t];
      if (!wB) continue;
      const wF = n - wB;
      if (!wF) break;
      sumB += t * h2[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) ** 2;
      if (between > best) {
        best = between;
        threshold = t;
      }
    }
  }

  // Plates are mostly background: if most pixels are dark, the text is light → invert.
  let dark = 0;
  for (let j = 0; j < n; j++) if (gray[j] < threshold) dark++;
  const invert = dark > n * 0.55;

  for (let i = 0, j = 0; j < n; i += 4, j++) {
    let v = gray[j];
    if (variant === "otsu") v = v < threshold ? 0 : 255;
    if (invert) v = 255 - v;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  wctx.putImageData(img, 0, 0);

  const out = document.createElement("canvas");
  out.width = w + pad * 2;
  out.height = h + pad * 2;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#fff";
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(work, pad, pad);
  return out;
}

/** OCR one prepared image; returns the raw text (may be empty). */
export async function ocr(canvas: HTMLCanvasElement): Promise<string> {
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(canvas);
  return data.text ?? "";
}

const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", B: "8", G: "6", T: "7" };
const TO_LETTER: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G", "4": "A" };

/**
 * Turn raw OCR text into a likely Sri Lankan plate, e.g. "WP BAB-1234".
 * Works for one- or two-line plates. Returns "" if nothing usable.
 */
export function guessPlate(raw: string): string {
  const s = raw
    .toUpperCase()
    .split(/\n+/)
    .map((l) => l.replace(/[^A-Z0-9]/g, ""))
    .filter(Boolean)
    .join("");
  if (!s) return "";

  // Old all-numeric format first: 2-3 digits + 4 digits, e.g. "65-1234".
  const oldExact = s.match(/^(\d{2,3})(\d{4})$/);
  if (oldExact) return `${oldExact[1]}-${oldExact[2]}`;

  // Modern format: [province 2][letters 2-3] + 4 digits.
  for (let end = s.length; end >= 6; end--) {
    const digitsRaw = s.slice(end - 4, end);
    const digits = [...digitsRaw].map((c) => (/\d/.test(c) ? c : TO_DIGIT[c] ?? "")).join("");
    if (digits.length !== 4) continue;
    for (let len = Math.min(5, end - 4); len >= 2; len--) {
      const lettersRaw = s.slice(end - 4 - len, end - 4);
      const letters = [...lettersRaw].map((c) => (/[A-Z]/.test(c) ? c : TO_LETTER[c] ?? "")).join("");
      if (letters.length !== len) continue;
      // 4–5 letters = province code + series: the shop records plates without the province.
      const series = len >= 4 ? letters.slice(2) : letters;
      return `${series}-${digits}`;
    }
  }
  // Old numeric format somewhere in noisy text.
  const old = s.match(/(\d{2,3})(\d{4})$/);
  if (old) return `${old[1]}-${old[2]}`;
  return s.length >= 3 && s.length <= 12 ? s : "";
}
