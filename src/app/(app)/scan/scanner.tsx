"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, CameraOff, Keyboard, Loader2, Plus, RotateCcw, ScanLine, Search, X, Zap, ZapOff } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Plate } from "@/components/vehicle/plate";
import { getOcrWorker, guessPlate, ocr, preprocess, type Variant } from "@/lib/plate-ocr";
import { confidentMatch, rankPlates, suggestions, type PlateEntry } from "@/lib/plate-match";
import { cn, haptic } from "@/lib/utils";
import { useVehicleIndex } from "@/lib/vehicle-index";
import { normalizeVehicleNumber, VEHICLE_NUMBER_RE, vehicleNumberFromQr, withoutProvince } from "@/lib/vehicle";

type Cam = "starting" | "ask" | "ready" | "denied" | "unavailable" | "error";

/** Set once the camera worked here, so a later "ask" means Chrome was told "Only this time". */
const CAM_OK_KEY = "vehiq:cam-ok";

/** "prompt" when the browser will show its camera question (null if it can't tell). */
async function cameraPermission(): Promise<PermissionState | null> {
  try {
    const p = await navigator.permissions?.query({ name: "camera" as PermissionName });
    return p?.state ?? null;
  } catch {
    return null;
  }
}
type Sheet =
  | { kind: "confirm"; text: string; source: "ocr" | "manual"; suggest: PlateEntry[] }
  | { kind: "looking"; display: string }
  | { kind: "notfound"; display: string }
  | null;

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type QrReader = { decodeFromCanvas: (c: HTMLCanvasElement) => { getText: () => string } };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type AiRead = { plate: string; confident: boolean };
const AI_EVERY_MS = 2200;
const AI_MAX_PER_VISIT = 15;

/** Ask the server (Claude vision) to read the plate in a crop. null = unavailable/failed. */
async function aiRead(crop: HTMLCanvasElement): Promise<AiRead | null> {
  const scale = Math.min(1, 1024 / crop.width);
  const c = document.createElement("canvas");
  c.width = Math.round(crop.width * scale);
  c.height = Math.round(crop.height * scale);
  c.getContext("2d")!.drawImage(crop, 0, 0, c.width, c.height);
  try {
    const res = await fetch("/api/plate-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: c.toDataURL("image/jpeg", 0.85) }),
    });
    if (!res.ok) return null;
    return (await res.json()) as AiRead;
  } catch {
    return null;
  }
}

/** "WP BAB-1234"-like: 2–5 letters then 4 digits, or old numeric "65-1234". */
function plausiblePlate(guess: string): boolean {
  const n = normalizeVehicleNumber(guess);
  return /^[A-Z]{2,5}\d{4}$/.test(n) || /^\d{2,3}\d{4}$/.test(n);
}

export function Scanner() {
  // Portal to <body> so no page-transition wrapper can sit above the full-screen camera.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(<ScannerInner />, document.body) : <div className="fixed inset-0 z-[35] bg-black" />;
}

