"use client";

import { useEffect, useState } from "react";

function editableFocused() {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
}

/**
 * Detects the on-screen keyboard.
 * `inset` = px the keyboard covers at the bottom of the layout viewport
 * (iOS Safari; Android Chrome with resizes-content shrinks the layout instead, so inset ≈ 0).
 */
export function useKeyboard() {
  const [state, setState] = useState({ open: false, inset: 0 });

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let maxH = Math.max(window.innerHeight, vv.height);
    let lastW = window.innerWidth;

    const update = () => {
      if (window.innerWidth !== lastW) {
        lastW = window.innerWidth;
        maxH = Math.max(window.innerHeight, vv.height);
      }
      maxH = Math.max(maxH, window.innerHeight);
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const shrunk = vv.height < maxH * 0.82;
      const open = editableFocused() && shrunk;
      setState((s) => (s.open === open && s.inset === inset ? s : { open, inset: open ? inset : 0 }));
    };

    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("focusin", update);
    window.addEventListener("focusout", () => setTimeout(update, 60));
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("focusin", update);
    };
  }, []);

  return state;
}
