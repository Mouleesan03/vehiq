"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CameraOff, Keyboard, Loader2, Plus, QrCode, RotateCcw, ScanText, Search, X, Zap, ZapOff } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Plate } from "@/components/vehicle/plate";
import { getOcrWorker, guessPlate, preprocess } from "@/lib/plate-ocr";
import { cn, haptic } from "@/lib/utils";
import { normalizeVehicleNumber, VEHICLE_NUMBER_RE, vehicleNumberFromQr } from "@/lib/vehicle";

type Mode = "qr" | "plate";
type Cam = "starting" | "ready" | "denied" | "unavailable" | "error";
type Sheet =
  | { kind: "confirm"; text: string; source: "ocr" | "manual" }
  | { kind: "looking"; display: string }
  | { kind: "notfound"; display: string }
  | null;

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type QrReader = { decodeFromCanvas: (c: HTMLCanvasElement) => { getText: () => string } };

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
  const [mode, setMode] = useState<Mode>("qr");
  const [cam, setCam] = useState<Cam>("starting");
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({ supported: false, on: false });
  const [sheet, setSheet] = useState<Sheet>(null);
  const [reading, setReading] = useState(false);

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
      const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
      setTorch({ supported: !!caps.torch, on: false });
      setCam("ready");
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setCam("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setCam("unavailable");
      else setCam("error");
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    const onVis = () => (document.hidden ? stopCamera() : startCamera());
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      stopCamera();
    };
  }, [startCamera, stopCamera]);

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

  // ── Look-up ───────────────────────────────────────────────────────
  const lookup = useCallback(
    async (input: string) => {
      const n = normalizeVehicleNumber(input);
      const display = input.trim().toUpperCase() || n;
      if (!VEHICLE_NUMBER_RE.test(n)) {
        toast.error("That doesn't look like a vehicle number");
        return;
      }
      setSheet({ kind: "looking", display });
      try {
        const res = await fetch(`/api/vehicles/${encodeURIComponent(n)}`, { cache: "no-store" });
        if (res.status === 401) {
          window.location.href = "/login?next=/scan";
          return;
        }
        if (res.ok) {
          haptic(15);
          router.push(`/v/${encodeURIComponent(n)}`);
          return;
        }
        if (res.status === 404) {
          haptic(25);
          setSheet({ kind: "notfound", display });
          return;
        }
        throw new Error();
      } catch {
        toast.error(navigator.onLine ? "Couldn't check. Try again." : "You're offline");
        setSheet({ kind: "confirm", text: display, source: "manual" });
      }
    },
    [router],
  );

  // ── QR loop ───────────────────────────────────────────────────────
  useEffect(() => {
    if (cam !== "ready" || mode !== "qr" || sheet) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let detector: Detector | null = null;
    let reader: QrReader | null = null;

    const setup = async () => {
      const BD = (window as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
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
      if (v && v.readyState >= 2 && v.videoWidth) {
        const side = Math.min(v.videoWidth, v.videoHeight) * 0.8;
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
          /* nothing found in this frame */
        }
        if (stopped) return;
        if (text) {
          const n = vehicleNumberFromQr(text);
          if (n) {
            haptic(15);
            lookup(n);
            return;
          }
          toast.error("That QR code isn't a vehicle sticker");
          timer = setTimeout(tick, 1800);
          return;
        }
      }
      timer = setTimeout(tick, 120);
    };

    setup().then(tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [cam, mode, sheet, lookup]);

  // Warm up OCR as soon as plate mode is chosen.
  useEffect(() => {
    if (mode === "plate") getOcrWorker().catch(() => {});
  }, [mode]);

  // ── Plate capture ─────────────────────────────────────────────────
  const capturePlate = async () => {
    const v = videoRef.current;
    const g = guideRef.current;
    if (!v || !g || !v.videoWidth || reading) return;
    haptic(12);
    setReading(true);
    try {
      const vr = v.getBoundingClientRect();
      const gr = g.getBoundingClientRect();
      // Map the on-screen guide to video pixels (video uses object-fit: cover).
      const scale = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
      const ox = vr.left + (vr.width - v.videoWidth * scale) / 2;
      const oy = vr.top + (vr.height - v.videoHeight * scale) / 2;
      const sx = Math.max(0, (gr.left - ox) / scale);
      const sy = Math.max(0, (gr.top - oy) / scale);
      const sw = Math.min(v.videoWidth - sx, gr.width / scale);
      const sh = Math.min(v.videoHeight - sy, gr.height / scale);
      const c = document.createElement("canvas");
      c.width = Math.round(sw);
      c.height = Math.round(sh);
      c.getContext("2d")!.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
      v.pause();

      const worker = await getOcrWorker();
      const { data } = await worker.recognize(preprocess(c));
      const guess = guessPlate(data.text);
      if (!guess) toast("Couldn't read it clearly — type the number");
      setSheet({ kind: "confirm", text: guess, source: "ocr" });
    } catch {
      toast.error(navigator.onLine ? "Plate reader failed. Type the number instead." : "Plate reading needs internet the first time.");
      setSheet({ kind: "confirm", text: "", source: "manual" });
    } finally {
      setReading(false);
      v.play().catch(() => {});
    }
  };

  const closeSheet = () => setSheet(null);

  // ── Render ────────────────────────────────────────────────────────
  const blocked = cam === "denied" || cam === "unavailable" || cam === "error";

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
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] bottom-[calc(11rem+env(safe-area-inset-bottom))] flex items-center justify-center">
          <motion.div
            ref={guideRef}
            layout
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className={cn(
              "relative rounded-3xl shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]",
              mode === "qr" ? "aspect-square w-[min(68vw,280px)]" : "aspect-[2/1] w-[min(86vw,380px)]",
            )}
          >
            <Corners />
            {mode === "qr" && cam === "ready" && !sheet && (
              <span className="absolute inset-x-4 h-0.5 animate-[scan-line_2.4s_ease-in-out_infinite] rounded-full bg-accent shadow-[0_0_16px_var(--accent)]" />
            )}
            {reading && (
              <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-black/40 backdrop-blur-[2px]">
                <Loader2 className="size-8 animate-spin" />
              </div>
            )}
          </motion.div>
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
          <div className="relative flex rounded-2xl bg-black/40 p-1 backdrop-blur-md">
            {(["qr", "plate"] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  haptic();
                  setMode(m);
                }}
                aria-pressed={mode === m}
                className="pressable relative flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold"
              >
                {mode === m && (
                  <motion.span
                    layoutId="scan-mode"
                    className="absolute inset-0 rounded-xl bg-white/20"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  />
                )}
                {m === "qr" ? <QrCode className="relative size-4" /> : <ScanText className="relative size-4" />}
                <span className="relative">{m === "qr" ? "QR code" : "Read plate"}</span>
              </button>
            ))}
          </div>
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
        <div className="absolute inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-4 px-6">
          <p className="rounded-full bg-black/40 px-4 py-1.5 text-center text-sm text-white/85 backdrop-blur-md">
            {cam === "starting"
              ? "Starting camera…"
              : mode === "qr"
                ? "Point at the QR sticker"
                : reading
                  ? "Reading plate…"
                  : "Fit the number plate in the frame"}
          </p>
          <div className="flex h-[76px] items-center gap-6">
            <button
              onClick={() => setSheet({ kind: "confirm", text: "", source: "manual" })}
              aria-label="Type number"
              className="pressable flex size-12 items-center justify-center rounded-2xl bg-black/40 backdrop-blur-md"
            >
              <Keyboard className="size-5" />
            </button>
            <AnimatePresence>
              {mode === "plate" && (
                <motion.button
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  onClick={capturePlate}
                  disabled={reading || cam !== "ready"}
                  aria-label="Capture plate"
                  className="pressable flex size-[76px] items-center justify-center rounded-full border-4 border-white/90 disabled:opacity-50"
                >
                  <span className="size-[58px] rounded-full bg-white" />
                </motion.button>
              )}
            </AnimatePresence>
            {mode === "plate" && <span className="size-12" />}
          </div>
        </div>
      )}

      {blocked && <CameraProblem cam={cam} onRetry={startCamera} onType={() => setSheet({ kind: "confirm", text: "", source: "manual" })} />}

      <ResultSheet sheet={sheet} onClose={closeSheet} onLookup={lookup} onRetake={closeSheet} />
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

