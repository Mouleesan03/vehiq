import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { config } from "@/lib/config";
import { Toaster } from "@/components/ui/toaster";
import { THEME_COLORS, themeScript } from "@/lib/theme-constants";
import "./globals.css";

const deviceScript = `(function(){try{var d=document.documentElement,n=navigator;if(/Android/i.test(n.userAgent))d.classList.add("android");var m=n.deviceMemory,c=n.hardwareConcurrency;if((m&&m<=4)||(c&&c<=4)||matchMedia("(prefers-reduced-motion: reduce)").matches)d.classList.add("lowend")}catch(e){}})()`;

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export function generateMetadata(): Metadata {
  return {
    title: { default: config.appName, template: `%s · ${config.appName}` },
    description: `${config.shopName} — vehicle & customer lookup`,
    applicationName: config.appName,
    appleWebApp: {
      capable: true,
      title: config.appName,
      statusBarStyle: "black-translucent",
    },
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: "/favicon.ico?v=brand1", sizes: "16x16 32x32 48x48" },
        { url: "/icons/favicon-32.png?v=brand1", sizes: "32x32", type: "image/png" },
        { url: "/icons/icon-192.png?v=brand1", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/apple-touch-icon.png?v=brand1", sizes: "180x180" }],
    },
    // Next 15 only emits "mobile-web-app-capable"; iOS needs the apple- one to open full-screen.
    other: { "apple-mobile-web-app-capable": "yes" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      style={{ "--accent": config.accentColor, "--accent-fg": config.accentForeground } as React.CSSProperties}
      suppressHydrationWarning
    >
      <head>
        {/* Apply the owner's Light/Dark choice before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Tag Android and low-memory phones before first paint, so CSS can drop costly effects. */}
        <script dangerouslySetInnerHTML={{ __html: deviceScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
