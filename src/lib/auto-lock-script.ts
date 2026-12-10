// Shared constants + the pre-paint lock check (used by server layouts as an inline script).
export const SKEW_KEY = "vehiq:skew";

/**
 * Runs before the page paints. If the last server-confirmed activity is older than the
 * idle limit (or there is no session stamp at all), go to the PIN screen. This also
 * covers pages the service worker serves from cache while offline.
 */
export function autoLockScript(idleMs: number): string {
  return `(function(){try{var I=${idleMs};if(!I)return;var m=document.cookie.match(/(?:^|; )vehiq_active=(\\d+)/);var s=m?+m[1]:0;var k=+(localStorage.getItem("${SKEW_KEY}")||0);var n=Date.now()+k;if(!s||(I<0?new Date(s).toDateString()!==new Date(n).toDateString():n-s>I)){document.documentElement.style.visibility="hidden";location.replace("/login?locked="+(s?1:0)+"&next="+encodeURIComponent(location.pathname+location.search))}}catch(e){}})();`;
}

/** Client-side check used by the offline page and the AutoLock component. */
export function isLockedNow(idleMs: number): boolean {
  if (!idleMs) return false;
  try {
    const m = document.cookie.match(/(?:^|; )vehiq_active=(\d+)/);
    const seen = m ? Number(m[1]) : 0;
    const skew = Number(localStorage.getItem(SKEW_KEY) || 0);
    const now = Date.now() + skew;
    if (!seen) return true;
    // Negative = daily mode: locked once the date has changed since sign-in.
    if (idleMs < 0) return new Date(seen).toDateString() !== new Date(now).toDateString();
    return now - seen > idleMs;
  } catch {
    return true;
  }
}
