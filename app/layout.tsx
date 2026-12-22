import type { Metadata, Viewport } from "next";
import { Bebas_Neue, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { AuthProvider } from "@/components/providers/AuthProvider";
import "./globals.css";

const displayFont = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "JALDRISHTI — Traditional Water Body Intelligence & Recharge MRV",
  description:
    "India-first AI + geospatial intelligence platform for traditional water body restoration, ranked by groundwater recharge impact per rupee with Sentinel-2 MRV verification.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#04151B",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${sansFont.variable} ${monoFont.variable}`}
    >
      <body className="font-sans bg-abyss text-inkLight antialiased selection:bg-cyanEnergy/30 selection:text-inkLight">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
