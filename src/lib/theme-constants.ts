// Shared by the server layout (inline script) and the client theme store.
export const THEME_KEY = "vehiq:theme";
export const THEME_COLORS = { light: "#f5f6f8", dark: "#07080b" } as const;

/**
 * Inline script for <head>: applies the saved theme before first paint (no flash).
 * Keep in sync with apply() above.
 */
export const themeScript = `(function(){try{var p=localStorage.getItem("${THEME_KEY}");if(p!=="light"&&p!=="dark")return;document.documentElement.setAttribute("data-theme",p);var c=p==="dark"?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";document.addEventListener("DOMContentLoaded",function(){document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c)})})}catch(e){}})();`;
