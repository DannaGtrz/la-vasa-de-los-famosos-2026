import type { Metadata, Viewport } from "next";
import { Montserrat, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "LA VASA DE LOS FAMOSOS 2026 — Votaciones en Vivo",
  description:
    "Sistema oficial de votaciones en vivo mediante código QR para LA VASA DE LOS FAMOSOS 2026.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#04081A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${montserrat.variable} ${jakarta.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#04081A] text-white font-sans selection:bg-cyan-400/35 selection:text-cyan-50">
        {children}
      </body>
    </html>
  );
}
