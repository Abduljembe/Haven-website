import { Download } from 'lucide-react';
import type { HavenRelease } from '../types/haven';
import { ApkDownloadButton } from './ApkDownloadButton';

interface HeaderProps {
  latestRelease: HavenRelease | null;
}

export function Header({ latestRelease }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07090F]/85 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#"
          className="flex items-center gap-3 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400 rounded"
        >
          <img
            src="/assets/aistudio/image_58fba031.png"
            alt="Haven logo"
            width={32}
            height={32}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0"
          />
          <span>Haven</span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          <a
            href="#features"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Features
          </a>
          <a
            href="#updates"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Updates
          </a>
          <a
            href="#install"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Install Guide
          </a>
          <a
            href="#studio"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Release Studio
          </a>
        </nav>

        <div className="shrink-0">
          {latestRelease ? (
            <ApkDownloadButton
              release={latestRelease}
              label="Download APK"
              showErrorInline={false}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            />
          ) : (
            <a
              href="#updates"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download APK</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
