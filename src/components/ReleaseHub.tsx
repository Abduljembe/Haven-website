import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import type { HavenRelease, ReleaseChannel } from '../types/haven';
import {
  formatBytes,
  formatChannelLabel,
  formatReleaseDate,
  formatVersionTag,
} from '../types/haven';
import { ApkDownloadButton } from './ApkDownloadButton';

interface ReleaseHubProps {
  releases: HavenRelease[];
  latestRelease: HavenRelease | null;
  loading: boolean;
  isAdmin: boolean;
  onEditRelease: (release: HavenRelease) => void;
  onDeleteRelease: (release: HavenRelease) => Promise<void>;
}

type ChannelFilter = 'all' | ReleaseChannel;

export function ReleaseHub({
  releases,
  latestRelease,
  loading,
  isAdmin,
  onEditRelease,
  onDeleteRelease,
}: ReleaseHubProps) {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedHashId, setCopiedHashId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredReleases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return releases.filter((item) => {
      if (channelFilter !== 'all' && item.channel !== channelFilter) {
        return false;
      }
      if (!q) return true;
      const inChangelog = item.changelog.some((line) => line.toLowerCase().includes(q));
      return (
        item.version.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        inChangelog
      );
    });
  }, [releases, channelFilter, searchQuery]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopySha = async (id: string, sha256: string) => {
    if (!sha256) return;
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedHashId(id);
      setTimeout(() => {
        setCopiedHashId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDelete = async (release: HavenRelease) => {
    setDeletingId(release.id);
    try {
      await onDeleteRelease(release);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section id="updates" className="mx-auto max-w-6xl px-6 py-20 border-b border-white/10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-sm text-sky-400 font-medium">Changelog & APK Downloads</p>
          <h2 className="mt-2 text-2xl md:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Latest Haven updates
          </h2>
          <p className="mt-3 text-base text-slate-400 max-w-2xl">
            Download the newest Android APK build directly, verify its SHA-256 checksum, or inspect
            previous versions.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="mt-10 rounded-xl border border-white/10 bg-[#111726] p-8 text-sm text-slate-400">
          Loading published Haven releases...
        </div>
      ) : !latestRelease ? (
        <div className="mt-10 rounded-xl border border-white/10 bg-[#111726] p-10">
          <h3 className="text-lg font-semibold text-white">No APK releases published yet</h3>
          <p className="mt-2 text-sm text-slate-400 max-w-xl leading-relaxed">
            Once the Haven developer uploads an APK and publishes release notes in the Release
            Studio below, the latest download card and full version history will appear here
            automatically.
          </p>
          <a
            href="#studio"
            className="mt-6 inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap"
          >
            Open Release Studio
          </a>
        </div>
      ) : (
        <>
          <div className="mt-10 rounded-xl border border-white/15 bg-[#111726] p-7 md:p-9">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-8">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-slate-400 font-mono tabular-nums">
                  <span className="text-sky-300 font-semibold">Latest Release</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-white">{formatVersionTag(latestRelease.version)}</span>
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
                  <span>{formatReleaseDate(latestRelease.createdAt)}</span>
                </div>

                <h3 className="mt-3 text-2xl md:text-3xl font-bold tracking-tight text-white">
                  {latestRelease.title}
                </h3>

                <p className="mt-3 text-base text-slate-300 leading-relaxed max-w-2xl">
                  {latestRelease.summary}
                </p>

                <div className="mt-6">
                  <h4 className="text-sm font-semibold text-slate-200">What changed</h4>
                  <ul className="mt-3 space-y-2 text-sm text-slate-300">
                    {latestRelease.changelog.map((entry, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="mt-2 w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0"
                        />
                        <span className="leading-relaxed">{entry}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="lg:w-80 shrink-0 pt-6 lg:pt-0 lg:pl-8 border-t lg:border-t-0 lg:border-l border-white/10 flex flex-col justify-between gap-5">
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Package file</span>
                    <span className="text-slate-200 font-mono text-xs truncate max-w-[180px]">
                      {latestRelease.apkFileName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Download size</span>
                    <span className="text-slate-200 font-mono text-xs tabular-nums">
                      {formatBytes(latestRelease.apkSizeBytes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Compatibility</span>
                    <span className="text-slate-200 font-mono text-xs">
                      {latestRelease.minAndroid}
                    </span>
                  </div>
                  {latestRelease.sha256 ? (
                    <div className="pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-slate-400">SHA-256 checksum</span>
                        <button
                          type="button"
                          onClick={() => handleCopySha(latestRelease.id, latestRelease.sha256)}
                          className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                        >
                          {copiedHashId === latestRelease.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-400 break-all">
                        {latestRelease.sha256}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2.5">
                  <ApkDownloadButton
                    release={latestRelease}
                    label="Download APK"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  />

                  {isAdmin ? (
                    <div className="space-y-2">
                      {latestRelease.apkSource === 'uploaded' &&
                      !latestRelease.apkFileId.startsWith('apk_') ? (
                        <p className="text-xs text-amber-300 leading-relaxed">
                          Older temporary upload detected. Click Edit below and re-upload your .apk
                          once so it never expires.
                        </p>
                      ) : null}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditRelease(latestRelease)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {latestRelease.apkSource === 'uploaded' &&
                            !latestRelease.apkFileId.startsWith('apk_')
                              ? 'Re-upload APK'
                              : 'Edit'}
                          </span>
                        </button>
                        {latestRelease.authorUid ? (
                          <button
                            type="button"
                            disabled={deletingId === latestRelease.id}
                            onClick={() => handleDelete(latestRelease)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/20 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {deletingId === latestRelease.id ? 'Deleting...' : 'Delete'}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-14">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
              <div className="flex items-center gap-1 p-1 bg-[#111726] border border-white/10 rounded-lg self-start">
                {(['all', 'stable', 'beta', 'alpha'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setChannelFilter(tab)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      channelFilter === tab
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab === 'all' ? 'All Builds' : formatChannelLabel(tab)}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search versions or notes..."
                  aria-label="Search releases"
                  className="w-full pl-9 pr-4 py-2 text-sm bg-[#111726] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            {filteredReleases.length === 0 ? (
              <p className="py-10 text-sm text-slate-400">
                No releases match your selected channel or search query.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {filteredReleases.map((release) => {
                  const isExpanded = Boolean(expandedIds[release.id]);
                  return (
                    <article key={release.id} className="py-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                            <span className="text-slate-100 font-semibold">
                              {formatVersionTag(release.version)}
                            </span>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span>Build {release.buildNumber}</span>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span>{formatChannelLabel(release.channel)}</span>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span>{formatReleaseDate(release.createdAt)}</span>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span>{formatBytes(release.apkSizeBytes)}</span>
                            {release.isLatest ? (
                              <>
                                <span aria-hidden="true" className="text-slate-600">
                                  ·
                                </span>
                                <span className="text-sky-400">Recommended</span>
                              </>
                            ) : null}
                          </div>

                          <h4 className="mt-1.5 text-lg font-semibold text-white">
                            {release.title}
                          </h4>
                          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
                            {release.summary}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleExpand(release.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#111726] hover:bg-white/10 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>{isExpanded ? 'Hide notes' : 'Release notes'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>

                          <ApkDownloadButton
                            release={release}
                            label="Download APK"
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap"
                          />

                          {isAdmin ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditRelease(release)}
                                aria-label={`Edit release ${release.version}`}
                                className="p-2 text-slate-300 hover:text-white bg-[#111726] border border-white/10 rounded-lg transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              {release.authorUid ? (
                                <button
                                  type="button"
                                  disabled={deletingId === release.id}
                                  onClick={() => handleDelete(release)}
                                  aria-label={`Delete release ${release.version}`}
                                  className="p-2 text-rose-300 hover:text-rose-200 bg-[#111726] border border-white/10 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>

                      {isExpanded ? (
                        <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-1 md:grid-cols-12 gap-6">
                          <ul className="md:col-span-8 space-y-2 text-sm text-slate-300">
                            {release.changelog.map((line, index) => (
                              <li key={index} className="flex items-start gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className="mt-2 w-1 h-1 rounded-full bg-slate-400 shrink-0"
                                />
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>

                          <div className="md:col-span-4 text-xs text-slate-400 space-y-2">
                            <p>
                              File:{' '}
                              <span className="font-mono text-slate-200">
                                {release.apkFileName}
                              </span>
                            </p>
                            <p>
                              Target:{' '}
                              <span className="font-mono text-slate-200">
                                {release.minAndroid}
                              </span>
                            </p>
                            {release.sha256 ? (
                              <div>
                                <div className="flex items-center justify-between">
                                  <span>SHA-256</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopySha(release.id, release.sha256)}
                                    className="text-sky-400 hover:text-sky-300 cursor-pointer"
                                  >
                                    {copiedHashId === release.id ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                                <p className="mt-1 font-mono text-[11px] break-all text-slate-300">
                                  {release.sha256}
                                </p>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
