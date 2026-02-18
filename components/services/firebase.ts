
// services/firebase.ts
import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getFirestore, Firestore } from "firebase/firestore";

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
};

const STORAGE_KEY = "taegen_firebase_config_v1";

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

function isBrowser() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

/**
 * Lee variables VITE_* si existen, pero sin romper si import.meta.env no existe.
 * En AI Studio compartido, a veces no existe.
 */
function readEnvConfigSafe(): Partial<FirebaseWebConfig> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const meta: any = (import.meta as any) ?? {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const env: any = meta?.env ?? {};

    return {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
    };
  } catch {
    return {};
  }
}

export function saveFirebaseConfigToLocalStorage(config: FirebaseWebConfig) {
  if (!isBrowser()) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function loadFirebaseConfigFromLocalStorage(): FirebaseWebConfig | null {
  if (!isBrowser()) return null;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as FirebaseWebConfig;
  } catch {
    return null;
  }
}

export function clearFirebaseConfigFromLocalStorage() {
  if (!isBrowser()) return;
  localStorage.removeItem(STORAGE_KEY);
}

/** Validación mínima */
export function validateFirebaseConfig(config: Partial<FirebaseWebConfig>) {
  const missing: string[] = [];
  if (!config.apiKey || !String(config.apiKey).trim()) missing.push("apiKey");
  if (!config.authDomain || !String(config.authDomain).trim()) missing.push("authDomain");
  if (!config.projectId || !String(config.projectId).trim()) missing.push("projectId");
  if (!config.appId || !String(config.appId).trim()) missing.push("appId");

  return { ok: missing.length === 0, missing };
}

/**
 * Mejor config disponible:
 * 1) localStorage (funciona en cualquier dispositivo)
 * 2) env vars (si existen)
 */
export function getBestFirebaseConfig(): FirebaseWebConfig | null {
  const fromLS = loadFirebaseConfigFromLocalStorage();
  if (fromLS) return fromLS;

  const fromEnv = readEnvConfigSafe();
  const check = validateFirebaseConfig(fromEnv);
  if (check.ok) return fromEnv as FirebaseWebConfig;

  return null;
}

/**
 * Inicializa Firebase/Firestore SOLO si hay config válida.
 * Devuelve resultado controlado para mostrar en UI.
 */
export function initFirebaseAndFirestore(): {
  ok: boolean;
  app?: FirebaseApp;
  db?: Firestore;
  error?: string;
  missing?: string[];
} {
  const config = getBestFirebaseConfig();

  if (!config) {
    const envTry = readEnvConfigSafe();
    const check = validateFirebaseConfig(envTry);

    return {
      ok: false,
      error:
        "Falta configuración de Firebase. Debés conectar Firebase (desde la pantalla) o configurar variables VITE_*.",
      missing: check.missing.length ? check.missing : ["apiKey", "authDomain", "projectId", "appId"],
    };
  }

  const check = validateFirebaseConfig(config);
  if (!check.ok) {
    return { ok: false, error: "Configuración inválida. Revisá los campos.", missing: check.missing };
  }

  try {
    if (!getApps().length) {
      app = initializeApp(config);
    } else {
      app = getApps()[0]!;
    }
    db = getFirestore(app);

    return { ok: true, app, db };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `Error al inicializar Firebase/Firestore: ${msg}` };
  }
}

/** Para usar Firestore sin repetir init */
export function getFirestoreDbOrThrow(): Firestore {
  if (db) return db;

  const res = initFirebaseAndFirestore();
  if (!res.ok || !res.db) {
    throw new Error(res.error || "Firestore no está disponible");
  }
  return res.db;
}
