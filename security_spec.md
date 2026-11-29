# Haven App Release Portal — Security Specification

## 1. Data Invariants
1. **Release Publishing Authority**: Only verified Haven administrators (bootstrapped owner `abduljembe@gmail.com` with `email_verified == true`, or UIDs registered in `/admins/{uid}`) may create, update, or delete `/releases/{releaseId}` documents.
2. **Release Schema & Boundary Integrity**: Every release document must include exact required keys (`hasAll` + `hasOnly`), valid semantic version format, bounded changelog array (`<= 25` entries, first element string `<= 280` chars), valid channel (`stable | beta | alpha`), server timestamps (`request.time`), and `authorUid == request.auth.uid` on creation.
3. **PII Isolation**: No email addresses, phone numbers, or private user data are stored in `/releases` or `/feedback`. Publicly readable `/releases` contain strictly product release metadata.
4. **Feedback Ownership & Triage Isolation**: Authenticated verified users may create `/feedback/{reportId}` only with `authorUid == request.auth.uid` and initial `status == 'open'`. Regular users cannot change `status` to `planned`/`resolved` or read other users' feedback; only admins can triage `status` or list all feedback.
5. **Path Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `size <= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Release Create**: Anonymous caller attempts `setDoc('/releases/rel1', validRelease)` -> DENIED (`isAdmin()` fails).
2. **Non-Admin Release Create**: Verified regular user attempts `setDoc('/releases/rel1', validRelease)` -> DENIED (`isAdmin()` fails).
3. **Unverified Admin Email Spoof**: Caller has `email == 'abduljembe@gmail.com'` with `email_verified == false` -> DENIED.
4. **Shadow Field Injection on Release**: Admin attempts to add `{ ..., isVerifiedOfficial: true }` -> DENIED (`hasOnly` rejects shadow field).
5. **Oversized Document ID Poisoning**: Admin attempts `setDoc('/releases/' + 'a'.repeat(200), validRelease)` -> DENIED (`isValidId` rejects >128 chars).
6. **Client Timestamp Forgery**: Admin sends `createdAt: Timestamp(1999-01-01)` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time`).
7. **Immutable Field Tampering**: Admin attempts to update `authorUid` or `createdAt` on an existing release -> DENIED.
8. **Changelog Array Poisoning**: Admin passes `changelog: [12345]` or `26` items -> DENIED (`size <= 25`, `changelog[0] is string`).
9. **Self-Assigned Admin Escalation**: Non-owner user attempts `setDoc('/admins/' + uid, { role: 'admin', ... })` -> DENIED.
10. **Feedback Status Bypass by Author**: Regular user creates feedback with `status: 'resolved'` or updates `status` -> DENIED (`status == 'open'` required on create, admin-only on update).
11. **Cross-User Feedback Read**: User B attempts `getDoc('/feedback/userAReport')` -> DENIED (`existing().authorUid == request.auth.uid` fails).
12. **Unbounded Feedback List Scrape**: Regular user attempts `getDocs(collection(db, 'feedback'))` without `where('authorUid', '==', uid)` -> DENIED (`resource.data.authorUid == request.auth.uid`).
