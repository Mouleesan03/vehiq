"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { DatabaseBackup, Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { downloadBackup, refreshPhoneBackup, usePhoneBackup } from "@/lib/phone-backup";
import { refreshIndex } from "@/lib/vehicle-index";
import { refreshOpenJobs } from "@/lib/job-store";
import type { Backup } from "@/lib/backup";
import { haptic } from "@/lib/utils";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const sizeText = (b: Backup) => `${count(b.vehicles.length, "bike")}, ${count(b.jobs.length, "job")}`;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Report page: the backup kept on this phone, save it as a file, or restore from a file. */
export function BackupCard() {
  const { backup, loaded } = usePhoneBackup();
  const [saving, setSaving] = useState(false);
  const [restore, setRestore] = useState<Backup | null>(null);
  const [restoring, setRestoring] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    haptic();
    setSaving(true);
    let b: Backup | null = null;
    try {
      b = await refreshPhoneBackup(); // newest copy when online
    } catch {}
    b ??= backup; // offline: the copy already on the phone
    setSaving(false);
    if (!b) return toast.error("No backup yet. Connect to the internet once and try again.");
    downloadBackup(b);
    toast.success("Backup saved to Downloads", {
      description: sizeText(b),
    });
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as Backup;
      if (data?.app !== "vehiq" || !Array.isArray(data.vehicles) || !Array.isArray(data.jobs)) throw new Error();
      setRestore(data);
    } catch {
      toast.error("This is not a Vehiq backup file.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const doRestore = async () => {
    if (!restore) return;
    if (!navigator.onLine) return toast.error("Needs internet to restore.");
    haptic(20);
    setRestoring(true);
    try {
      const r = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(restore),
      });
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      setRestore(null);
      void refreshIndex(true);
      void refreshOpenJobs();
      void refreshPhoneBackup();
      toast.success("Restore finished", {
        description: `Added ${count(res.addedVehicles, "bike")} and ${count(res.addedJobs, "job")}. Existing records were kept as they were.`,
      });
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Couldn't restore. Try again.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section className="mt-6 rounded-3xl border border-border bg-surface p-4 shadow-soft">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
          <DatabaseBackup className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold">Backup</p>
          <p className="text-[13px] leading-snug text-muted">
            {!loaded
              ? "Checking…"
              : backup
                ? `Copy on this phone: ${when(backup.createdAt)} · ${sizeText(backup)}`
                : "A copy is kept on this phone automatically every day."}
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="primary" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Download />} Save file
        </Button>
        <Button variant="outline" onClick={() => fileRef.current?.click()}>
          <Upload /> Restore
        </Button>
      </div>
      <p className="mt-2.5 text-[12px] leading-snug text-muted">
        “Save file” puts all bikes and service history in the phone&apos;s Downloads. Keep it in Google Drive or
        WhatsApp to yourself for extra safety.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />

      <Drawer open={!!restore} onOpenChange={(o) => !o && !restoring && setRestore(null)}>
        <DrawerContent>
          <DrawerTitle className="text-xl font-semibold">Restore this backup?</DrawerTitle>
          <DrawerDescription className="mt-1 text-[15px] text-muted">
            {restore &&
              `Saved ${when(restore.createdAt)} · ${sizeText(restore)}.`}{" "}
            Only missing bikes and jobs are added back. Nothing already saved is changed or deleted.
          </DrawerDescription>
          <Button size="lg" className="mt-6 w-full" onClick={doRestore} disabled={restoring}>
            {restoring ? <Loader2 className="animate-spin" /> : <Upload />} Restore
          </Button>
          <Button variant="ghost" size="lg" className="mt-2 w-full" disabled={restoring} onClick={() => setRestore(null)}>
            Cancel
          </Button>
        </DrawerContent>
      </Drawer>
    </section>
  );
}
