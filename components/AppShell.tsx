"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { OurTubeLogo } from "@/components/OurTubeLogo";

function TopNav() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isWatch = pathname.startsWith("/watch");

  if (isAdmin) return null;

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-emerald-500/15 bg-[#050706]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center transition-transform hover:scale-[1.03] focus:outline-none"
        >
          <OurTubeLogo />
        </Link>

        {isWatch && (
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/20"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-3.5 w-3.5"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 19.5 8.25 12l7.5-7.5"
              />
            </svg>
            Back to Feed
          </Link>
        )}
      </div>
    </header>
  );
}

function BottomNav() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const isWatch = pathname.startsWith("/watch");
  const isReels = pathname.startsWith("/reels");
  const isProfile = pathname.startsWith("/profile");
  const isFeed = pathname === "/";

  if (isAdmin || isWatch) return null;

  return (
    <>
      <div className="h-16 shrink-0" aria-hidden="true" />
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 h-16 border-t border-emerald-500/15 bg-[#050706]/95 backdrop-blur-md"
      >
        <div className="mx-auto grid h-full max-w-lg grid-cols-3">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              isFeed
                ? "text-emerald-400"
                : "text-zinc-400 hover:text-emerald-200"
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                isFeed
                  ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40"
                  : "text-zinc-400"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill={isFeed ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={isFeed ? 0 : 1.8}
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 5.75A2 2 0 0 1 5.75 3.75h12.5a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H5.75a2 2 0 0 1-2-2v-8.5Zm0 13h16.5"
                />
                {isFeed && (
                  <path d="M10 7.75v4.5l4-2.25-4-2.25Z" fill="#050706" />
                )}
              </svg>
            </span>
            <span>Feed</span>
          </Link>

          <Link
            href="/reels"
            className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              isReels
                ? "text-emerald-400"
                : "text-zinc-400 hover:text-emerald-200"
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                isReels
                  ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40"
                  : "text-zinc-400"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill={isReels ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={isReels ? 0 : 1.8}
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7.5 3.75h9a2.25 2.25 0 0 1 2.25 2.25v12a2.25 2.25 0 0 1-2.25 2.25h-9A2.25 2.25 0 0 1 5.25 18V6A2.25 2.25 0 0 1 7.5 3.75Z"
                />
                <path
                  d="M10.25 9.25v5.5l4.5-2.75-4.5-2.75Z"
                  fill={isReels ? "#050706" : "currentColor"}
                  stroke="none"
                />
              </svg>
            </span>
            <span>Reels</span>
          </Link>

          <Link
            href="/profile"
            className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition ${
              isProfile
                ? "text-emerald-400"
                : "text-zinc-400 hover:text-emerald-200"
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                isProfile
                  ? "bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40"
                  : "text-zinc-400"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill={isProfile ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={isProfile ? 0 : 1.8}
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
                />
              </svg>
            </span>
            <span>Profile</span>
          </Link>
        </div>
      </nav>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh flex flex-col bg-[#050706] text-zinc-100">
      <Suspense
        fallback={
          <div className="h-14 border-b border-emerald-500/15 bg-[#050706]/90" />
        }
      >
        <TopNav />
      </Suspense>

      <main className="flex-1 flex flex-col">{children}</main>

      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </div>
  );
}
