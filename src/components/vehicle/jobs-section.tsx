"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ClipboardList, Gauge, History, MessageCircle, PackageCheck, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { createJob, deleteJob, setJobStatus, updateJob } from "@/lib/job-actions";
import { dropJob, putJob, useVehicleJobs } from "@/lib/job-store";
import { STATUS_LABEL, formatRs, readyMessageLink, shortDate, timeAgo, type JobDTO } from "@/lib/job";
import type { VehicleDTO } from "@/lib/vehicle";
import { cn, haptic } from "@/lib/utils";

type Sheet = { kind: "new" } | { kind: "edit"; job: JobDTO } | { kind: "ready"; job: JobDTO } | null;

const offline = () => typeof navigator !== "undefined" && !navigator.onLine;

/** Bike page: the job in the shop now (with Ready / WhatsApp / Delivered) and the service history. */
export function JobsSection({ v, shopName }: { v: VehicleDTO; shopName?: string }) {
  const jobs = useVehicleJobs(v.vehicleNumber);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const open = (jobs ?? []).filter((j) => j.status !== "DONE");
  const history = (jobs ?? []).filter((j) => j.status === "DONE");
  const total = history.reduce((s, j) => s + (j.amount ?? 0), 0);

  const handOver = async (job: JobDTO) => {
    if (offline()) return toast.error("Needs internet");
    haptic(15);
    setBusy(job.id);
    const r = await setJobStatus(job.id, "DONE");
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    putJob(r.job);
    toast.success(`${v.displayNumber} handed over`);
  };

  return (
    <section className="mt-5">
      {open.map((job) => (
        <div
          key={job.id}
          className={cn(
            "mb-3 rounded-3xl border p-4 shadow-soft",
            job.status === "READY" ? "border-emerald-500/40 bg-emerald-500/8" : "border-amber-500/40 bg-amber-500/8",
          )}
        >
          <div className="flex items-center gap-2">
            <StatusChip status={job.status} />
            <span className="text-[13px] text-muted">
              {job.status === "READY" && job.readyAt ? `ready ${timeAgo(job.readyAt)}` : `came in ${timeAgo(job.createdAt)}`}
            </span>
            <button
              type="button"
              onClick={() => setSheet({ kind: "edit", job })}
              aria-label="Edit job"
              className="pressable -mr-1 ml-auto flex size-10 items-center justify-center rounded-full text-muted"
            >
              <Pencil className="size-[18px]" />
            </button>
          </div>
          <p className="mt-1 text-[17px] leading-snug font-medium whitespace-pre-wrap">{job.work}</p>
          <JobFacts job={job} />

          {job.status === "IN_SHOP" ? (
            <Button size="lg" className="mt-4 w-full" onClick={() => setSheet({ kind: "ready", job })}>
              <CheckCircle2 /> Work done — mark ready
            </Button>
          ) : (
            <div className="mt-4 grid gap-2">
              <a
                href={readyMessageLink({
                  phone: v.phone,
                  displayNumber: v.displayNumber,
                  customerName: v.customerName,
                  shopName,
                  amount: job.amount,
                })}
                target="_blank"
                rel="noreferrer"
                onClick={() => haptic()}
                className="pressable flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-base font-semibold text-[#06210f]"
              >
                <MessageCircle className="size-5" /> Tell customer on WhatsApp
              </a>
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={busy === job.id}
                onClick={() => handOver(job)}
              >
                <PackageCheck /> Handed over to customer
              </Button>
            </div>
          )}
        </div>
      ))}

      {open.length === 0 && (
        <Button size="lg" variant="secondary" className="w-full" onClick={() => setSheet({ kind: "new" })}>
          <Wrench /> Bike came in — new job
        </Button>
      )}

      {/* Service history */}
      <div className="mt-6 flex items-center justify-between px-1">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-muted uppercase">
          <History className="size-4" /> Service history{history.length ? ` · ${history.length}` : ""}
        </h2>
        {total > 0 && <span className="text-[13px] font-semibold text-muted">{formatRs(total)}</span>}
      </div>
      {jobs === null ? (
        <div className="mt-2 h-16 animate-pulse rounded-2xl bg-surface-2" />
      ) : history.length === 0 ? (
        <p className="mt-2 rounded-2xl border border-dashed border-border px-4 py-5 text-center text-[14px] text-muted">
          No services yet. Past work will show here.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface shadow-soft">
          {history.map((job) => (
            <li key={job.id}>
              <button
                type="button"
                onClick={() => setSheet({ kind: "edit", job })}
                className="pressable flex w-full items-start gap-3 px-4 py-3.5 text-left"
              >
                <ClipboardList className="mt-0.5 size-5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-semibold text-muted">{shortDate(job.doneAt ?? job.createdAt)}</span>
                    {job.amount != null && <span className="text-[15px] font-semibold tabular-nums">{formatRs(job.amount)}</span>}
                  </span>
                  <span className="mt-0.5 line-clamp-3 block text-[15px] whitespace-pre-wrap">{job.work}</span>
                  {job.km != null && (
                    <span className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
                      <Gauge className="size-3.5" /> {job.km.toLocaleString("en-LK")} km
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <JobSheet sheet={sheet} vehicleNumber={v.vehicleNumber} displayNumber={v.displayNumber} onClose={() => setSheet(null)} />
    </section>
  );
}

export function StatusChip({ status }: { status: JobDTO["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold",
        status === "READY"
          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
          : status === "IN_SHOP"
            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
            : "bg-surface-2 text-muted",
      )}
    >
      {status === "READY" ? <CheckCircle2 className="size-3.5" /> : status === "IN_SHOP" ? <Wrench className="size-3.5" /> : null}
      {STATUS_LABEL[status]}
    </span>
  );
}

function JobFacts({ job }: { job: JobDTO }) {
  if (job.km == null && job.amount == null) return null;
  return (
    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted">
      {job.km != null && (
        <span className="flex items-center gap-1">
          <Gauge className="size-4" /> {job.km.toLocaleString("en-LK")} km
        </span>
      )}
      {job.amount != null && <span className="font-semibold text-fg">{formatRs(job.amount)}</span>}
    </p>
  );
}

/** New job / edit job / mark ready, in one bottom sheet. */
function JobSheet({
  sheet,
  vehicleNumber,
  displayNumber,
  onClose,
}: {
  sheet: Sheet;
  vehicleNumber: string;
  displayNumber: string;
  onClose: () => void;
}) {
  return (
    <Drawer open={!!sheet} onOpenChange={(o) => !o && onClose()} repositionInputs={false}>
      <DrawerContent className="max-h-[92dvh]">
        {sheet && (
          <JobForm
            key={sheet.kind === "new" ? "new" : `${sheet.kind}-${sheet.job.id}`}
            sheet={sheet}
            vehicleNumber={vehicleNumber}
            displayNumber={displayNumber}
            onClose={onClose}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function JobForm({
  sheet,
  vehicleNumber,
  displayNumber,
  onClose,
}: {
  sheet: NonNullable<Sheet>;
  vehicleNumber: string;
  displayNumber: string;
  onClose: () => void;
}) {
  const job = sheet.kind === "new" ? null : sheet.job;
  const [work, setWork] = useState(job?.work ?? "");
  const [km, setKm] = useState(job?.km != null ? String(job.km) : "");
  const [amount, setAmount] = useState(job?.amount != null ? String(job.amount) : "");
  const [error, setError] = useState<{ field?: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ready = sheet.kind === "ready";

  const save = async () => {
    if (offline()) return setError({ text: "Needs internet to save a job." });
    haptic(15);
    setSaving(true);
    setError(null);
    const r =
      sheet.kind === "new"
        ? await createJob(vehicleNumber, { work, km, amount })
        : sheet.kind === "ready"
          ? await setJobStatus(sheet.job.id, "READY", amount)
          : await updateJob(sheet.job.id, { work, km, amount });
    setSaving(false);
    if (!r.ok) return setError({ field: r.field, text: r.error });
    putJob(r.job);
    toast.success(sheet.kind === "new" ? `${displayNumber} is in the shop` : ready ? `${displayNumber} is ready` : "Saved");
    onClose();
  };

  const remove = async () => {
    if (!job) return;
    if (offline()) return setError({ text: "Needs internet to delete." });
    haptic(20);
    setSaving(true);
    const r = await deleteJob(job.id);
    setSaving(false);
    if (!r.ok) return setError({ text: r.error ?? "Couldn't delete" });
    dropJob(job);
    toast.success("Job deleted");
    onClose();
  };

  const title = sheet.kind === "new" ? "New job" : ready ? "Mark ready" : "Edit job";
  const desc =
    sheet.kind === "new"
      ? `${displayNumber} came in. What needs doing?`
      : ready
        ? "Add the bill amount, then tell the customer."
        : displayNumber;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex min-h-0 flex-col"
    >
      <DrawerTitle className="text-xl font-semibold">{title}</DrawerTitle>
      <DrawerDescription className="mt-0.5 text-[15px] text-muted">{desc}</DrawerDescription>

      <div className="-mx-1 mt-4 min-h-0 space-y-4 overflow-y-auto px-1 pb-1">
        {!ready && (
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium">Work / complaint</span>
            <textarea
              value={work}
              onChange={(e) => setWork(e.target.value)}
              placeholder="e.g. Full service, oil change, brake pads"
              rows={3}
              maxLength={500}
              autoFocus={sheet.kind === "new"}
              aria-invalid={error?.field === "work"}
              className="w-full resize-none rounded-2xl border border-border bg-surface px-4 py-3 text-[17px] shadow-soft outline-none placeholder:text-muted/70 focus:border-accent aria-[invalid=true]:border-danger"
            />
          </label>
        )}
        <div className={cn("grid gap-3", ready ? "grid-cols-1" : "grid-cols-2")}>
          {!ready && (
            <label className="block">
              <span className="mb-1.5 block text-[14px] font-medium">Km reading</span>
              <Input
                value={km}
                onChange={(e) => setKm(e.target.value)}
                inputMode="numeric"
                placeholder="Optional"
                aria-invalid={error?.field === "km"}
              />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium">Bill (Rs.)</span>
            <Input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="numeric"
              placeholder={ready ? "e.g. 3500" : "Optional"}
              autoFocus={ready}
              aria-invalid={error?.field === "amount"}
            />
          </label>
        </div>
        {error && <p className="text-[14px] font-medium text-danger">{error.text}</p>}
      </div>

      <Button type="submit" size="lg" className="mt-5 w-full" disabled={saving}>
        {ready ? <CheckCircle2 /> : <Plus />}
        {sheet.kind === "new" ? "Add to shop" : ready ? "Mark ready" : "Save"}
      </Button>

      {job && !ready && (
        <>
          {job.status !== "IN_SHOP" && (
            <Button
              variant="ghost"
              className="mt-2 w-full"
              disabled={saving}
              onClick={async () => {
                if (offline()) return setError({ text: "Needs internet." });
                setSaving(true);
                const r = await setJobStatus(job.id, "IN_SHOP");
                setSaving(false);
                if (!r.ok) return setError({ text: r.error });
                putJob(r.job);
                onClose();
              }}
            >
              <Wrench /> Back to working
            </Button>
          )}
          {confirmDelete ? (
            <Button variant="danger" className="mt-2 w-full" disabled={saving} onClick={remove}>
              <Trash2 /> Yes, delete this job
            </Button>
          ) : (
            <Button variant="ghost" className="mt-2 w-full text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete job
            </Button>
          )}
        </>
      )}
    </form>
  );
}