function ScannerInner() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pausedRef = useRef(false);
  const doneRef = useRef(false);
  const [cam, setCam] = useState<Cam>("starting");
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({ supported: false, on: false });
  const [sheet, setSheet] = useState<Sheet>(null);
  const [capturing, setCapturing] = useState(false);
  const [live, setLive] = useState("");
  const [slow, setSlow] = useState(false);
  const [ocrReady, setOcrReady] = useState(false);
  // Saved vehicles, kept on the phone (instant; refreshed in the background).
  const index = useVehicleIndex();
  const indexRef = useRef<PlateEntry[] | null>(index);
  indexRef.current = index;
  const [aiOn, setAiOn] = useState(false);
  const aiCalls = useRef(0);

  // ── AI availability and on-device OCR warm-up ─────────────────────
  useEffect(() => {
    let cancelled = false;
    fetch("/api/plate-ai", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((j: { enabled?: boolean }) => !cancelled && setAiOn(!!j.enabled))
      .catch(() => {});
    getOcrWorker()
      .then(() => !cancelled && setOcrReady(true))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Camera lifecycle ──────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    if (streamRef.current) return;
    setCam("starting");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCam("unavailable");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return stopCamera();
      video.srcObject = stream;
      await video.play().catch(() => {});
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean;
        focusMode?: string[];
      };
      if (caps.focusMode?.includes("continuous")) {
        track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
      }
      setTorch({ supported: !!caps.torch, on: false });
      setCam("ready");
      try {
        localStorage.setItem(CAM_OK_KEY, "1");
      } catch {}
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setCam("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setCam("unavailable");
      else setCam("error");
    }
  }, [stopCamera]);

  // Before Chrome's own question, explain which answer stops it asking every time.
  const askingRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    cameraPermission().then((state) => {
      if (cancelled) return;
      if (state === "prompt") {
        askingRef.current = true;
        setCam("ask");
      } else startCamera();
    });
    const onVis = () => (document.hidden ? stopCamera() : !askingRef.current && startCamera());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const allowCamera = () => {
    haptic();
    askingRef.current = false;
    void startCamera();
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch((t) => ({ ...t, on }));
      haptic();
    } catch {
      toast.error("Flashlight not available");
    }
  };

  // ── Opening results ───────────────────────────────────────────────
  const openVehicle = useCallback(
    (n: string, display: string) => {
      if (doneRef.current) return;
      doneRef.current = true;
      haptic(20);
      setSheet({ kind: "looking", display });
      router.push(`/v/${encodeURIComponent(n)}`);
    },
    [router],
  );

  /** Typed or confirmed number: saved → open, otherwise offer to register. */
  const lookup = useCallback(
    async (input: string) => {
      const n = normalizeVehicleNumber(input);
      const display = input.trim().toUpperCase() || n;
      if (!VEHICLE_NUMBER_RE.test(n)) {
        toast.error("That doesn't look like a vehicle number");
        return;
      }
      const known = indexRef.current?.find((p) => p.n === n);
      if (known) return openVehicle(known.n, known.d);
      if (indexRef.current) {
        haptic(25);
        setSheet({ kind: "notfound", display });
        return;
      }
      setSheet({ kind: "looking", display });
      try {
        const res = await fetch(`/api/vehicles/${encodeURIComponent(n)}`, { cache: "no-store" });
        if (res.status === 401) {
          window.location.href = "/login?next=/scan";
          return;
        }
        if (res.ok) return openVehicle(n, display);
        if (res.status === 404) {
          haptic(25);
          setSheet({ kind: "notfound", display });
          return;
        }
        throw new Error();
      } catch {
        toast.error(navigator.onLine ? "Couldn't check. Try again." : "You're offline");
        setSheet({ kind: "confirm", text: display, source: "manual", suggest: [] });
      }
    },
    [openVehicle],
  );

  // ── Frame helpers ─────────────────────────────────────────────────
  /** The part of the video inside the on-screen guide box. */
  const grabGuide = useCallback((): HTMLCanvasElement | null => {
    const v = videoRef.current;
    const g = guideRef.current;
    if (!v || !g || v.readyState < 2 || !v.videoWidth) return null;
    const vr = v.getBoundingClientRect();
    const gr = g.getBoundingClientRect();
    const scale = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight); // object-fit: cover
    const ox = vr.left + (vr.width - v.videoWidth * scale) / 2;
    const oy = vr.top + (vr.height - v.videoHeight * scale) / 2;
    const sx = Math.max(0, (gr.left - ox) / scale);
    const sy = Math.max(0, (gr.top - oy) / scale);
    const sw = Math.min(v.videoWidth - sx, gr.width / scale);
    const sh = Math.min(v.videoHeight - sy, gr.height / scale);
    if (sw < 20 || sh < 20) return null;
    const c = document.createElement("canvas");
    c.width = Math.round(sw);
    c.height = Math.round(sh);
    c.getContext("2d")!.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  }, []);

  // ── QR loop (runs alongside plate reading) ────────────────────────
  useEffect(() => {
    if (cam !== "ready" || sheet) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let detector: Detector | null = null;
    let reader: QrReader | null = null;

    const setup = async () => {
      const BD = (window as unknown as {
        BarcodeDetector?: { new (o: object): Detector; getSupportedFormats?: () => Promise<string[]> };
      }).BarcodeDetector;
      if (BD) {
        try {
          const formats = (await BD.getSupportedFormats?.()) ?? [];
          if (formats.includes("qr_code")) detector = new BD({ formats: ["qr_code"] });
        } catch {}
      }
      if (!detector) {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        reader = new BrowserQRCodeReader() as unknown as QrReader;
      }
    };

    const tick = async () => {
      if (stopped) return;
      const v = videoRef.current;
      if (v && v.readyState >= 2 && v.videoWidth && !pausedRef.current) {
        const side = Math.min(v.videoWidth, v.videoHeight) * 0.85;
        const sx = (v.videoWidth - side) / 2;
        const sy = (v.videoHeight - side) / 2;
        const size = Math.min(720, Math.round(side));
        canvas.width = canvas.height = size;
        ctx.drawImage(v, sx, sy, side, side, 0, 0, size, size);
        let text: string | null = null;
        try {
          if (detector) text = (await detector.detect(canvas))[0]?.rawValue ?? null;
          else if (reader) text = reader.decodeFromCanvas(canvas).getText();
        } catch {
          /* nothing in this frame */
        }
        if (stopped) return;
        if (text) {
          const n = vehicleNumberFromQr(text);
          if (n) {
            stopped = true;
            const known = indexRef.current?.find((p) => p.n === n);
            if (known) openVehicle(known.n, known.d);
            else lookup(n);
            return;
          }
          toast.error("That QR code isn't a vehicle sticker");
          timer = setTimeout(tick, 1800);
          return;
        }
      }
      timer = setTimeout(tick, 160);
    };

    setup().then(tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [cam, sheet, lookup, openVehicle]);

  // ── Automatic plate reading ───────────────────────────────────────
  useEffect(() => {
    if (cam !== "ready" || sheet || !ocrReady) return;
    let stopped = false;
    let frame = 0;
    let lastHit = "";
    let hitStreak = 0;
    let lastGuess = "";
    let guessStreak = 0;
    const started = Date.now();
    setSlow(false);

    const loop = async () => {
      while (!stopped) {
        if (pausedRef.current) {
          await sleep(200);
          continue;
        }
        const crop = grabGuide();
        if (!crop) {
          await sleep(250);
          continue;
        }
        const variant: Variant = frame++ % 2 ? "otsu" : "stretch";
        let text = "";
        try {
          text = await ocr(preprocess(crop, variant));
        } catch {
          await sleep(800);
          continue;
        }
        if (stopped || pausedRef.current) continue;

        const guess = guessPlate(text);
        setLive(guess);
        const plates = indexRef.current;

        if (plates?.length) {
          const ranked = rankPlates(text, plates);
          const hit = confidentMatch(ranked);
          if (hit) {
            hitStreak = hit.n === lastHit ? hitStreak + 1 : 1;
            lastHit = hit.n;
            // An exact read opens at once; a look-alike read must repeat on a second frame.
            if (ranked[0].dist === 0 || hitStreak >= 2) {
              stopped = true;
              openVehicle(hit.n, hit.d);
              return;
            }
          } else {
            lastHit = "";
            hitStreak = 0;
          }
        }

        // A clear plate that matches nothing saved, read the same way 3 times → new vehicle.
        // With AI on, only AI reads may declare a vehicle "new" (on-device OCR misreads too often).
        if (!aiOn && guess && plausiblePlate(guess)) {
          const g = normalizeVehicleNumber(guess);
          guessStreak = g === lastGuess ? guessStreak + 1 : 1;
          lastGuess = g;
          const nothingClose = !plates || (rankPlates(guess, plates, 1)[0]?.dist ?? 99) > 1.5;
          if (guessStreak >= 3 && nothingClose) {
            stopped = true;
            haptic(25);
            if (plates) setSheet({ kind: "notfound", display: guess });
            else lookup(guess);
            return;
          }
        }

        if (Date.now() - started > 9000) setSlow(true);
        await sleep(120);
      }
    };
    loop();
    return () => {
      stopped = true;
    };
  }, [cam, sheet, ocrReady, aiOn, grabGuide, openVehicle, lookup]);

  // ── AI plate reading (Claude vision), alongside on-device OCR ─────
  useEffect(() => {
    if (cam !== "ready" || sheet || !aiOn) return;
    let stopped = false;
    let lastNew = "";
    const loop = async () => {
      await sleep(700); // let focus settle
      while (!stopped && aiCalls.current < AI_MAX_PER_VISIT) {
        const t0 = Date.now();
        const crop = pausedRef.current ? null : grabGuide();
        if (crop) {
          aiCalls.current++;
          const r = await aiRead(crop);
          if (stopped) return;
          if (r === null) {
            await sleep(4000);
            continue;
          }
          if (r.plate) {
            const plate = withoutProvince(r.plate); // no WP / CP / NP… prefix
            setLive(plate);
            const plates = indexRef.current;
            const ranked = plates ? rankPlates(r.plate, plates) : [];
            const hit = confidentMatch(ranked);
            if (hit) {
              stopped = true;
              openVehicle(hit.n, hit.d);
              return;
            }
            const nothingClose = (ranked[0]?.dist ?? 99) > 1.5;
            if (r.confident && plausiblePlate(plate) && nothingClose) {
              const n = normalizeVehicleNumber(plate);
              // Two clear AI reads that agree → a vehicle we don't have yet.
              if (n === lastNew) {
                stopped = true;
                haptic(25);
                if (plates) setSheet({ kind: "notfound", display: plate });
                else lookup(plate);
                return;
              }
              lastNew = n;
            }
          }
        }
        await sleep(Math.max(300, AI_EVERY_MS - (Date.now() - t0)));
      }
    };
    loop();
    return () => {
      stopped = true;
    };
  }, [cam, sheet, aiOn, grabGuide, openVehicle, lookup]);

  // ── Manual capture (shutter) ──────────────────────────────────────
  const capture = async () => {
    if (capturing) return;
    const crop = grabGuide();
    if (!crop) return;
    haptic(12);
    pausedRef.current = true;
    setCapturing(true);
    videoRef.current?.pause();
    try {
      const texts: string[] = [];
      const ai = aiOn ? await aiRead(crop) : null;
      if (ai?.plate) texts.push(ai.plate);
      if (!ai?.plate || !ai.confident) {
        for (const v of ["stretch", "otsu"] as Variant[]) texts.push(await ocr(preprocess(crop, v)));
      }
      const plates = indexRef.current ?? [];
      // Use whichever read lands closest to a saved plate.
      let best = { ranked: rankPlates(texts[0], plates), text: texts[0] };
      for (const t of texts.slice(1)) {
        const ranked = rankPlates(t, plates);
        if ((ranked[0]?.dist ?? 99) < (best.ranked[0]?.dist ?? 99)) best = { ranked, text: t };
      }
      const hit = confidentMatch(best.ranked);
      if (hit) return openVehicle(hit.n, hit.d);
      const guess = texts.map(guessPlate).find(plausiblePlate) ?? guessPlate(best.text ?? "");
      setSheet({ kind: "confirm", text: guess, source: "ocr", suggest: suggestions(best.ranked) });
    } catch {
      toast.error(navigator.onLine ? "Couldn't read the plate. Type the number." : "Plate reading needs internet the first time.");
      setSheet({ kind: "confirm", text: "", source: "manual", suggest: [] });
    } finally {
      setCapturing(false);
      pausedRef.current = false;
      videoRef.current?.play().catch(() => {});
    }
  };

  const openTyped = () => {
    const ranked = live && indexRef.current ? rankPlates(live, indexRef.current) : [];
    setSheet({ kind: "confirm", text: live, source: live ? "ocr" : "manual", suggest: suggestions(ranked) });
  };

  const closeSheet = () => {
    doneRef.current = false;
    setLive("");
    setSheet(null);
  };

  // ── Render ────────────────────────────────────────────────────────
  const blocked = cam === "denied" || cam === "unavailable" || cam === "error" || cam === "ask";
  const status =
    cam === "starting"
      ? "Starting camera…"
      : !ocrReady && !aiOn
        ? "Getting the plate reader ready…"
        : capturing
          ? "Reading…"
          : slow
            ? "Hold closer & steady — or tap the shutter"
            : "Point at the number plate or QR sticker";

  return (
    <div className="fixed inset-0 z-[35] mx-auto max-w-[480px] overflow-hidden bg-black text-white">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={cn(
          "absolute inset-0 size-full object-cover transition-opacity duration-300",
          cam === "ready" ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Guide frame */}
      {!blocked && (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] bottom-[calc(13rem+env(safe-area-inset-bottom))] flex items-center justify-center">
          <div
            ref={guideRef}
            className="relative aspect-[16/9] w-[min(86vw,380px)] rounded-3xl shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]"
          >
            <Corners />
            {cam === "ready" && !sheet && !capturing && (
              <span className="absolute inset-x-4 h-0.5 animate-[scan-line_2.4s_ease-in-out_infinite] rounded-full bg-accent shadow-[0_0_16px_var(--accent)]" />
            )}
            {capturing && (
              <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-black/40 backdrop-blur-[2px]">
                <Loader2 className="size-8 animate-spin" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top controls */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <Link
          href="/"
          aria-label="Close"
          className="pressable flex size-12 items-center justify-center rounded-2xl bg-black/40 backdrop-blur-md"
        >
          <X className="size-6" />
        </Link>
        <div className="flex flex-1 justify-center">
          <p className="flex h-12 items-center gap-2 rounded-2xl bg-black/40 px-4 text-sm font-semibold backdrop-blur-md">
            <ScanLine className="size-4" /> Scan plate or QR
          </p>
        </div>
        {torch.supported ? (
          <button
            onClick={toggleTorch}
            aria-label="Flashlight"
            aria-pressed={torch.on}
            className={cn(
              "pressable flex size-12 items-center justify-center rounded-2xl backdrop-blur-md",
              torch.on ? "bg-white text-black" : "bg-black/40",
            )}
          >
            {torch.on ? <Zap className="size-5" /> : <ZapOff className="size-5" />}
          </button>
        ) : (
          <span className="size-12" />
        )}
      </div>

      {/* Bottom controls */}
      {!blocked && (
        <div className="absolute inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-3 px-6">
          <AnimatePresence mode="wait">
            {live && !capturing ? (
              <motion.button
                key="live"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                onClick={openTyped}
                className="pressable flex items-center gap-2 rounded-2xl bg-black/55 py-1.5 pr-3 pl-1.5 backdrop-blur-md"
                aria-label={`Reading ${live}. Tap to edit.`}
              >
                <Plate number={live} size="sm" />
                <span className="text-xs text-white/70">tap to fix</span>
              </motion.button>
            ) : (
              <motion.p
                key="status"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-full bg-black/40 px-4 py-1.5 text-center text-sm text-white/85 backdrop-blur-md"
              >
                {status}
              </motion.p>
            )}
          </AnimatePresence>
          <div className="flex h-[76px] items-center gap-6">
            <button
              onClick={() => setSheet({ kind: "confirm", text: "", source: "manual", suggest: [] })}
              aria-label="Type number"
              className="pressable flex size-12 items-center justify-center rounded-2xl bg-black/40 backdrop-blur-md"
            >
              <Keyboard className="size-5" />
            </button>
            <button
              onClick={capture}
              disabled={capturing || cam !== "ready" || (!ocrReady && !aiOn)}
              aria-label="Capture plate"
              className="pressable flex size-[76px] items-center justify-center rounded-full border-4 border-white/90 disabled:opacity-50"
            >
              <span className="flex size-[58px] items-center justify-center rounded-full bg-white text-black">
                {capturing ? <Loader2 className="size-6 animate-spin" /> : <Camera className="size-6" />}
              </span>
            </button>
            <span className="flex size-12 flex-col items-center justify-center gap-1 text-[10px] leading-tight text-white/60">
              {aiOn && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-400" /> AI
                </span>
              )}
              {index ? `${index.length} saved` : ""}
            </span>
          </div>
        </div>
      )}

      {cam === "ask" && (
        <CameraAsk
          onAllow={allowCamera}
          onType={() => setSheet({ kind: "confirm", text: "", source: "manual", suggest: [] })}
        />
      )}

      {blocked && cam !== "ask" && (
        <CameraProblem
          cam={cam}
          onRetry={startCamera}
          onType={() => setSheet({ kind: "confirm", text: "", source: "manual", suggest: [] })}
        />
      )}

      <ResultSheet
        sheet={sheet}
        onClose={closeSheet}
        onLookup={lookup}
        onPick={(p) => openVehicle(p.n, p.d)}
      />
    </div>
  );
}

function Corners() {
  const base = "absolute size-8 border-white";
  return (
    <>
      <span className={cn(base, "top-0 left-0 rounded-tl-3xl border-t-[3px] border-l-[3px]")} />
      <span className={cn(base, "top-0 right-0 rounded-tr-3xl border-t-[3px] border-r-[3px]")} />
      <span className={cn(base, "bottom-0 left-0 rounded-bl-3xl border-b-[3px] border-l-[3px]")} />
      <span className={cn(base, "right-0 bottom-0 rounded-br-3xl border-r-[3px] border-b-[3px]")} />
    </>
  );
}

/** Shown just before Chrome asks for the camera: pick "While using the app" so it is asked only once. */
function CameraAsk({ onAllow, onType }: { onAllow: () => void; onType: () => void }) {
  const [again] = useState(() => {
    try {
      return localStorage.getItem(CAM_OK_KEY) === "1";
    } catch {
      return false;
    }
  });
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-7 text-center">
      <div className="flex size-16 items-center justify-center rounded-3xl bg-white/10">
        <Camera className="size-7" />
      </div>
      <p className="mt-5 text-xl font-semibold">{again ? "Allow the camera for good" : "Turn on the camera"}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-white/75">
        {again
          ? "Last time it was allowed only once, so the phone is asking again. "
          : "The phone will ask once. "}
        Choose this option so it never asks again:
      </p>
      {/* Mock of the phone's own question, with the right answer marked */}
      <div className="mt-4 w-full max-w-xs overflow-hidden rounded-2xl bg-white text-left text-[15px] text-neutral-900 shadow-lg">
        <p className="flex items-center gap-2 rounded-xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[12px] text-white">✓</span>
          While visiting the site / While using the app
        </p>
        <p className="px-4 py-2.5 text-neutral-400 line-through">Only this time</p>
        <p className="px-4 pb-3 text-neutral-400 line-through">Don&apos;t allow</p>
      </div>
      <div className="mt-7 w-full max-w-xs space-y-2">
        <Button size="lg" className="w-full" onClick={onAllow}>
          <Camera /> Turn on camera
        </Button>
        <Button size="lg" variant="ghost" className="w-full text-white hover:bg-white/10" onClick={onType}>
          <Keyboard /> Type the number instead
        </Button>
      </div>
    </div>
  );
}

function CameraProblem({ cam, onRetry, onType }: { cam: Cam; onRetry: () => void; onType: () => void }) {
  const isIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const title =
    cam === "denied" ? "Camera access is off" : cam === "unavailable" ? "No camera available" : "Camera didn't start";
  const text =
    cam === "denied"
      ? isIOS
        ? "Open iPhone Settings → Safari → Camera → Allow. Then come back and tap Try again."
        : "Chrome ⋮ menu → Settings → Site settings → Camera → find this app → Allow. (Installed app: long-press the app icon → App info → Permissions → Camera → Allow.) Then tap Try again."
      : cam === "unavailable"
        ? "This device or browser can't use the camera here. The app needs HTTPS for the camera."
        : "Another app may be using the camera. Close it and try again.";
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
      <div className="flex size-16 items-center justify-center rounded-3xl bg-white/10">
        <CameraOff className="size-7" />
      </div>
      <p className="mt-5 text-xl font-semibold">{title}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-white/70">{text}</p>
      <div className="mt-8 w-full max-w-xs space-y-2">
        {cam !== "unavailable" && (
          <Button size="lg" className="w-full" onClick={onRetry}>
            <RotateCcw /> Try again
          </Button>
        )}
        <Button size="lg" variant="ghost" className="w-full text-white hover:bg-white/10" onClick={onType}>
          <Keyboard /> Type the number instead
        </Button>
      </div>
    </div>
  );
}

function ResultSheet({
  sheet,
  onClose,
  onLookup,
  onPick,
}: {
  sheet: Sheet;
  onClose: () => void;
  onLookup: (n: string) => void;
  onPick: (p: PlateEntry) => void;
}) {
  const [text, setText] = useState("");
  const confirmText = sheet?.kind === "confirm" ? sheet.text : null;
  useEffect(() => {
    if (confirmText !== null) setText(confirmText);
  }, [confirmText]);

  return (
    <Drawer open={!!sheet} onOpenChange={(o) => !o && sheet?.kind !== "looking" && onClose()}>
      <DrawerContent className="text-fg">
        {sheet?.kind === "confirm" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onLookup(text);
            }}
          >
            <DrawerTitle className="text-xl font-semibold">
              {sheet.suggest.length ? "Did you mean?" : sheet.text ? "Is this the number?" : "Enter vehicle number"}
            </DrawerTitle>
            <DrawerDescription className="mt-1 text-sm text-muted">
              {sheet.suggest.length
                ? "Tap the right one, or fix the number below."
                : sheet.source === "ocr"
                  ? "Check it and fix any mistakes."
                  : "Type the number plate to look it up."}
            </DrawerDescription>

            {sheet.suggest.length > 0 && (
              <ul className="mt-4 space-y-2">
                {sheet.suggest.map((p) => (
                  <li key={p.n}>
                    <button
                      type="button"
                      onClick={() => onPick(p)}
                      className="pressable flex w-full items-center gap-3 rounded-2xl border border-border bg-surface-2 p-3 text-left"
                    >
                      <Plate number={p.d} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{p.c}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <Input
              value={text}
              onChange={(e) => setText(e.target.value.toUpperCase())}
              placeholder="WP BAB-1234"
              autoFocus={!sheet.suggest.length}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className="mt-4 h-16 text-center font-mono text-2xl font-bold tracking-wider placeholder:font-sans placeholder:text-lg placeholder:font-normal placeholder:tracking-normal"
            />
            <Button type="submit" size="lg" className="mt-3 w-full" disabled={!text.trim()}>
              <Search /> Look up
            </Button>
            <Button variant="ghost" size="lg" className="mt-1 w-full" onClick={onClose}>
              <RotateCcw /> Scan again
            </Button>
          </form>
        )}

        {sheet?.kind === "looking" && (
          <div className="flex flex-col items-center py-6">
            <DrawerTitle className="sr-only">Opening</DrawerTitle>
            <Plate number={sheet.display} size="lg" />
            <p className="mt-5 flex items-center gap-2 text-[15px] text-muted">
              <Loader2 className="size-4 animate-spin" /> Opening…
            </p>
          </div>
        )}

        {sheet?.kind === "notfound" && (
          <div className="flex flex-col items-center text-center">
            <Plate number={sheet.display} size="lg" />
            <DrawerTitle className="mt-5 text-xl font-semibold">Not registered yet</DrawerTitle>
            <DrawerDescription className="mt-1 text-[15px] text-muted">
              No customer is saved for this number. Check the number on the next screen.
            </DrawerDescription>
            <Link
              href={`/add?number=${encodeURIComponent(sheet.display)}`}
              className={cn(buttonVariants({ size: "lg" }), "mt-6 w-full")}
            >
              <Plus /> Register this vehicle
            </Link>
            <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={onClose}>
              <RotateCcw /> Scan again
            </Button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
