
// services/cloudStore.ts
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { getFirestoreDbOrThrow } from "./firebase";

/**
 * Guardamos TODO el estado de TAEGEN en un solo documento:
 * taegen_state/default
 *
 * Esto es ideal para tesis/prototipo (simple y robusto).
 */

export type TaegenCloudState = {
  version: number;
  updatedAt?: unknown;
  payload: unknown; // acá guardás tu state completo (teachers, courses, etc.)
};

const COLLECTION = "taegen_state";
const DOC_ID = "default";

export function cloudIsAvailable(): boolean {
  try {
    getFirestoreDbOrThrow();
    return true;
  } catch {
    return false;
  }
}

export async function saveStateToCloud(payload: unknown) {
  const db = getFirestoreDbOrThrow();
  const ref = doc(db, COLLECTION, DOC_ID);

  const data: TaegenCloudState = {
    version: 1,
    updatedAt: serverTimestamp(),
    payload,
  };

  await setDoc(ref, data, { merge: true });
}

export async function loadStateFromCloud(): Promise<TaegenCloudState | null> {
  const db = getFirestoreDbOrThrow();
  const ref = doc(db, COLLECTION, DOC_ID);
  const snap = await getDoc(ref);

  if (!snap.exists()) return null;
  return snap.data() as TaegenCloudState;
}
