import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "TugasKita — Jasa & Pendampingan Tugas Kuliah",
    template: "%s · TugasKita",
  },
  description:
    "Makalah, PPT, dan pendampingan tugas kuliah. Dikerjakan rapi, terstruktur, dan sesuai arahan dosen. Bayar setelah draf setengah jadi dikirim.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-[#fdfbf3] font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
