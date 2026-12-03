import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bytes, doc, getDoc } from 'firebase/firestore';
import { Check, CheckCircle2, Copy, Download, ExternalLink, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react';
import { db } from '../lib/firebase';
import type { HavenRelease } from '../types/haven';
import { formatBytes, formatChannelLabel, formatVersionTag, normalizeExternalDownloadUrl } from '../types/haven';

interface DownloadModalProps {
  release: HavenRelease;
  isOpen: boolean;
  onClose: () => void;
}

const FIRESTORE_FETCH_BATCH = 6;

export function DownloadModal({ release, isOpen, onClose }: DownloadModalProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [downloadedDone, setDownloadedDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !downloading) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, downloading, onClose]);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setDownloadedDone(false);
      setProgress(null);
    }
  }, [isOpen, release.id]);

  if (!isOpen) return null;

  const isFirestoreStored =
    release.apkSource === 'uploaded' &&
    (release.apkFileId.startsWith('apk_') || release.apkDownloadUrl.startsWith('firestore://'));

  const isExpiredLegacyUpload = release.apkSource === 'uploaded' && !isFirestoreStored;

  const handleCopySha = async () => {
    if (!release.sha256) return;
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDirectWebsiteDownload = async () => {
    if (downloading) return;
    setError(null);
    setDownloadedDone(false);

    if (release.apkSource === 'external') {
      const targetUrl = normalizeExternalDownloadUrl(release.apkDownloadUrl);
      setDownloading(true);
      setProgress(0);
      try {
        const response = await fetch(targetUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          throw new Error('Link returned a webpage instead of the APK binary.');
        }

        const headerLength = Number(response.headers.get('content-length') || '0');
        const totalBytes = headerLength > 0 ? headerLength : release.apkSizeBytes;

        if (!response.body) {
          const blob = await response.blob();
          const apkBlob = new Blob([blob], { type: 'application/vnd.android.package-archive' });
          const objectUrl = URL.createObjectURL(apkBlob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = release.apkFileName || `haven-${release.version}.apk`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
          setProgress(100);
          setDownloadedDone(true);
          return;
        }

        const reader = response.body.getReader();
        const chunks: BlobPart[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const copy = new Uint8Array(value);
            chunks.push(copy.buffer);
            received += copy.byteLength;
            if (totalBytes > 0) {
              setProgress(Math.min(99, Math.round((received / totalBytes) * 100)));
            }
          }
        }

        const apkBlob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
        const objectUrl = URL.createObjectURL(apkBlob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = release.apkFileName || `haven-${release.version}.apk`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
        setProgress(100);
        setDownloadedDone(true);
      } catch {
        // Fallback to browser native download if host restricts CORS
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = release.apkFileName;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setProgress(null);
        setDownloadedDone(true);
      } finally {
        setDownloading(false);
      }
      return;
    }

    if (!isFirestoreStored) {
      setError(
        'This older upload was stored on a temporary server. Please re-upload the .apk in Release Studio so it downloads directly from the website.',
      );
      return;
    }

    setDownloading(true);
    setProgress(0);

    try {
      const apkId = release.apkFileId;
      const manifestSnap = await getDoc(doc(db, 'apkFiles', apkId));
      if (!manifestSnap.exists()) {
        throw new Error('APK package could not be found in website storage.');
      }

      const manifest = manifestSnap.data();
      const totalParts = Number(manifest.totalParts ?? 0);
      const expectedSize = Number(manifest.sizeBytes ?? release.apkSizeBytes ?? 0);

      if (!Number.isInteger(totalParts) || totalParts < 1) {
        throw new Error('Invalid APK package manifest.');
      }

      const orderedBuffers: BlobPart[] = new Array<BlobPart>(totalParts);
      let completed = 0;

      for (let start = 0; start < totalParts; start += FIRESTORE_FETCH_BATCH) {
        const end = Math.min(totalParts, start + FIRESTORE_FETCH_BATCH);
        const indices: number[] = [];
        for (let i = start; i < end; i++) {
          indices.push(i);
        }

        await Promise.all(
          indices.map(async (partIndex) => {
            const partSnap = await getDoc(doc(db, 'apkFiles', apkId, 'parts', `part_${partIndex}`));
            if (!partSnap.exists()) {
              throw new Error(`Missing APK chunk ${partIndex + 1} of ${totalParts}.`);
            }
            const rawData = partSnap.data().data;
            if (!(rawData instanceof Bytes)) {
              throw new Error(`Invalid APK chunk ${partIndex + 1}.`);
            }
            const bytesCopy = new Uint8Array(rawData.toUint8Array());
            orderedBuffers[partIndex] = bytesCopy.buffer;
            completed += 1;
            setProgress(Math.min(100, Math.round((completed / totalParts) * 100)));
          }),
        );
      }

      const blob = new Blob(orderedBuffers, {
        type: 'application/vnd.android.package-archive',
      });

      if (expectedSize > 0 && blob.size !== expectedSize) {
        throw new Error(`Incomplete package (${blob.size} of ${expectedSize} bytes).`);
      }

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = release.apkFileName || `haven-${release.version}.apk`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
      setDownloadedDone(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed. Please try again.';
      setError(msg);
    } finally {
      setDownloading(false);
    }
  };

  const sizeLabel = formatBytes(release.apkSizeBytes);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="haven-download-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !downloading) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0B0F19] text-slate-100 shadow-2xl overflow-hidden">
        <div className="p-6 pb-5 border-b border-white/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/assets/aistudio/image_58fba031.png"
              alt="Haven"
              width={40}
              height={40}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-sky-400 font-medium">Direct APK Download</p>
              <h2
                id="haven-download-title"
                className="text-xl font-bold tracking-tight text-white truncate"
              >
                Download Haven {formatVersionTag(release.version)}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={downloading}
            onClick={onClose}
            aria-label="Close download modal"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-sky-400/40 bg-[#111726] p-4">
              <p className="text-xs text-sky-400 font-medium">Android Package</p>
              <p className="mt-1 text-lg font-bold text-white font-mono tabular-nums">
                {sizeLabel}
              </p>
              <p className="mt-0.5 text-xs text-slate-400 truncate">{release.apkFileName}</p>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#111726] p-4">
              <p className="text-xs text-slate-400 font-medium">Compatibility</p>
              <p className="mt-1 text-lg font-bold text-white">{release.minAndroid}</p>
              <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                {formatChannelLabel(release.channel)} · Build {release.buildNumber}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#111726] p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Smartphone className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-slate-300 leading-relaxed">
                <p className="font-medium text-white">Save Haven App File (.apk) to Device</p>
                <p className="mt-0.5 text-slate-400">
                  {release.apkSource === 'external'
                    ? 'Opens the verified release mirror to save the signed Android installer.'
                    : 'Downloads directly from Haven in your browser with automatic byte verification.'}
                </p>
              </div>
            </div>

            {release.sha256 ? (
              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-mono text-slate-400 truncate">
                    SHA-256: {release.sha256}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopySha()}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 shrink-0 cursor-pointer"
                >
                  {copiedSha ? (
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
            ) : null}
          </div>

          {progress !== null ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                <span>Downloading package directly...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          {downloadedDone ? (
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Download started! Open <span className="font-mono">{release.apkFileName}</span> in
                your Android Downloads to install or update Haven.
              </span>
            </div>
          ) : null}

          {isExpiredLegacyUpload && !error ? (
            <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 leading-relaxed">
              This build was saved on an older temporary server before direct website storage was
              enabled. The app owner needs to edit and re-upload the `.apk` once in Release Studio.
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          ) : null}
        </div>

        <div className="px-6 py-4 border-t border-white/10 bg-[#07090F]/60 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={downloading}
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDirectWebsiteDownload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : release.apkSource === 'external' ? (
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {downloading
                ? `Downloading ${progress ?? 0}%`
                : release.apkSizeBytes > 0
                  ? `Download Now (${sizeLabel})`
                  : 'Download Now'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
