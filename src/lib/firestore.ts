import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type { Project, Observation, Harm, Criterion, Strategy, StrategyApproach } from './types';

// Helper to convert Firestore timestamps to Dates
function convertTimestamp(timestamp: Timestamp | Date | undefined): Date {
  if (!timestamp) return new Date();
  if (timestamp instanceof Timestamp) {
    return timestamp.toDate();
  }
  return timestamp;
}

// Oldest first. Records saved before createdAt was added come first, in the order Firestore returns them.
function sortByCreatedAt<T extends { data(): { createdAt?: Timestamp } }>(docs: T[]): T[] {
  const time = (d: T) => d.data().createdAt?.toMillis() ?? 0;
  return [...docs].sort((a, b) => time(a) - time(b));
}

// ============ PROJECTS ============

export async function getProjects(userId: string): Promise<Project[]> {
  if (!db) throw new Error('Firestore not initialized');

  // Note: Using only where() to avoid needing a composite index
  // Sort client-side instead
  const q = query(
    collection(db, 'projects'),
    where('userId', '==', userId)
  );

  const snapshot = await getDocs(q);
  const projects = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    createdAt: convertTimestamp(doc.data().createdAt),
    updatedAt: convertTimestamp(doc.data().updatedAt),
  })) as Project[];

  // Sort by updatedAt descending client-side
  return projects.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function getProject(projectId: string): Promise<Project | null> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'projects', projectId);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) return null;

  return {
    id: docSnap.id,
    ...docSnap.data(),
    createdAt: convertTimestamp(docSnap.data().createdAt),
    updatedAt: convertTimestamp(docSnap.data().updatedAt),
  } as Project;
}

export async function createProject(userId: string, name: string): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = await addDoc(collection(db, 'projects'), {
    userId,
    name,
    tags: [],
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return docRef.id;
}

export async function updateProject(projectId: string, data: Partial<Project>): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'projects', projectId);
  await updateDoc(docRef, {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteProject(projectId: string): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  // Delete all related data first
  await deleteObservationsByProject(projectId);
  await deleteHarmsByProject(projectId);
  await deleteCriteriaByProject(projectId);
  await deleteStrategiesByProject(projectId);

  const docRef = doc(db, 'projects', projectId);
  await deleteDoc(docRef);
}

// ============ OBSERVATIONS ============

export async function getObservations(projectId: string): Promise<Observation[]> {
  if (!db) throw new Error('Firestore not initialized');

  const q = query(
    collection(db, 'observations'),
    where('projectId', '==', projectId)
  );

  const snapshot = await getDocs(q);
  const observations = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    createdAt: convertTimestamp(doc.data().createdAt),
  })) as Observation[];

  return observations.sort((a, b) => {
    // Sort by order if present, otherwise fall back to createdAt
    const orderA = a.order ?? a.createdAt.getTime();
    const orderB = b.order ?? b.createdAt.getTime();
    return orderA - orderB;
  });
}

// An id to use before the observation is saved, so its card can show right away
export function newObservationId(): string {
  if (!db) throw new Error('Firestore not initialized');
  return doc(collection(db, 'observations')).id;
}

export async function createObservation(projectId: string, content: string, title?: string, order?: number, id?: string): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');

  const data: Record<string, unknown> = {
    projectId,
    content,
    order: order ?? Date.now(),
    createdAt: serverTimestamp(),
  };

  if (title) {
    data.title = title;
  }

  const docRef = id ? doc(db, 'observations', id) : doc(collection(db, 'observations'));
  await setDoc(docRef, data);

  // Update project timestamp (non-blocking — don't fail the observation if this errors)
  updateProject(projectId, {}).catch(e => console.error('Failed to update project timestamp:', e));

  return docRef.id;
}

export async function updateObservation(observationId: string, data: Partial<{ content: string; title: string; order: number; archived: boolean }>): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'observations', observationId);
  await updateDoc(docRef, data);
}

export async function deleteObservation(observationId: string): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'observations', observationId);
  await deleteDoc(docRef);
}

export async function updateObservationOrder(updates: { id: string; order: number }[]): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const batch = writeBatch(db);
  for (const { id, order } of updates) {
    batch.update(doc(db, 'observations', id), { order });
  }
  await batch.commit();
}

async function deleteObservationsByProject(projectId: string): Promise<void> {
  if (!db) return;

  const q = query(collection(db, 'observations'), where('projectId', '==', projectId));
  const snapshot = await getDocs(q);

  await Promise.all(snapshot.docs.map(doc => deleteDoc(doc.ref)));
}

