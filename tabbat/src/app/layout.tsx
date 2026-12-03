import type { Metadata, Viewport } from "next";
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
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#05070d" },
  ],
};

// Applies saved display preferences before first paint (no flash).
const prefs = `try{var d=document.documentElement,p=JSON.parse(localStorage.getItem("tabbat.display")||"{}");if(p.theme&&p.theme!=="system")d.dataset.theme=p.theme;if(p.text)d.dataset.text=p.text;if(p.contrast)d.dataset.contrast=p.contrast;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" />
        <script dangerouslySetInnerHTML={{ __html: prefs }} />
      </head>
      <body>
        <a className="skip-link" href="#content">Skip to content</a>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
