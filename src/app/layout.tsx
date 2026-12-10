import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { themeScript } from "@/components/layout/theme-toggle";
import { AmbientBackground } from "@/components/layout/ambient-background";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ChoiceFTM", template: "%s · ChoiceFTM" },
  description: "Digitale Verwaltungsplattform für schulische Wahlmodule",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceef3" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0d10" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AmbientBackground />
        {children}
      </body>
    </html>
  );
}
