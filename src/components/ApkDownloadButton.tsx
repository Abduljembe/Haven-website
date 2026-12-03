import { useState } from 'react';
import { Bytes, doc, getDoc } from 'firebase/firestore';
import { Download, Loader2 } from 'lucide-react';
import { db } from '../lib/firebase';
import type { HavenRelease } from '../types/haven';
import { normalizeExternalDownloadUrl } from '../types/haven';
import { DownloadModal } from './DownloadModal';

interface ApkDownloadButtonProps {
  release: HavenRelease;
  label?: string;
  className?: string;
  showErrorInline?: boolean;
}

const FIRESTORE_FETCH_BATCH = 6;

export function ApkDownloadButton({
  release,
  label = 'Download APK',
  className = '',
}: ApkDownloadButtonProps) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  if (release.apkSource === 'external') {
    const directUrl = normalizeExternalDownloadUrl(release.apkDownloadUrl);
    return (
      <a
        href={directUrl}
        download={release.apkFileName || `haven-${release.version}.apk`}
        target="_blank"
        rel="noopener noreferrer"
        className={`${className} cursor-pointer`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </a>
    );
  }

  const isFirestoreStored =
    release.apkSource === 'uploaded' &&
    (release.apkFileId.startsWith('apk_') || release.apkDownloadUrl.startsWith('firestore://'));

  const handleDirectFirestoreDownload = async () => {
    if (downloading) return;

    if (!isFirestoreStored) {
      setModalOpen(true);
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
    } catch {
      setModalOpen(true);
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={downloading}
        onClick={() => void handleDirectFirestoreDownload()}
        className={`${className} cursor-pointer disabled:opacity-70`}
      >
        {downloading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{downloading ? `Downloading ${progress ?? 0}%` : label}</span>
      </button>

      <DownloadModal
        release={release}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
