import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeatureShowcase } from './components/FeatureShowcase';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { InstallGuide } from './components/InstallGuide';
import { ReleaseHub } from './components/ReleaseHub';
import { ReleaseStudio } from './components/ReleaseStudio';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  OWNER_ADMIN_EMAIL,
} from './lib/firebase';
import type { FeedbackReport, HavenRelease } from './types/haven';

function HavenPortal() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [releases, setReleases] = useState<HavenRelease[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(true);
  const [feedbackList, setFeedbackList] = useState<FeedbackReport[]>([]);
  const [editingRelease, setEditingRelease] = useState<HavenRelease | null>(null);

  // Track Firebase auth state and verify admin status
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setAuthLoading(false);
        return;
      }

      if (currentUser.email === OWNER_ADMIN_EMAIL && currentUser.emailVerified) {
        setIsAdmin(true);
        setAuthLoading(false);
        return;
      }

      try {
        const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAdmin(adminDoc.exists() && currentUser.emailVerified);
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to public Haven releases (sorted newest first by buildNumber)
  useEffect(() => {
    const releasesQuery = query(
      collection(db, 'releases'),
      where('channel', 'in', ['stable', 'beta', 'alpha']),
    );

    const unsubscribe = onSnapshot(
      releasesQuery,
      (snapshot) => {
        const items: HavenRelease[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            version: String(data.version ?? ''),
            buildNumber: Number(data.buildNumber ?? 1),
            channel: data.channel ?? 'stable',
            title: String(data.title ?? ''),
            summary: String(data.summary ?? ''),
            changelog: Array.isArray(data.changelog) ? data.changelog.map(String) : [],
            apkSource: data.apkSource === 'external' ? 'external' : 'uploaded',
            apkFileName: String(data.apkFileName ?? 'haven.apk'),
            apkDownloadUrl: String(data.apkDownloadUrl ?? ''),
            apkFileId: String(data.apkFileId ?? ''),
            apkSizeBytes: Number(data.apkSizeBytes ?? 0),
            sha256: String(data.sha256 ?? ''),
            minAndroid: String(data.minAndroid ?? 'Android 10+'),
            isLatest: Boolean(data.isLatest),
            authorUid: String(data.authorUid ?? ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        items.sort((a, b) => b.buildNumber - a.buildNumber);
        setReleases(items);
        setReleasesLoading(false);
      },
      (error) => {
        setReleasesLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'releases');
      },
    );

    return () => unsubscribe();
  }, []);

  // Subscribe to feedback when authenticated (admin sees all; users see their own)
  useEffect(() => {
    if (authLoading || !user) {
      setFeedbackList([]);
      return;
    }

    const fbQuery = isAdmin
      ? query(collection(db, 'feedback'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'feedback'), where('authorUid', '==', user.uid));

    const unsubscribe = onSnapshot(
      fbQuery,
      (snapshot) => {
        const items: FeedbackReport[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Haven User'),
            category: data.category ?? 'general',
            releaseVersion: String(data.releaseVersion ?? 'General'),
            message: String(data.message ?? ''),
            status: data.status ?? 'open',
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        items.sort((a, b) => {
          const aMs = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const bMs = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return bMs - aMs;
        });
        setFeedbackList(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'feedback');
      },
    );

    return () => unsubscribe();
  }, [user, isAdmin, authLoading]);

  const latestRelease = useMemo(() => {
    if (releases.length === 0) return null;
    return releases.find((r) => r.isLatest) ?? releases[0];
  }, [releases]);

  const handleDeleteRelease = async (release: HavenRelease) => {
    if (!user || !isAdmin) return;

    try {
      if (release.apkSource === 'uploaded' && release.apkFileId) {
        if (release.apkFileId.startsWith('apk_')) {
          const manifestRef = doc(db, 'apkFiles', release.apkFileId);
          const manifestSnap = await getDoc(manifestRef);
          if (manifestSnap.exists()) {
            const totalParts = Number(manifestSnap.data().totalParts ?? 0);
            for (let start = 0; start < totalParts; start += 400) {
              const batch = writeBatch(db);
              const end = Math.min(totalParts, start + 400);
              for (let i = start; i < end; i++) {
                batch.delete(doc(db, 'apkFiles', release.apkFileId, 'parts', `part_${i}`));
              }
              await batch.commit();
            }
            await deleteDoc(manifestRef);
          }
        } else {
          const idToken = await user.getIdToken();
          await fetch(`/api/apks/${encodeURIComponent(release.apkFileId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${idToken}` },
          });
        }
      }

      await deleteDoc(doc(db, 'releases', release.id));
      if (editingRelease?.id === release.id) {
        setEditingRelease(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `releases/${release.id}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090F] text-slate-100">
      <Header latestRelease={latestRelease} />

      <main className="flex-1">
        <HeroSection latestRelease={latestRelease} loading={releasesLoading} />
        <FeatureShowcase />
        <ReleaseHub
          releases={releases}
          latestRelease={latestRelease}
          loading={releasesLoading}
          isAdmin={isAdmin}
          onEditRelease={(rel) => setEditingRelease(rel)}
          onDeleteRelease={handleDeleteRelease}
        />
        <InstallGuide />
        <ReleaseStudio
          user={user}
          authLoading={authLoading}
          isAdmin={isAdmin}
          releases={releases}
          feedbackList={feedbackList}
          editingRelease={editingRelease}
          onCancelEdit={() => setEditingRelease(null)}
        />
      </main>

      <footer className="border-t border-white/10 py-10">
        <div className="mx-auto max-w-6xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/image_58fba031.png"
              alt="Haven"
              width={24}
              height={24}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover border border-white/15"
            />
            <span>Haven — Official Android Updates & Releases</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-slate-200 transition-colors">
              Features
            </a>
            <a href="#updates" className="hover:text-slate-200 transition-colors">
              Updates
            </a>
            <a href="#install" className="hover:text-slate-200 transition-colors">
              Install Guide
            </a>
            <a href="#studio" className="hover:text-slate-200 transition-colors">
              Release Studio
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HavenPortal />
    </ErrorBoundary>
  );
}
