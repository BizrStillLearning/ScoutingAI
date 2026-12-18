import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScoutingAI — Analitik Statistik & Pemodelan Prediktif La Liga",
  description:
    "Platform analitik statistik real-time, probabilitas, distribusi, dan machine learning Gaussian Naive Bayes untuk dataset pemain La Liga (Understat).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#0B0F17] text-slate-200 font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
