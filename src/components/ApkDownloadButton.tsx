import { useState } from 'react';
import { Download } from 'lucide-react';
import type { HavenRelease } from '../types/haven';
import { DownloadModal } from './DownloadModal';

interface ApkDownloadButtonProps {
  release: HavenRelease;
  label?: string;
  className?: string;
  showErrorInline?: boolean;
}

export function ApkDownloadButton({
  release,
  label = 'Download APK',
  className = '',
}: ApkDownloadButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className={`${className} cursor-pointer`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>

      <DownloadModal
        release={release}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
