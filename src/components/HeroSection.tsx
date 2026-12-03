import { ArrowDownRight, Download } from 'lucide-react';
import type { HavenRelease } from '../types/haven';
import { formatBytes, formatChannelLabel, formatVersionTag } from '../types/haven';
import { ApkDownloadButton } from './ApkDownloadButton';

interface HeroSectionProps {
  latestRelease: HavenRelease | null;
  loading: boolean;
}

export function HeroSection({ latestRelease, loading }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden border-b border-white/10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 h-96 w-96 rounded-full bg-rose-300/8 blur-3xl"
      />

      <div className="relative mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm text-slate-400">
              <span>Haven Social</span>
              <span aria-hidden="true" className="mx-2 text-slate-600">
                ·
              </span>
              <span>Official Android Releases</span>
            </p>

            <h1
              className="mt-4 font-bold tracking-tight text-white [text-wrap:balance]"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.75rem)', lineHeight: 1.08 }}
            >
              One private room for everything you share together.
            </h1>

            <p className="mt-5 text-base md:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Chat with close friends, jump into voice or video calls, listen to music in sync,
              watch movies side by side, and play chess together — get every new Haven Android APK
              and changelog right here.
            </p>

            <div className="mt-8 flex flex-wrap items-start gap-4">
              {latestRelease ? (
                <ApkDownloadButton
                  release={latestRelease}
                  label={`Download Haven ${formatVersionTag(latestRelease.version)}`}
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                />
              ) : (
                <a
                  href="#studio"
                  className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{loading ? 'Checking latest build...' : 'Publish First APK'}</span>
                </a>
              )}

              <a
                href="#updates"
                className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span>Browse updates</span>
                <ArrowDownRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </a>
            </div>

            <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-slate-400 font-mono tabular-nums">
              {latestRelease ? (
                <>
                  <span className="text-slate-200">{formatVersionTag(latestRelease.version)}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>Build {latestRelease.buildNumber}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>{formatChannelLabel(latestRelease.channel)}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>{formatBytes(latestRelease.apkSizeBytes)}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>{latestRelease.minAndroid}</span>
                </>
              ) : (
                <>
                  <span>Android APK Hub</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>Direct signed builds</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>SHA-256 verified</span>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[320px] lg:min-h-[420px] rounded-xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#111726] via-[#0B101B] to-[#161D2F]">
              <img
                src="/src/assets/images/haven_hero_hangout_1795913552634.jpg"
                alt="Friends relaxing at night watching a movie and sharing music on Haven"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#07090F]/90 via-[#07090F]/25 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 flex items-center gap-4">
                <img
                  src="/assets/aistudio/image_58fba031.png"
                  alt="Haven emblem"
                  width={44}
                  height={44}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-white/20 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">Haven for Android</p>
                  <p className="text-xs text-slate-300 truncate">
                    Chat · Calls · Music Sync · Movies · Chess
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
