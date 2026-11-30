import { useState } from 'react';
import { Download, ExternalLink, Loader2 } from 'lucide-react';
import type { HavenRelease } from '../types/haven';

interface ApkDownloadButtonProps {
  release: HavenRelease;
  label?: string;
  className?: string;
  showErrorInline?: boolean;
}

const DOWNLOAD_CHUNK_BYTES = 1024 * 1024; // 1 MB chunks to avoid proxy truncation

function normalizeExternalDownloadUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  const driveFileMatch = /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/.exec(url);
  if (driveFileMatch) {
    return `https://drive.usercontent.google.com/download?id=${driveFileMatch[1]}&export=download&confirm=t`;
  }
  const driveIdMatch = /drive\.google\.com\/(?:open|uc)\?.*[?&]?id=([a-zA-Z0-9_-]+)/.exec(url);
  if (driveIdMatch) {
    return `https://drive.usercontent.google.com/download?id=${driveIdMatch[1]}&export=download&confirm=t`;
  }
  if (url.includes('dropbox.com/') && url.includes('dl=0')) {
    return url.replace('dl=0', 'dl=1');
  }
  return url;
}

export function ApkDownloadButton({
  release,
  label = 'Download APK',
  className = '',
  showErrorInline = true,
}: ApkDownloadButtonProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (release.apkSource === 'external') {
    const targetUrl = normalizeExternalDownloadUrl(release.apkDownloadUrl);
    return (
      <a
        href={targetUrl}
        download={release.apkFileName}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </a>
    );
  }

  const handleChunkedDownload = async () => {
    if (downloading) return;
    setError(null);
    setDownloading(true);
    setProgress(0);

    try {
      const chunks: BlobPart[] = [];
      let offset = 0;
      let totalBytes = release.apkSizeBytes > 0 ? release.apkSizeBytes : 0;

      while (true) {
        const end =
          totalBytes > 0
            ? Math.min(offset + DOWNLOAD_CHUNK_BYTES - 1, totalBytes - 1)
            : offset + DOWNLOAD_CHUNK_BYTES - 1;

        const response = await fetch(release.apkDownloadUrl, {
          headers: {
            Range: `bytes=${offset}-${end}`,
          },
          cache: 'no-store',
        });

        const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
        if (!response.ok && response.status !== 206) {
          let detail = `Download failed (HTTP ${response.status}).`;
          if (response.status === 404) {
            detail =
              'This temporary server APK expired or is not on this server instance. Edit this release in Release Studio to attach a permanent Google Drive or GitHub Releases link.';
          } else if (contentType.includes('application/json')) {
            const parsed = (await response.json()) as { error?: string };
            if (parsed.error) detail = parsed.error;
          }
          throw new Error(detail);
        }

        if (contentType.includes('text/html') || contentType.includes('application/json')) {
          throw new Error('APK file is unavailable on this server instance. Please re-upload or use an external APK link.');
        }

        if (response.status === 206) {
          const contentRange = response.headers.get('Content-Range');
          if (contentRange) {
            const rangeMatch = /^bytes \d+-\d+\/(\d+)$/.exec(contentRange.trim());
            if (rangeMatch) {
              totalBytes = Number.parseInt(rangeMatch[1], 10);
            }
          }
        }

        const chunkBuffer = await response.arrayBuffer();
        if (chunkBuffer.byteLength === 0) {
          break;
        }

        chunks.push(chunkBuffer);
        offset += chunkBuffer.byteLength;

        if (totalBytes > 0) {
          setProgress(Math.min(100, Math.round((offset / totalBytes) * 100)));
        }

        if (response.status === 200 || (totalBytes > 0 && offset >= totalBytes)) {
          break;
        }
      }

      const finalBlob = new Blob(chunks, {
        type: 'application/vnd.android.package-archive',
      });

      if (totalBytes > 0 && finalBlob.size !== totalBytes) {
        throw new Error(
          `Incomplete download (${finalBlob.size} of ${totalBytes} bytes). Please try again.`,
        );
      }

      const objectUrl = URL.createObjectURL(finalBlob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = release.apkFileName || `haven-${release.version}.apk`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to download APK.';
      setError(message);
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  };

  return (
    <div className="inline-flex flex-col">
      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleChunkedDownload()}
        className={`${className} cursor-pointer disabled:opacity-75`}
      >
        {downloading ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {downloading
            ? progress !== null
              ? `Downloading ${progress}%`
              : 'Downloading...'
            : label}
        </span>
      </button>

      {showErrorInline && error ? (
        <p className="mt-2 text-xs text-rose-300 max-w-xs leading-relaxed">{error}</p>
      ) : null}
    </div>
  );
}
