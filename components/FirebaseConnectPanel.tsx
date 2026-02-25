
// components/FirebaseConnectPanel.tsx
import React, { useMemo, useState } from "react";
import {
  FirebaseWebConfig,
  clearFirebaseConfigFromLocalStorage,
  initFirebaseAndFirestore,
  loadFirebaseConfigFromLocalStorage,
  saveFirebaseConfigToLocalStorage,
  validateFirebaseConfig,
} from "./services/firebase";

type Props = {
  onConnected?: () => void;
};

const FirebaseConnectPanel: React.FC<Props> = ({ onConnected }) => {
  const saved = loadFirebaseConfigFromLocalStorage();

  const [cfg, setCfg] = useState<FirebaseWebConfig>({
  
  apiKey: "AIzaSyDG9xKL3T6etYPsp9aOTJwVT5pQFdgc1do",
  authDomain: "taegen-web.firebaseapp.com",
  projectId: "taegen-web",
  storageBucket: "taegen-web.firebasestorage.app",
  messagingSenderId: "454869448459",
  appId: "1:454869448459:web:0a82d5e66da23322b5940e",
  measurementId: "G-L4FNQDHLNZ"
  });

  const check = useMemo(() => validateFirebaseConfig(cfg), [cfg]);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSaveAndTest = () => {
    setStatus(null);

    const v = validateFirebaseConfig(cfg);
    if (!v.ok) {
      setStatus({ ok: false, msg: `Faltan campos: ${v.missing.join(", ")}` });
      return;
    }

    saveFirebaseConfigToLocalStorage(cfg);

    const res = initFirebaseAndFirestore();
    if (!res.ok) {
      setStatus({ ok: false, msg: res.error || "No se pudo conectar." });
      return;
    }

    setStatus({ ok: true, msg: "✅ Conectado a Firestore correctamente." });
    if (onConnected) onConnected();
  };

  const handleReset = () => {
    clearFirebaseConfigFromLocalStorage();
    setCfg({
      apiKey: "",
      authDomain: "",
      projectId: "",
      storageBucket: "",
      messagingSenderId: "",
      appId: "",
      measurementId: "",
    });
    setStatus({ ok: true, msg: "Listo. Configuración borrada." });
  };

  return (
    <div className="bg-yellow-50 border-4 border-black rounded-[28px] p-6 space-y-4 shadow-[8px_8px_0px_rgba(0,0,0,1)] animate-fade-in">
      <h3 className="font-black uppercase text-lg">Conectar Firebase (Nube)</h3>
      <p className="text-xs font-bold text-slate-600">
        Pegá los datos del Firebase Web App (Firebase Console → Project settings → Your apps → Web).
      </p>

      <div className="grid md:grid-cols-2 gap-3">
        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="apiKey" value={cfg.apiKey} onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })} />
        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="authDomain" value={cfg.authDomain} onChange={(e) => setCfg({ ...cfg, authDomain: e.target.value })} />
        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="projectId" value={cfg.projectId} onChange={(e) => setCfg({ ...cfg, projectId: e.target.value })} />
        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="appId" value={cfg.appId} onChange={(e) => setCfg({ ...cfg, appId: e.target.value })} />

        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="storageBucket (opcional)" value={cfg.storageBucket || ""} onChange={(e) => setCfg({ ...cfg, storageBucket: e.target.value })} />
        <input className="bg-white border-2 border-black rounded-xl p-3 font-bold text-xs"
          placeholder="messagingSenderId (opcional)" value={cfg.messagingSenderId || ""} onChange={(e) => setCfg({ ...cfg, messagingSenderId: e.target.value })} />
      </div>

      {!check.ok && (
        <div className="bg-red-100 border-2 border-black rounded-xl p-3 text-xs font-black">
          Faltan: {check.missing.join(", ")}
        </div>
      )}

      {status && (
        <div className={`${status.ok ? "bg-emerald-100" : "bg-red-100"} border-2 border-black rounded-xl p-3 text-xs font-black`}>
          {status.msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <button
          onClick={handleSaveAndTest}
          className="bg-black text-white border-4 border-black px-4 py-2 rounded-xl font-black uppercase text-xs shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none hover:bg-emerald-600 transition-colors"
        >
          Guardar y Probar
        </button>

        <button
          onClick={handleReset}
          className="bg-white text-black border-4 border-black px-4 py-2 rounded-xl font-black uppercase text-xs shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none hover:bg-slate-100"
        >
          Borrar Config
        </button>
      </div>
    </div>
  );
};

export default FirebaseConnectPanel;
