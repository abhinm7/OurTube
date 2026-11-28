import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

const appleSans = Plus_Jakarta_Sans({
  variable: "--font-apple-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GouthamFlix",
  description: "Watch uploaded videos and vertical reels on GouthamFlix.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${appleSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <body className="min-h-full bg-[#050706] font-sans text-zinc-100 flex flex-col">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
