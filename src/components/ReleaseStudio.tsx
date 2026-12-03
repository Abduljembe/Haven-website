import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  addDoc,
  Bytes,
  collection,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { CheckCircle2, FileArchive, Link2, LogIn, LogOut, UploadCloud } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  ApkSource,
  FeedbackCategory,
  FeedbackReport,
  FeedbackStatus,
  HavenRelease,
  ReleaseChannel,
} from '../types/haven';
import { formatBytes, formatReleaseDate } from '../types/haven';

interface ReleaseStudioProps {
  user: User | null;
  authLoading: boolean;
  isAdmin: boolean;
  releases: HavenRelease[];
  feedbackList: FeedbackReport[];
  editingRelease: HavenRelease | null;
  onCancelEdit: () => void;
}

interface UploadResult {
  fileId: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
}

function withWriteTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          'Database write timed out (likely due to the daily free-tier Firestore write quota being reached). Reload the page and try again after the daily quota reset.',
        ),
      );
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function ReleaseStudio({
  user,
  authLoading,
  isAdmin,
  releases,
  feedbackList,
  editingRelease,
  onCancelEdit,
}: ReleaseStudioProps) {
  const studioRef = useRef<HTMLElement>(null);

  // Auth feedback
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Release form state
  const [version, setVersion] = useState('');
  const [buildNumber, setBuildNumber] = useState('1');
  const [channel, setChannel] = useState<ReleaseChannel>('stable');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [changelogText, setChangelogText] = useState('');
  const [minAndroid, setMinAndroid] = useState('Android 10+');
  const [isLatest, setIsLatest] = useState(true);

  const [apkSource, setApkSource] = useState<ApkSource>('uploaded');
  const [uploadedApk, setUploadedApk] = useState<UploadResult | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingApk, setUploadingApk] = useState(false);

  const [externalUrl, setExternalUrl] = useState('');
  const [externalFileName, setExternalFileName] = useState('haven-app.apk');
  const [externalSizeMb, setExternalSizeMb] = useState('');
  const [externalSha256, setExternalSha256] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [submittingRelease, setSubmittingRelease] = useState(false);

  // Feedback form state
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('feature');
  const [fbVersion, setFbVersion] = useState('General');
  const [fbMessage, setFbMessage] = useState('');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSuccess, setFbSuccess] = useState<string | null>(null);

  // Sync editing release into form
  useEffect(() => {
    if (editingRelease) {
      setFormError(null);
      setFormSuccess(null);
      setVersion(editingRelease.version);
      setBuildNumber(String(editingRelease.buildNumber));
      setChannel(editingRelease.channel);
      setTitle(editingRelease.title);
      setSummary(editingRelease.summary);
      setChangelogText(editingRelease.changelog.join('\n'));
      setMinAndroid(editingRelease.minAndroid);
      setIsLatest(editingRelease.isLatest);
      setApkSource(editingRelease.apkSource);
      setExternalFileName(editingRelease.apkFileName || 'haven-app.apk');
      setExternalSizeMb(
        editingRelease.apkSizeBytes > 0
          ? (editingRelease.apkSizeBytes / (1024 * 1024)).toFixed(1)
          : '',
      );
      setExternalSha256(editingRelease.sha256 || '');

      if (editingRelease.apkSource === 'uploaded') {
        if (editingRelease.apkFileId.startsWith('apk_')) {
          setUploadedApk({
            fileId: editingRelease.apkFileId,
            fileName: editingRelease.apkFileName,
            sizeBytes: editingRelease.apkSizeBytes,
            sha256: editingRelease.sha256,
            downloadUrl: editingRelease.apkDownloadUrl,
          });
        } else {
          setUploadedApk(null);
          setFormError(
            'This release used an older temporary server upload. Switch to External APK link (Google Drive / GitHub Releases) or upload a small .apk under 5 MB.',
          );
        }
      } else {
        setExternalUrl(editingRelease.apkDownloadUrl);
      }
      studioRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [editingRelease]);

  // Suggest next build number when releases load
  useEffect(() => {
    if (!editingRelease && releases.length > 0) {
      const maxBuild = Math.max(...releases.map((r) => r.buildNumber));
      setBuildNumber(String(maxBuild + 1));
    }
  }, [releases, editingRelease]);

  const resetReleaseForm = () => {
    setVersion('');
    const maxBuild = releases.length > 0 ? Math.max(...releases.map((r) => r.buildNumber)) : 0;
    setBuildNumber(String(maxBuild + 1));
    setChannel('stable');
    setTitle('');
    setSummary('');
    setChangelogText('');
    setMinAndroid('Android 10+');
    setIsLatest(true);
    setApkSource('uploaded');
    setUploadedApk(null);
    setUploadProgress(null);
    setExternalUrl('');
    setExternalFileName('haven-app.apk');
    setExternalSizeMb('');
    setExternalSha256('');
    setFormError(null);
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const handleApkFileSelected = async (file: File | undefined) => {
    if (!file || !user) return;
    setFormError(null);
    setFormSuccess(null);

    if (!file.name.toLowerCase().endsWith('.apk')) {
      setFormError('Please select a valid .apk Android package file.');
      return;
    }

    const MAX_FIRESTORE_APK_BYTES = 5 * 1024 * 1024; // 5 MB safe limit for Spark free-tier daily write quota
    if (file.size > MAX_FIRESTORE_APK_BYTES) {
      setFormError(
        `This APK is ${formatBytes(file.size)}, which is too large for the free-tier database (max 5 MB per direct upload to stay within daily write limits). Switch to "External APK link" above and paste a Google Drive ("Anyone with the link") or public GitHub Releases URL — it never expires and won't hit quota limits.`,
      );
      return;
    }

    setUploadingApk(true);
    setUploadProgress(0);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
      const sha256 = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const cleanBase = file.name
        .replace(/\.apk$/i, '')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const cleanFileName = `${(cleanBase || 'haven-app').slice(0, 80)}.apk`;

      const CHUNK_SIZE = 500 * 1024; // 500 KB raw Bytes per Firestore document (safe under 1 MiB limit)
      const totalParts = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const apkFileId = `apk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      // Create manifest document first (required by Master Gate security rule)
      try {
        await setDoc(doc(db, 'apkFiles', apkFileId), {
          fileName: cleanFileName,
          sizeBytes: file.size,
          totalParts,
          sha256,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `apkFiles/${apkFileId}`);
      }

      const UPLOAD_CONCURRENCY = 2;
      let completedParts = 0;
      let aborted = false;

      const isNonRetryableFirestoreError = (err: unknown): boolean => {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        return (
          msg.includes('permission') ||
          msg.includes('resource-exhausted') ||
          msg.includes('quota')
        );
      };

      const writePartWithRetry = async (partIndex: number, slice: Uint8Array): Promise<void> => {
        if (aborted) return;
        const partPath = `apkFiles/${apkFileId}/parts/part_${partIndex}`;
        for (let attempt = 1; attempt <= 2; attempt++) {
          if (aborted) return;
          try {
            await setDoc(doc(db, 'apkFiles', apkFileId, 'parts', `part_${partIndex}`), {
              index: partIndex,
              data: Bytes.fromUint8Array(slice),
              authorUid: user.uid,
              createdAt: serverTimestamp(),
            });
            return;
          } catch (err) {
            if (isNonRetryableFirestoreError(err) || attempt === 2) {
              aborted = true;
              handleFirestoreError(err, OperationType.CREATE, partPath);
            }
            await new Promise((r) => setTimeout(r, 400 * attempt));
          }
        }
      };

      for (let startIdx = 0; startIdx < totalParts && !aborted; startIdx += UPLOAD_CONCURRENCY) {
        const endIdx = Math.min(totalParts, startIdx + UPLOAD_CONCURRENCY);
        const batchIndices: number[] = [];
        for (let i = startIdx; i < endIdx; i++) {
          batchIndices.push(i);
        }

        await Promise.all(
          batchIndices.map(async (partIndex) => {
            if (aborted) return;
            const byteStart = partIndex * CHUNK_SIZE;
            const byteEnd = Math.min(file.size, byteStart + CHUNK_SIZE);
            const slice = new Uint8Array(arrayBuffer, byteStart, byteEnd - byteStart);

            await writePartWithRetry(partIndex, slice);

            completedParts += 1;
            setUploadProgress(Math.min(100, Math.round((completedParts / totalParts) * 100)));
          }),
        );
      }

      setUploadedApk({
        fileId: apkFileId,
        fileName: cleanFileName,
        sizeBytes: file.size,
        sha256,
        downloadUrl: `firestore://apkFiles/${apkFileId}`,
      });
    } catch (error) {
      let msg = error instanceof Error ? error.message : 'Failed to upload APK file.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed?.error) msg = parsed.error;
      } catch {
        // Not JSON
      }
      if (msg.toLowerCase().includes('resource-exhausted') || msg.toLowerCase().includes('quota')) {
        msg =
          'Daily database write quota exceeded. Free-tier write limits reset tomorrow. For large APKs (like 76 MB), use "External APK link" with Google Drive or public GitHub Releases so it never expires or hits quota.';
      }
      setFormError(msg);
    } finally {
      setUploadingApk(false);
      setUploadProgress(null);
    }
  };

  const handlePublishSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;

    setFormError(null);
    setFormSuccess(null);

    const trimmedVersion = version.trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmedVersion) || trimmedVersion.length > 32) {
      setFormError('Version must be 1–32 characters using letters, numbers, dots, or hyphens.');
      return;
    }

    const parsedBuild = Number.parseInt(buildNumber, 10);
    if (!Number.isInteger(parsedBuild) || parsedBuild < 1) {
      setFormError('Build number must be a positive integer.');
      return;
    }

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2 || trimmedTitle.length > 120) {
      setFormError('Update title must be between 2 and 120 characters.');
      return;
    }

    const trimmedSummary = summary.trim();
    if (trimmedSummary.length < 4 || trimmedSummary.length > 400) {
      setFormError('Summary must be between 4 and 400 characters.');
      return;
    }

    const parsedChangelog = changelogText
      .split('\n')
      .map((line) => line.replace(/^[-*•]\s*/, '').trim())
      .filter((line) => line.length > 0)
      .slice(0, 25)
      .map((line) => line.slice(0, 280));

    if (parsedChangelog.length === 0) {
      setFormError('Add at least one changelog line describing what changed.');
      return;
    }

    let finalFileName = '';
    let finalDownloadUrl = '';
    let finalFileId = '';
    let finalSizeBytes = 0;
    let finalSha256 = '';

    if (apkSource === 'uploaded') {
      if (!uploadedApk) {
        setFormError('Upload an .apk file first, or switch to External APK Link.');
        return;
      }
      finalFileName = uploadedApk.fileName.slice(0, 140);
      finalDownloadUrl = uploadedApk.downloadUrl.slice(0, 500);
      finalFileId = uploadedApk.fileId.slice(0, 128);
      finalSizeBytes = uploadedApk.sizeBytes;
      finalSha256 = uploadedApk.sha256.slice(0, 128);
    } else {
      let cleanUrl = externalUrl.trim();
      try {
        const parsed = new URL(cleanUrl);
        if (
          (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
          parsed.pathname === '/url'
        ) {
          const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
          if (target && /^https?:\/\//i.test(target)) {
            cleanUrl = target.trim();
          }
        }
      } catch {
        // Keep original string
      }

      const driveFileMatch = /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/.exec(cleanUrl);
      if (driveFileMatch) {
        cleanUrl = `https://drive.usercontent.google.com/download?id=${driveFileMatch[1]}&export=download&confirm=t`;
      } else {
        const driveIdMatch = /drive\.google\.com\/(?:open|uc)\?.*[?&]?id=([a-zA-Z0-9_-]+)/.exec(
          cleanUrl,
        );
        if (driveIdMatch) {
          cleanUrl = `https://drive.usercontent.google.com/download?id=${driveIdMatch[1]}&export=download&confirm=t`;
        } else if (cleanUrl.includes('dropbox.com/') && cleanUrl.includes('dl=0')) {
          cleanUrl = cleanUrl.replace('dl=0', 'dl=1');
        }
      }

      if (!/^https?:\/\/.+/.test(cleanUrl)) {
        setFormError('Enter a valid https:// download URL for the external APK.');
        return;
      }
      finalFileName = (externalFileName.trim() || `haven-${trimmedVersion}.apk`).slice(0, 140);
      finalDownloadUrl = cleanUrl.slice(0, 500);
      finalFileId = '';
      const mbVal = Number.parseFloat(externalSizeMb);
      finalSizeBytes =
        Number.isFinite(mbVal) && mbVal > 0 ? Math.round(mbVal * 1024 * 1024) : 0;
      finalSha256 = externalSha256.trim().slice(0, 128);
    }

    setSubmittingRelease(true);
    try {
      const batch = writeBatch(db);

      if (isLatest) {
        for (const existingRel of releases) {
          if (
            existingRel.isLatest &&
            existingRel.authorUid &&
            existingRel.id !== editingRelease?.id
          ) {
            batch.update(doc(db, 'releases', existingRel.id), {
              isLatest: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      if (editingRelease && editingRelease.authorUid) {
        const ref = doc(db, 'releases', editingRelease.id);
        batch.update(ref, {
          version: trimmedVersion,
          buildNumber: parsedBuild,
          channel,
          title: trimmedTitle,
          summary: trimmedSummary,
          changelog: parsedChangelog,
          apkSource,
          apkFileName: finalFileName,
          apkDownloadUrl: finalDownloadUrl,
          apkFileId: finalFileId,
          apkSizeBytes: finalSizeBytes,
          sha256: finalSha256,
          minAndroid: minAndroid.trim().slice(0, 40) || 'Android 10+',
          isLatest,
          updatedAt: serverTimestamp(),
        });
        await withWriteTimeout(batch.commit());
        setFormSuccess(`Updated Haven v${trimmedVersion} successfully.`);
        onCancelEdit();
      } else {
        const safeId = `rel_${trimmedVersion.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}`;
        const ref = doc(db, 'releases', safeId);
        batch.set(ref, {
          version: trimmedVersion,
          buildNumber: parsedBuild,
          channel,
          title: trimmedTitle,
          summary: trimmedSummary,
          changelog: parsedChangelog,
          apkSource,
          apkFileName: finalFileName,
          apkDownloadUrl: finalDownloadUrl,
          apkFileId: finalFileId,
          apkSizeBytes: finalSizeBytes,
          sha256: finalSha256,
          minAndroid: minAndroid.trim().slice(0, 40) || 'Android 10+',
          isLatest,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await withWriteTimeout(batch.commit());
        setFormSuccess(`Published Haven v${trimmedVersion} to the download hub.`);
      }

      resetReleaseForm();
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      if (
        raw.toLowerCase().includes('resource-exhausted') ||
        raw.toLowerCase().includes('quota')
      ) {
        setFormError(
          'Daily database write quota exceeded. Free-tier write limits reset tomorrow, so saving changes is paused until the daily reset.',
        );
      } else {
        handleFirestoreError(
          error,
          editingRelease ? OperationType.UPDATE : OperationType.CREATE,
          'releases',
        );
      }
    } finally {
      setSubmittingRelease(false);
    }
  };

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFbError(null);
    setFbSuccess(null);

    const trimmedMsg = fbMessage.trim();
    if (trimmedMsg.length < 5 || trimmedMsg.length > 800) {
      setFbError('Please write between 5 and 800 characters.');
      return;
    }

    setFbSubmitting(true);
    try {
      await withWriteTimeout(
        addDoc(collection(db, 'feedback'), {
          authorUid: user.uid,
          authorName: (user.displayName || 'Haven User').slice(0, 80),
          category: fbCategory,
          releaseVersion: fbVersion.slice(0, 32),
          message: trimmedMsg,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      setFbMessage('');
      setFbSuccess('Feedback submitted to the Haven team.');
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      if (
        raw.toLowerCase().includes('resource-exhausted') ||
        raw.toLowerCase().includes('quota')
      ) {
        setFbError('Daily database write quota exceeded. Please try submitting feedback tomorrow.');
      } else {
        handleFirestoreError(error, OperationType.CREATE, 'feedback');
      }
    } finally {
      setFbSubmitting(false);
    }
  };

  const handleStatusChange = async (reportId: string, nextStatus: FeedbackStatus) => {
    try {
      await withWriteTimeout(
        updateDoc(doc(db, 'feedback', reportId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      if (
        raw.toLowerCase().includes('resource-exhausted') ||
        raw.toLowerCase().includes('quota')
      ) {
        setFormError('Daily database write quota exceeded. Triage updates will resume tomorrow.');
      } else {
        handleFirestoreError(error, OperationType.UPDATE, `feedback/${reportId}`);
      }
    }
  };

  return (
    <section id="studio" ref={studioRef} className="mx-auto max-w-6xl px-6 py-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-sm text-sky-400 font-medium">Release Studio & Feedback</p>
          <h2 className="mt-2 text-2xl md:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            {isAdmin ? 'Publish a Haven update' : 'Community feedback & developer access'}
          </h2>
          <p className="mt-3 text-base text-slate-400 max-w-2xl">
            {isAdmin
              ? 'Upload a new Android .apk build, write your changelog, and push the update live for everyone.'
              : 'Sign in with Google to submit bug reports or feature ideas, or sign in as the Haven owner to upload new APK updates.'}
          </p>
        </div>

        {user ? (
          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <p className="text-sm font-medium text-white">
                {user.displayName || 'Signed in'}
              </p>
              <p className="text-xs text-slate-400">
                {isAdmin ? 'Haven Developer' : 'Community Member'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#111726] hover:bg-white/10 border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        ) : null}
      </div>

      {authError ? (
        <div className="mt-6 rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {authError}
        </div>
      ) : null}

      {authLoading ? (
        <div className="mt-10 rounded-xl border border-white/10 bg-[#111726] p-8 text-sm text-slate-400">
          Checking authentication session...
        </div>
      ) : !user ? (
        <div className="mt-10 rounded-xl border border-white/10 bg-[#111726] p-8 md:p-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="max-w-xl">
            <h3 className="text-xl font-semibold text-white">Sign in with Google</h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Haven users can sign in to share feedback on a build. The Haven app owner can sign in
              to upload new <span className="font-mono text-slate-200">.apk</span> packages and
              publish release notes directly from this page.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
          </button>
        </div>
      ) : isAdmin ? (
        <div className="mt-10 space-y-14">
          <form
            onSubmit={handlePublishSubmit}
            className="rounded-xl border border-white/15 bg-[#111726] p-7 md:p-9 space-y-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div>
                <h3 className="text-xl font-semibold text-white">
                  {editingRelease
                    ? `Editing Haven v${editingRelease.version}`
                    : 'New Release & APK Upload'}
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Fill out the version metadata and attach your signed Android APK.
                </p>
              </div>
              {editingRelease ? (
                <button
                  type="button"
                  onClick={() => {
                    onCancelEdit();
                    resetReleaseForm();
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white border border-white/10 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Cancel editing
                </button>
              ) : null}
            </div>

            {formError ? (
              <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {formError}
              </div>
            ) : null}

            {formSuccess ? (
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formSuccess}</span>
              </div>
            ) : null}

            {/* APK Source Section */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="text-sm font-medium text-slate-200">Android APK Package</label>
                <div className="flex items-center gap-1 p-1 bg-[#07090F] border border-white/10 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setApkSource('uploaded')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      apkSource === 'uploaded'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Upload .apk file</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setApkSource('external');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      apkSource === 'external'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>External APK link</span>
                  </button>
                </div>
              </div>

              {apkSource === 'uploaded' ? (
                <div className="rounded-xl border border-dashed border-white/20 bg-[#0B0F19] p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <FileArchive
                        className="w-8 h-8 text-sky-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        {uploadedApk ? (
                          <>
                            <p className="text-sm font-medium text-white truncate">
                              {uploadedApk.fileName}
                            </p>
                            <p className="mt-1 text-xs text-emerald-300 font-mono tabular-nums">
                              Permanent storage (never expires) · {formatBytes(uploadedApk.sizeBytes)} · SHA-256:{' '}
                              {uploadedApk.sha256.slice(0, 16)}...
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-slate-200">
                              Select a Haven .apk file (up to 5 MB for direct database hosting)
                            </p>
                            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                              For APKs larger than 5 MB, switch to{' '}
                              <span className="text-slate-200 font-medium">External APK link</span>{' '}
                              with a Google Drive or public GitHub Releases link so it never expires
                              and never exceeds daily database write limits.
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0">
                      <span>{uploadingApk ? 'Uploading...' : uploadedApk ? 'Replace APK' : 'Choose .apk'}</span>
                      <input
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        disabled={uploadingApk}
                        onChange={(e) => {
                          void handleApkFileSelected(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {uploadProgress !== null ? (
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                        <span>Uploading APK package...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-white/10 bg-[#0B0F19] p-6">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Direct APK Download URL (Google Drive, GitHub Releases, or Dropbox)
                    </label>
                    <input
                      type="url"
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/.../view?usp=drive_link"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#111726] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    {/drive\.(?:google|usercontent\.google)\.com\/.*(?:\/d\/|id=)/.test(
                      externalUrl,
                    ) ? (
                      <p className="mt-1.5 text-xs text-emerald-300">
                        Google Drive link detected — no file upload needed here. Visitors will
                        download the .apk directly when clicking Download Now.
                      </p>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-400">
                        Paste your Google Drive share link (&quot;Anyone with the link&quot;) here
                        — no need to upload the .apk file again.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      APK File Name
                    </label>
                    <input
                      type="text"
                      value={externalFileName}
                      onChange={(e) => setExternalFileName(e.target.value)}
                      placeholder="haven-2.5.0.apk"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#111726] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      File Size (MB, optional)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={externalSizeMb}
                      onChange={(e) => setExternalSizeMb(e.target.value)}
                      placeholder="44.5"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#111726] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      SHA-256 Checksum (optional)
                    </label>
                    <input
                      type="text"
                      value={externalSha256}
                      onChange={(e) => setExternalSha256(e.target.value)}
                      placeholder="64-character hex digest"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#111726] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Release Details */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              <div>
                <label htmlFor="rel-version" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Version
                </label>
                <input
                  id="rel-version"
                  type="text"
                  required
                  maxLength={32}
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="2.5.0"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#0B0F19] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label htmlFor="rel-build" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Build Number
                </label>
                <input
                  id="rel-build"
                  type="number"
                  required
                  min={1}
                  value={buildNumber}
                  onChange={(e) => setBuildNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#0B0F19] border border-white/10 rounded-lg text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label htmlFor="rel-channel" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Channel
                </label>
                <select
                  id="rel-channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ReleaseChannel)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white focus:outline-none focus:border-sky-400"
                >
                  <option value="stable">Stable</option>
                  <option value="beta">Beta</option>
                  <option value="alpha">Alpha</option>
                </select>
              </div>

              <div>
                <label htmlFor="rel-android" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Minimum Android
                </label>
                <input
                  id="rel-android"
                  type="text"
                  required
                  maxLength={40}
                  value={minAndroid}
                  onChange={(e) => setMinAndroid(e.target.value)}
                  placeholder="Android 10+"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label htmlFor="rel-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Update Title
                </label>
                <input
                  id="rel-title"
                  type="text"
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Synced Theater Queue & Blitz Chess Improvements"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label htmlFor="rel-summary" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Summary
                </label>
                <textarea
                  id="rel-summary"
                  required
                  rows={2}
                  maxLength={400}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Brief overview of what this Haven update brings to chat, calls, music, movies, and games."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label htmlFor="rel-changelog" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Changelog Items (one change per line)
                </label>
                <textarea
                  id="rel-changelog"
                  required
                  rows={5}
                  value={changelogText}
                  onChange={(e) => setChangelogText(e.target.value)}
                  placeholder={`Added frame-accurate seek sync for movie watch parties\nReduced voice call latency when switching between Wi-Fi and 5G\nFixed chess turn timer drift when resuming from background`}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 leading-relaxed"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-white/10">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLatest}
                  onChange={(e) => setIsLatest(e.target.checked)}
                  className="w-4 h-4 rounded border-white/20 bg-[#0B0F19] accent-sky-400"
                />
                <span>Set as latest recommended download</span>
              </label>

              <button
                type="submit"
                disabled={submittingRelease || uploadingApk}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span>
                  {submittingRelease
                    ? 'Saving...'
                    : editingRelease
                      ? 'Save Changes'
                      : 'Publish Update'}
                </span>
              </button>
            </div>
          </form>

          {/* Admin Triage for User Feedback */}
          <div className="pt-4">
            <h3 className="text-xl font-semibold text-white">Community Feedback Triage</h3>
            <p className="mt-1 text-sm text-slate-400">
              Bug reports and feature requests submitted by Haven users.
            </p>

            {feedbackList.length === 0 ? (
              <p className="mt-6 text-sm text-slate-400">No feedback reports submitted yet.</p>
            ) : (
              <div className="mt-6 divide-y divide-white/10 border-t border-b border-white/10">
                {feedbackList.map((item) => (
                  <div
                    key={item.id}
                    className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono">
                        <span className="text-slate-200">{item.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>v{item.releaseVersion}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatReleaseDate(item.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-sm text-slate-200 leading-relaxed">{item.message}</p>
                    </div>

                    <select
                      aria-label={`Triage status for ${item.authorName}`}
                      value={item.status}
                      onChange={(e) =>
                        void handleStatusChange(item.id, e.target.value as FeedbackStatus)
                      }
                      className="px-3 py-2 text-xs bg-[#111726] border border-white/10 rounded-lg text-slate-100 shrink-0 focus:outline-none focus:border-sky-400"
                    >
                      <option value="open">Status: Open</option>
                      <option value="planned">Status: Planned</option>
                      <option value="resolved">Status: Resolved</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Regular Signed-In Haven User: Feedback Form + Own Reports */
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleFeedbackSubmit}
            className="lg:col-span-7 rounded-xl border border-white/10 bg-[#111726] p-7 space-y-5"
          >
            <h3 className="text-lg font-semibold text-white">Send feedback or report a bug</h3>

            {fbError ? (
              <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {fbError}
              </div>
            ) : null}
            {fbSuccess ? (
              <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {fbSuccess}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="fb-category" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Topic
                </label>
                <select
                  id="fb-category"
                  value={fbCategory}
                  onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white focus:outline-none focus:border-sky-400"
                >
                  <option value="feature">Feature Request</option>
                  <option value="bug">Bug Report</option>
                  <option value="general">General Feedback</option>
                </select>
              </div>

              <div>
                <label htmlFor="fb-version" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Haven Version
                </label>
                <select
                  id="fb-version"
                  value={fbVersion}
                  onChange={(e) => setFbVersion(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white focus:outline-none focus:border-sky-400"
                >
                  <option value="General">General / All versions</option>
                  {releases.map((rel) => (
                    <option key={rel.id} value={rel.version}>
                      v{rel.version} ({rel.channel})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="fb-message" className="block text-xs font-medium text-slate-300 mb-1.5">
                Details
              </label>
              <textarea
                id="fb-message"
                required
                rows={4}
                maxLength={800}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Tell us what happened or what you'd love to see next in Haven..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F19] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            <button
              type="submit"
              disabled={fbSubmitting}
              className="px-5 py-2.5 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {fbSubmitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>

          <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#111726] p-7">
            <h3 className="text-lg font-semibold text-white">Your submitted reports</h3>
            {feedbackList.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                You haven&apos;t submitted any reports yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-white/10">
                {feedbackList.map((item) => (
                  <div key={item.id} className="py-4">
                    <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                      <span className="capitalize">
                        {item.category} · v{item.releaseVersion}
                      </span>
                      <span className="text-sky-300 capitalize">{item.status}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-200 leading-relaxed">{item.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
