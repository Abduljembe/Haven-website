/**
 * Security Rules Verification Suite (Payload-First TDD Spec)
 * Documents the 12 adversarial payloads from security_spec.md and expected PERMISSION_DENIED outcomes.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Unauthenticated release create',
    collectionPath: 'releases/rel_unauth',
    operation: 'create',
    payload: { version: '2.5.0', title: 'Hijack' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Non-admin release create',
    collectionPath: 'releases/rel_nonadmin',
    operation: 'create',
    payload: { version: '2.5.0', channel: 'stable', title: 'Unauthorized' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified admin email spoof',
    collectionPath: 'releases/rel_spoof',
    operation: 'create',
    payload: { version: '2.5.0', channel: 'stable', authorUid: 'spoof-uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field injection on release',
    collectionPath: 'releases/rel_shadow',
    operation: 'create',
    payload: { version: '2.5.0', isVerifiedOfficial: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized document ID poisoning',
    collectionPath: `releases/${'a'.repeat(200)}`,
    operation: 'create',
    payload: { version: '2.5.0' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client timestamp forgery',
    collectionPath: 'releases/rel_time',
    operation: 'create',
    payload: { version: '2.5.0', createdAt: '1999-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable authorUid tampering',
    collectionPath: 'releases/rel_immutable',
    operation: 'update',
    payload: { authorUid: 'attacker-uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Changelog array poisoning',
    collectionPath: 'releases/rel_array',
    operation: 'create',
    payload: { changelog: [12345] },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Self-assigned admin escalation',
    collectionPath: 'admins/attacker_uid',
    operation: 'create',
    payload: { role: 'admin', addedBy: 'attacker_uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Feedback status bypass by author',
    collectionPath: 'feedback/rep_bypass',
    operation: 'create',
    payload: { status: 'resolved', message: 'Force resolve' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-user feedback read',
    collectionPath: 'feedback/user_a_report',
    operation: 'get',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded feedback list scrape',
    collectionPath: 'feedback',
    operation: 'list',
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
];
