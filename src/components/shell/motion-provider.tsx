"use client";

import { useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";

/** Turns off framer-motion animations on phones tagged "lowend" (see the device script in the root layout). */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [reduce, setReduce] = useState<"user" | "always">("user");
  useEffect(() => {
    if (document.documentElement.classList.contains("lowend")) setReduce("always");
  }, []);
  return <MotionConfig reducedMotion={reduce}>{children}</MotionConfig>;
}