function CameraProblem({ cam, onRetry, onType }: { cam: Cam; onRetry: () => void; onType: () => void }) {
  const isIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const title =
    cam === "denied" ? "Camera access is off" : cam === "unavailable" ? "No camera available" : "Camera didn't start";
  const text =
    cam === "denied"
      ? isIOS
        ? "Open iPhone Settings → Safari → Camera → Allow. Then come back and tap Try again."
        : "Tap the ⓘ or lock icon next to the address (or Settings → Site settings → Camera) and allow the camera, then tap Try again."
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
  onRetake,
}: {
  sheet: Sheet;
  onClose: () => void;
  onLookup: (n: string) => void;
  onRetake: () => void;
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
              {sheet.source === "ocr" && sheet.text ? "Is this the number?" : "Enter vehicle number"}
            </DrawerTitle>
            <DrawerDescription className="mt-1 text-sm text-muted">
              {sheet.source === "ocr" ? "Check it and fix any mistakes." : "Type the number plate to look it up."}
            </DrawerDescription>
            <Input
              value={text}
              onChange={(e) => setText(e.target.value.toUpperCase())}
              placeholder="WP BAB-1234"
              autoFocus
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              className="mt-5 h-16 text-center font-mono text-2xl font-bold tracking-wider placeholder:font-sans placeholder:text-lg placeholder:font-normal placeholder:tracking-normal"
            />
            <Button type="submit" size="lg" className="mt-4 w-full" disabled={!text.trim()}>
              <Search /> Look up
            </Button>
            <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={onRetake}>
              {sheet.source === "ocr" ? (
                <>
                  <RotateCcw /> Retake
                </>
              ) : (
                "Cancel"
              )}
            </Button>
          </form>
        )}

        {sheet?.kind === "looking" && (
          <div className="flex flex-col items-center py-6">
            <DrawerTitle className="sr-only">Looking up</DrawerTitle>
            <Plate number={sheet.display} size="lg" />
            <p className="mt-5 flex items-center gap-2 text-[15px] text-muted">
              <Loader2 className="size-4 animate-spin" /> Looking up…
            </p>
          </div>
        )}

        {sheet?.kind === "notfound" && (
          <div className="flex flex-col items-center text-center">
            <Plate number={sheet.display} size="lg" />
            <DrawerTitle className="mt-5 text-xl font-semibold">Not registered yet</DrawerTitle>
            <DrawerDescription className="mt-1 text-[15px] text-muted">
              No customer is saved for this number.
            </DrawerDescription>
            <Link
              href={`/add?number=${encodeURIComponent(sheet.display)}`}
              className={cn(buttonVariants({ size: "lg" }), "mt-6 w-full")}
            >
              <Plus /> Register this vehicle
            </Link>
            <Button variant="ghost" size="lg" className="mt-2 w-full" onClick={onClose}>
              Scan again
            </Button>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
