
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
  const [showTermsModal, setShowTermsModal] = useState(false);
  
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
      <header className={`${theme.color} text-white p-3 md:p-5 border-b-4 border-black sticky top-0 z-50 shadow-[0px_6px_0px_rgba(0,0,0,1)]`}>
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2 md:gap-4">
            <div className={`bg-black text-white w-8 h-8 md:w-12 md:h-12 flex items-center justify-center rounded-xl md:rounded-2xl border-2 md:border-4 ${theme.border} font-black text-lg md:text-2xl italic rotate-2 shadow-[2px_2px_0px_rgba(255,255,255,0.2)] md:shadow-[4px_4px_0px_rgba(255,255,255,0.2)]`}>T</div>
            <div className="flex flex-col">
              <span className="text-lg md:text-2xl font-black tracking-tighter leading-none italic">TAEGEN</span>
              <div className="flex items-center gap-1 md:gap-2 mt-0.5 md:mt-1">
                <div className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]"></div>
                <span className={`${theme.accent} text-[6px] md:text-[10px] font-black uppercase tracking-widest leading-tight`}>
                  TRIADA AUMENTADA EDUCATIVA ASISTIDA POR I.A.G.
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            <button 
              onClick={() => setShowShareModal(true)}
              className="bg-white text-black font-black px-2 py-1 md:px-4 md:py-2 rounded-lg md:rounded-xl text-[9px] md:text-[11px] uppercase border-2 border-black shadow-[2px_2px_0px_rgba(0,0,0,1)] md:shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:translate-y-[2px] hover:shadow-none transition-all"
            >
              RESPALDO 📲
            </button>
            {isLoggedIn && (
              <button 
                onClick={onLogout}
                className="bg-red-500 text-white font-black px-2 py-1 md:px-4 md:py-2 rounded-lg md:rounded-xl text-[9px] md:text-[11px] uppercase border-2 border-black shadow-[2px_2px_0px_rgba(0,0,0,1)] md:shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:translate-y-[2px] hover:shadow-none transition-all"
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
          <div className="bg-white border-4 md:border-8 border-black rounded-[30px] md:rounded-[50px] p-6 md:p-8 max-w-md w-full shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-6 animate-slide-up">
            <div className="flex justify-between items-center">
              <h3 className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter">SINCRONIZAR</h3>
              <button onClick={() => setShowShareModal(false)} className="text-2xl md:text-3xl font-black bg-slate-100 w-10 h-10 md:w-12 md:h-12 rounded-full border-4 border-black hover:bg-slate-200">✕</button>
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

      <footer className="bg-white border-t-8 border-black p-6 md:p-10 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6 md:gap-8">
          <div className="text-center md:text-left space-y-2">
            <p className="text-slate-500 text-xs md:text-sm font-bold uppercase tracking-tight">© 2026 Prof. Lic. Benjamín David Zimerman. Todos los derechos reservados. El uso comercial es facultad exclusiva del autor.</p>
            <button onClick={() => setShowTermsModal(true)} className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest hover:text-blue-600 underline">
              Términos y Condiciones
            </button>
          </div>
          <div className="text-center md:text-right">
          </div>
        </div>
      </footer>

      {showTermsModal && (
        <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white border-4 md:border-8 border-black rounded-[30px] md:rounded-[50px] p-6 md:p-8 max-w-4xl w-full shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-6 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b-4 border-black pb-4">
              <h3 className="text-xl md:text-2xl font-black uppercase italic tracking-tighter">AVISO LEGAL Y PROPIEDAD INTELECTUAL</h3>
              <button onClick={() => setShowTermsModal(false)} className="text-xl md:text-2xl font-black bg-slate-100 w-8 h-8 md:w-10 md:h-10 rounded-full border-4 border-black hover:bg-slate-200">✕</button>
            </div>
            
            <div className="space-y-6 text-sm md:text-base font-medium text-slate-700 leading-relaxed">
              <section>
                <h4 className="font-black text-black uppercase mb-2">1. TITULARIDAD Y DATOS IDENTIFICATIVOS</h4>
                <p>El presente sitio web y todo su contenido son propiedad exclusiva del Prof. Lic. Benjamín David Zimerman, con domicilio legal en la Ciudad de Corrientes, Provincia de Corrientes, República Argentina.</p>
              </section>

              <section>
                <h4 className="font-black text-black uppercase mb-2">2. DERECHOS RESERVADOS (COPYRIGHT)</h4>
                <p>Todos los derechos sobre la obra están reservados. El contenido, incluyendo de forma enunciativa pero no limitativa: textos, programas de estudio, artículos, material didáctico, gráficos, logotipos, imágenes, archivos de audio y video, así como el diseño gráfico y código fuente, están protegidos por la Ley de Propiedad Intelectual N° 11.723 de la República Argentina y tratados internacionales en la materia.</p>
              </section>

              <section>
                <h4 className="font-black text-black uppercase mb-2">3. LIMITACIÓN DE USO: FINES EDUCATIVOS VS. COMERCIALES</h4>
                <ul className="list-disc pl-5 space-y-2">
                  <li><strong>Uso Educativo Permitido:</strong> Se autoriza a los usuarios la visualización y descarga de los materiales únicamente para uso personal, privado y con fines estrictamente educativos o académicos, siempre que se mantenga intacta la autoría y los avisos de copyright.</li>
                  <li><strong>Prohibición de Uso Comercial por Terceros:</strong> Queda terminantemente prohibida la reproducción, distribución, comunicación pública o cualquier otra forma de explotación de los contenidos con fines comerciales o de lucro por parte de terceros.</li>
                  <li><strong>Reserva de Explotación Comercial:</strong> La facultad de realizar cualquier uso comercial de estos contenidos corresponde única y exclusivamente al autor, Prof. Lic. Benjamín David Zimerman. Cualquier excepción requiere una autorización expresa, previa y por escrito del titular.</li>
                </ul>
              </section>

              <section>
                <h4 className="font-black text-black uppercase mb-2">4. PROHIBICIONES GENERALES</h4>
                <p>El usuario no podrá alterar, eludir o manipular cualquier dispositivo de protección o sistema de seguridad que estuviere instalado en el sitio, ni modificar los contenidos originales.</p>
              </section>

              <section>
                <h4 className="font-black text-black uppercase mb-2">5. JURISDICCIÓN Y LEY APLICABLE</h4>
                <p>Para cualquier controversia que surja en relación con este aviso legal, las partes se someten a la jurisdicción de los Tribunales Ordinarios de la Ciudad de Corrientes, Argentina, renunciando a cualquier otro fuero.</p>
              </section>
            </div>

            <div className="pt-4 border-t-4 border-black">
              <button 
                onClick={() => setShowTermsModal(false)}
                className="w-full bg-black text-white font-black py-4 rounded-2xl border-4 border-slate-800 shadow-[4px_4px_0px_rgba(100,100,100,1)] active:translate-y-1 active:shadow-none transition-all uppercase text-sm"
              >
                ENTENDIDO Y ACEPTADO
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Layout;
