import type { Timestamp } from 'firebase/firestore';

export type ReleaseChannel = 'stable' | 'beta' | 'alpha';
export type ApkSource = 'uploaded' | 'external';
export type FeedbackCategory = 'bug' | 'feature' | 'general';
export type FeedbackStatus = 'open' | 'planned' | 'resolved';

export interface HavenRelease {
  id: string;
  version: string;
  buildNumber: number;
  channel: ReleaseChannel;
  title: string;
  summary: string;
  changelog: string[];
  apkSource: ApkSource;
  apkFileName: string;
  apkDownloadUrl: string;
  apkFileId: string;
  apkSizeBytes: number;
  sha256: string;
  minAndroid: string;
  isLatest: boolean;
  authorUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FeedbackReport {
  id: string;
  authorUid: string;
  authorName: string;
  category: FeedbackCategory;
  releaseVersion: string;
  message: string;
  status: FeedbackStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return 'Size varies';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function formatReleaseDate(timestamp: Timestamp | null): string {
  if (!timestamp) {
    return 'Just now';
  }
  return timestamp.toDate().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatChannelLabel(channel: ReleaseChannel): string {
  if (channel === 'stable') return 'Stable';
  if (channel === 'beta') return 'Beta';
  return 'Alpha';
}

export function formatVersionTag(version: string): string {
  const cleaned = version.trim().replace(/^v/i, '');
  return cleaned ? `v${cleaned}` : 'v1.0.0';
}

export function normalizeExternalDownloadUrl(rawUrl: string): string {
  let url = rawUrl.trim();
  try {
    const parsed = new URL(url);
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) {
        url = target.trim();
      }
    }
  } catch {
    // Keep original string if URL parsing fails
  }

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