// ============ HARMS ============

export async function getHarms(projectId: string): Promise<Harm[]> {
  if (!db) throw new Error('Firestore not initialized');

  const q = query(
    collection(db, 'harms'),
    where('projectId', '==', projectId)
  );

  const snapshot = await getDocs(q);
  const harms = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    createdAt: convertTimestamp(doc.data().createdAt),
  })) as Harm[];

  return harms.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function createHarm(projectId: string, observationIds: string[], content: string): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = await addDoc(collection(db, 'harms'), {
    projectId,
    observationIds,
    content,
    createdAt: serverTimestamp(),
  });

  updateProject(projectId, {}).catch(e => console.error('Failed to update project timestamp:', e));

  return docRef.id;
}

export async function updateHarm(harmId: string, data: Partial<{ content: string }>): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'harms', harmId);
  await updateDoc(docRef, data);
}

export async function deleteHarm(harmId: string): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'harms', harmId);
  await deleteDoc(docRef);
}

async function deleteHarmsByProject(projectId: string): Promise<void> {
  if (!db) return;

  const q = query(collection(db, 'harms'), where('projectId', '==', projectId));
  const snapshot = await getDocs(q);

  await Promise.all(snapshot.docs.map(doc => deleteDoc(doc.ref)));
}

// ============ CRITERIA ============

export async function getCriteria(projectId: string): Promise<Criterion[]> {
  if (!db) throw new Error('Firestore not initialized');

  const q = query(
    collection(db, 'criteria'),
    where('projectId', '==', projectId)
  );

  const snapshot = await getDocs(q);
  return sortByCreatedAt(snapshot.docs).map(doc => ({
    id: doc.id,
    ...doc.data(),
  })) as Criterion[];
}

export async function createCriterion(projectId: string, harmId: string, content: string): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = await addDoc(collection(db, 'criteria'), {
    projectId,
    harmId,
    content,
    createdAt: serverTimestamp(),
  });

  updateProject(projectId, {}).catch(e => console.error('Failed to update project timestamp:', e));

  return docRef.id;
}

export async function updateCriterion(criterionId: string, data: Partial<{ content: string }>): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'criteria', criterionId);
  await updateDoc(docRef, data);
}

export async function deleteCriterion(criterionId: string): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'criteria', criterionId);
  await deleteDoc(docRef);
}

async function deleteCriteriaByProject(projectId: string): Promise<void> {
  if (!db) return;

  const q = query(collection(db, 'criteria'), where('projectId', '==', projectId));
  const snapshot = await getDocs(q);

  await Promise.all(snapshot.docs.map(doc => deleteDoc(doc.ref)));
}

// ============ STRATEGIES ============

export async function getStrategies(projectId: string): Promise<Strategy[]> {
  if (!db) throw new Error('Firestore not initialized');

  const q = query(
    collection(db, 'strategies'),
    where('projectId', '==', projectId)
  );

  const snapshot = await getDocs(q);
  return sortByCreatedAt(snapshot.docs).map(doc => ({
    id: doc.id,
    ...doc.data(),
  })) as Strategy[];
}

export async function createStrategy(
  projectId: string,
  criterionId: string,
  content: string,
  approach?: StrategyApproach
): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');

  const data: Record<string, unknown> = {
    projectId,
    criterionId,
    content,
    createdAt: serverTimestamp(),
  };

  // Only add the approach if it's defined (Firestore doesn't allow undefined values)
  if (approach) {
    data.approach = approach;
  }

  const docRef = await addDoc(collection(db, 'strategies'), data);

  updateProject(projectId, {}).catch(e => console.error('Failed to update project timestamp:', e));

  return docRef.id;
}

export async function updateStrategy(strategyId: string, data: Partial<{ content: string }>): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'strategies', strategyId);
  await updateDoc(docRef, data);
}

export async function deleteStrategy(strategyId: string): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');

  const docRef = doc(db, 'strategies', strategyId);
  await deleteDoc(docRef);
}

async function deleteStrategiesByProject(projectId: string): Promise<void> {
  if (!db) return;

  const q = query(collection(db, 'strategies'), where('projectId', '==', projectId));
  const snapshot = await getDocs(q);

  await Promise.all(snapshot.docs.map(doc => deleteDoc(doc.ref)));
}
