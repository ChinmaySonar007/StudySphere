import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import ThemeProvider from "@/components/providers/ThemeProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "StudySphere AI — Grounded Research & Study Studio",
  description:
    "Your personal AI study hub. Grounded in your sources, verified with inline citations, and built for instant revision.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="font-sans antialiased bg-[#f9fafb] text-slate-900 dark:bg-[#131314] dark:text-zinc-100">
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
        />

        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
