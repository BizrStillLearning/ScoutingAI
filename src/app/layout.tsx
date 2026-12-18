import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScoutingAI: Cari dan Analisis Pemain La Liga",
  description:
    "Bantu pemandu bakat menemukan pemain La Liga sesuai kebutuhan, dilengkapi lab statistik dari data Understat.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-page text-slate-800 font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
