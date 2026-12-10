"use client";

import { useEffect } from "react";
import { autoBackup } from "@/lib/phone-backup";

/** Keeps a daily copy of all records on this phone, a few seconds after the app opens. */
export function AutoBackup() {
  useEffect(() => {
    const t = setTimeout(() => void autoBackup(), 4000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
