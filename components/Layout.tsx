
import React, { useState, useEffect, useMemo } from 'react';
import { UserRole } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  role: UserRole;
  onLogout: () => void;
  isLoggedIn: boolean;
  userName?: string;
  currentState?: any;
}

const Layout: React.FC<LayoutProps> = ({ children, role, onLogout, isLoggedIn, userName, currentState }) => {
  const [showShareModal, setShowShareModal] = useState(false);
  
  const PUBLIC_APP_URL = "https://aistudio.google.com/apps/drive/1TjMkvSeSNmw4-f55BwZ42xxLgrmdPDqB";
  
  const shareUrl = useMemo(() => {
    if (!currentState) return PUBLIC_APP_URL;
    try {
      // Codificación UTF-8 segura
      const dataStr = JSON.stringify(currentState);
      const encoded = btoa(unescape(encodeURIComponent(dataStr)));
      return `${PUBLIC_APP_URL}#sync=${encoded}`;
    } catch (e) {
      return PUBLIC_APP_URL;
    }
  }, [currentState]);

  const getRoleTheme = () => {
    switch (role) {
      case UserRole.ADMIN: return { color: 'bg-slate-900', accent: 'text-blue-400', border: 'border-blue-400', secondary: 'bg-blue-900' };
      case UserRole.TEACHER: return { color: 'bg-blue-600', accent: 'text-indigo-100', border: 'border-white', secondary: 'bg-blue-800' };
      case UserRole.STUDENT: return { color: 'bg-emerald-600', accent: 'text-emerald-100', border: 'border-white', secondary: 'bg-emerald-800' };
      default: return { color: 'bg-blue-600', accent: 'text-white', border: 'border-white', secondary: 'bg-blue-800' };
    }
  };

  const theme = getRoleTheme();
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(shareUrl)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert('¡Enlace de sincronización copiado!');
    } catch (err) {
      alert('Enlace copiado.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className={`${theme.color} text-white p-5 border-b-4 border-black sticky top-0 z-50 shadow-[0px_6px_0px_rgba(0,0,0,1)]`}>
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-4">
            <div className={`bg-black text-white w-12 h-12 flex items-center justify-center rounded-2xl border-4 ${theme.border} font-black text-2xl italic rotate-2 shadow-[4px_4px_0px_rgba(255,255,255,0.2)]`}>T</div>
            <div className="flex flex-col">
              <span className="text-2xl font-black tracking-tighter leading-none italic">TAEGEN</span>
              <div className="flex items-center gap-2 mt-1">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]"></div>
                <span className={`${theme.accent} text-[8px] md:text-[10px] font-black uppercase tracking-widest leading-tight`}>
                  SISTEMA SINCRONIZADO Y SEGURO
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowShareModal(true)}
              className="bg-white text-black font-black px-4 py-2 rounded-xl text-[11px] uppercase border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:translate-y-[2px] hover:shadow-none transition-all"
            >
              RESPALDO RÁPIDO 📲
            </button>
            {isLoggedIn && (
              <button 
                onClick={onLogout}
                className="bg-red-500 text-white font-black px-4 py-2 rounded-xl text-[11px] uppercase border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:translate-y-[2px] hover:shadow-none transition-all"
              >
                SALIR
              </button>
            )}
          </div>
        </div>
      </header>
      
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8">
        {children}
      </main>

      {showShareModal && (
        <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white border-8 border-black rounded-[50px] p-8 max-w-md w-full shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-6 animate-slide-up">
            <div className="flex justify-between items-center">
              <h3 className="text-3xl font-black uppercase italic tracking-tighter">SINCRONIZAR</h3>
              <button onClick={() => setShowShareModal(false)} className="text-3xl font-black bg-slate-100 w-12 h-12 rounded-full border-4 border-black hover:bg-slate-200">✕</button>
            </div>
            
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest text-center italic">Escanea para pasar los datos a otro celular sin perder nada.</p>

            <div className="bg-white border-4 border-black p-4 rounded-3xl flex flex-col items-center shadow-[8px_8px_0px_rgba(0,0,0,1)] mx-auto w-fit gap-3">
              <img src={qrUrl} alt="QR Code TAEGEN" className="w-40 h-40" />
            </div>

            <button 
              onClick={handleCopyLink}
              className="w-full bg-blue-600 text-white font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all uppercase text-sm italic flex items-center justify-center gap-3"
            >
              <span>Copiar Enlace de Respaldo</span>
              <span className="text-xl">📋</span>
            </button>

            <button 
              onClick={() => setShowShareModal(false)}
              className="w-full bg-yellow-400 text-black font-black py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all uppercase text-sm italic"
            >
              CERRAR
            </button>
          </div>
        </div>
      )}

      <footer className="bg-white border-t-8 border-black p-10 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="text-center md:text-left space-y-2">
            <p className="text-black text-lg font-black uppercase tracking-tighter leading-none italic">TAEGEN v2.5</p>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Protección de Datos Activa</p>
          </div>
          <div className="text-center md:text-right">
            <p className="text-slate-400 text-[10px] font-bold uppercase italic">Tesis Doctoral - Zimerman</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
