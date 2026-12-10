import type { MetadataRoute } from "next";
import { config } from "@/lib/config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: config.appName,
    short_name: config.appName,
    description: `${config.shopName} — vehicle & customer lookup`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#07080b",
    theme_color: "#07080b",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png?v=brand1", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png?v=brand1", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png?v=brand1", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png?v=brand1", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Scan", url: "/scan", icons: [{ src: "/icons/icon-192.png?v=brand1", sizes: "192x192" }] },
      { name: "Add vehicle", url: "/add", icons: [{ src: "/icons/icon-192.png?v=brand1", sizes: "192x192" }] },
    ],
  };
}
