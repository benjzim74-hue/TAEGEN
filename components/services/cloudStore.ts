
// services/cloudStore.ts

/**
 * Guardamos TODO el estado de TAEGEN en el servidor local (server.ts)
 * que actúa como base de datos persistente (db.json).
 */

export type TaegenCloudState = {
  version: number;
  updatedAt?: string;
  payload: unknown; // teachers, courses, etc.
};

export function cloudIsAvailable(): boolean {
  return true; // Siempre disponible en modo Full-Stack
}

export async function saveStateToCloud(payload: unknown) {
  try {
    await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    console.error("Error saving to server:", e);
  }
}

export async function loadStateFromCloud(): Promise<TaegenCloudState | null> {
  try {
    const res = await fetch('/api/state');
    if (!res.ok) return null;
    const data = await res.json();
    
    // El servidor devuelve el objeto de estado directo (teachers, courses, etc.)
    // Adaptamos al formato TaegenCloudState que espera la App
    return {
        version: 1,
        updatedAt: new Date().toISOString(),
        payload: data
    };
  } catch (e) {
    console.error("Error loading from server:", e);
    return null;
  }
}
