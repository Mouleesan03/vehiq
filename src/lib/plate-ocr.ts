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
      });
      return worker;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** Grayscale + contrast stretch + upscale, which helps Tesseract a lot. */
export function preprocess(src: HTMLCanvasElement): HTMLCanvasElement {
  const targetW = 1000;
  const scale = Math.max(1, targetW / src.width);
  const out = document.createElement("canvas");
  out.width = Math.round(src.width * scale);
  out.height = Math.round(src.height * scale);
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, out.width, out.height);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  let min = 255;
  let max = 0;
  const gray = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    gray[j] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const range = Math.max(1, max - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = ((gray[j] - min) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return out;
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
      const head = len >= 4 ? `${letters.slice(0, 2)} ${letters.slice(2)}` : letters;
      return `${head}-${digits}`;
    }
  }
  // Old numeric format somewhere in noisy text.
  const old = s.match(/(\d{2,3})(\d{4})$/);
  if (old) return `${old[1]}-${old[2]}`;
  return s.length >= 3 && s.length <= 12 ? s : "";
}
