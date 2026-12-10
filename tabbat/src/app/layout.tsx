import type { Metadata, Viewport } from "next";
import "@/styles/fonts.css";
import "./globals.css";
import "@/styles/phone.css";
import "@/styles/social.css";
import "@/styles/registry.css";
import "@/styles/dashboard.css";
import "@/styles/ai.css";
import "@/styles/monitor.css";
import "@/styles/check.css";
import "@/styles/review.css";
import "@/styles/issuer.css";
import "@/styles/home.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: { default: "Tabbat", template: "%s · Tabbat" },
  description: "Check, in seconds and in your own language, whether an election message really came from INEC or whoever it claims to be from.",
  applicationName: "Tabbat",
  appleWebApp: { capable: true, title: "Tabbat", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
  ],
};

// Applies saved display preferences before first paint (no flash).
// Inside the Android app ("TabbatApp/<theme>" in the user agent) the app's own navigation and theme are used.
const prefs = `try{var d=document.documentElement,p=JSON.parse(localStorage.getItem("tabbat.display")||"{}");if(p.theme&&p.theme!=="system")d.dataset.theme=p.theme;if(p.text)d.dataset.text=p.text;if(p.contrast)d.dataset.contrast=p.contrast;var u=navigator.userAgent,k=u.indexOf("TabbatApp/");if(k>=0){d.dataset.embed="1";var t=u.slice(k+10).split(" ")[0];if(t==="light"||t==="dark")d.dataset.theme=t;}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/space-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: prefs }} />
      </head>
      <body>
        <a className="skip-link" href="#content">Skip to content</a>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
