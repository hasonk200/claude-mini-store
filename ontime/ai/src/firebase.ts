/**
 * Admin clients ONLY for the two fixed projects. Use the data repository for
 * OnTime documents, never a client-supplied project, path or uid. Initialising
 * an app here does not create or change any project/identity/cloud resource.
 */
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export const ORBIT_PROJECT = 'dicky-orbit-notes-2026';
export const ONTIME_PROJECT = 'dicky-quota-tracker-2026';
/** The AI's own journal, grants and backups live in this named database, never
 * in Orbit's (default) database, so the runtime identity's IAM can be limited
 * to it. A missing database fails closed; there is no fallback to (default). */
export const JOURNAL_DATABASE = 'ontime-assistant';

function appFor(projectId: string, name: string) {
  const found = getApps().find(a => a.name === name);
  if (found && found.options.projectId !== projectId) throw new Error('Unexpected Firebase Admin project.');
  return found ?? initializeApp({ projectId }, name);
}

export function getFirebaseServices() {
  const orbit = appFor(ORBIT_PROJECT, 'ontime-ai-orbit');
  const ontime = appFor(ONTIME_PROJECT, 'ontime');
  return { orbitDb: getFirestore(orbit, JOURNAL_DATABASE), ontimeDb: getFirestore(ontime), ontimeAuth: getAuth(ontime) };
}

