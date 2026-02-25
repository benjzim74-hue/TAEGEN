
import React, { useMemo, useState, useRef, useEffect } from "react";
import { User, Course, Activity, ActivityStatus, StudentProfile, SystemConfig } from "../types";
import { geminiService } from "./services/geminiService";
import FirebaseConnectPanel from "./FirebaseConnectPanel";
import { saveStateToCloud, loadStateFromCloud, cloudIsAvailable } from "./services/cloudStore";

interface AdminDashboardProps {
  teachers: User[];
  onAddTeacher: (name: string) => User;
  onToggleStatus: (id: string) => void;
  onDeleteTeacher: (id: string) => void;
  onDeleteCourse: (id: string) => void;
  courses: Course[];
  onAddStudentToCourse: (courseId: string, studentName: string) => void;
  currentUser: User;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  activities: Activity[];
  onLogout: () => void;
  onImportCloud?: (key: string) => void;
  studentProfiles?: StudentProfile[];
  onFullRestore?: (data: any) => void;
  onSave?: () => Promise<boolean>;
  systemConfig?: SystemConfig;
  onConfigUpdate?: (newConfig: SystemConfig) => void;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  teachers,
  onAddTeacher,
  onToggleStatus,
  onDeleteTeacher,
  onDeleteCourse,
  courses,
  onAddStudentToCourse,
  currentUser,
  setCurrentUser,
  activities,
  onLogout,
  onImportCloud,
  studentProfiles,
  onFullRestore,
  onSave,
  systemConfig,
  onConfigUpdate
}) => {
  const [newTeacherName, setNewTeacherName] = useState("");
  const [notification, setNotification] = useState<{ message: string; show: boolean }>({ message: "", show: false });
  const [showReport, setShowReport] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [masterKey, setMasterKey] = useState("");
  const [syncUrl, setSyncUrl] = useState("");
  const [inputMasterKey, setInputMasterKey] = useState("");
  const [showFirebaseConfig, setShowFirebaseConfig] = useState(false);
  const [isCloudLoading, setIsCloudLoading] = useState(false);
  
  // URL PUBLICA OFICIAL PARA EVITAR 404
  const PUBLIC_APP_URL = "https://aistudio.google.com/apps/drive/1TjMkvSeSNmw4-f55BwZ42xxLgrmdPDqB";

  const showNotification = (msg: string) => {
    setNotification({ message: msg, show: true });
    setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 6000);
  };

  const handleAdd = () => {
    const name = newTeacherName.trim();
    if (!name) return;
    const newTeacher = onAddTeacher(name);
    setNewTeacherName("");
    showNotification(`Docente ${name} creado. CLAVE: ${newTeacher.loginCode}`);
  };

  const handleManualSave = async () => {
      if (onSave) {
          const success = await onSave();
          if (success) {
              showNotification("SISTEMA SINCRONIZADO CON FIREBASE Y GITHUB.");
          } else {
              showNotification("Guardado local. Error en sincronización Nube.");
          }
      }
  };

  // LLAVE MAESTRA Y ENLACE MÁGICO CON CODIFICACION UTF-8 SEGURA
  const handleGenerateMasterKey = () => {
    setIsSyncing(true);
    const fullState = { teachers, courses, activities, studentProfiles, timestamp: new Date().toISOString() };
    
    try {
      // Codificación segura para caracteres latinos (tildes, eñes)
      const dataStr = JSON.stringify(fullState);
      const encoded = btoa(unescape(encodeURIComponent(dataStr)));
      
      const magicLink = `${PUBLIC_APP_URL}#sync=${encoded}`;
      
      setTimeout(() => {
        setMasterKey(encoded);
        setSyncUrl(magicLink);
        setIsSyncing(false);
        showNotification("¡Bóveda Sincronizada!");
      }, 800);
    } catch (e) {
      console.error(e);
      alert("Error al generar la llave. Revisa que no haya datos corruptos.");
      setIsSyncing(false);
    }
  };

  const handleRestoreFromKey = () => {
    if (!inputMasterKey.trim()) return;
    try {
      // Decodificación segura
      const decoded = JSON.parse(decodeURIComponent(escape(atob(inputMasterKey))));
      if (onFullRestore) {
        onFullRestore(decoded);
        showNotification("Sistema reconstruido con éxito.");
        setInputMasterKey("");
      }
    } catch (e) {
      alert("Error: La llave no es válida. Asegúrate de copiar el código completo.");
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showNotification(`${label} copiado.`);
    } catch (err) {
      alert(text); 
    }
  };

  const handleDownloadBackup = () => {
    const data = { teachers, courses, activities, studentProfiles, exportDate: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TAEGEN_BACKUP_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showNotification("Respaldo descargado.");
  };

  return (
    <div className="space-y-12 pb-20 px-4">
      {notification.show && (
        <div className="fixed top-24 right-4 z-[300] animate-slide-up">
          <div className="bg-black text-white border-4 border-blue-400 p-6 rounded-2xl shadow-[8px_8px_0px_rgba(0,0,0,1)] flex items-center gap-4 max-w-sm">
            <div className="w-4 h-4 bg-emerald-500 rounded-full animate-pulse"></div>
            <p className="text-xs font-black uppercase tracking-widest">{notification.message}</p>
          </div>
        </div>
      )}

      {/* HEADER DASHBOARD */}
      <div className="bg-[#0f172a] text-white p-8 md:p-16 rounded-[40px] md:rounded-[60px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] md:shadow-[25px_25px_0px_rgba(0,0,0,1)] flex flex-col lg:flex-row justify-between items-center gap-8 md:gap-12">
        <div className="space-y-4 md:space-y-6 text-center lg:text-left">
          <h2 className="text-5xl md:text-8xl font-black uppercase tracking-tighter italic leading-[0.8]">
            PANEL <br /> <span className="text-blue-500">CONTROL</span>
          </h2>
          <div className="flex items-center gap-4 justify-center lg:justify-start">
             <div className="w-4 h-4 rounded-full bg-blue-500 animate-ping"></div>
             <span className="text-[10px] md:text-xs font-black uppercase tracking-[0.5em] text-blue-300">ORGANIZADOR MASTER</span>
          </div>
        </div>
        <div className="flex flex-col gap-4 w-full md:w-auto">
            {onSave && (
                <button onClick={handleManualSave} className="bg-emerald-500 text-white p-4 md:p-6 rounded-3xl border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] md:shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 transition-all">
                  <span className="text-lg md:text-xl font-black uppercase italic">💾 GUARDAR CAMBIOS</span>
                </button>
            )}
            <button onClick={onLogout} className="bg-red-500 text-white p-4 rounded-2xl border-4 border-black font-black uppercase text-xs shadow-[4px_4px_0px_rgba(0,0,0,1)]">CERRAR SESIÓN</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        {/* PLANTEL DOCENTE */}
        <div className="bg-white p-6 md:p-10 rounded-[40px] md:rounded-[50px] border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8 md:space-y-10">
          <div className="flex items-center gap-4 border-b-4 border-black pb-4">
            <span className="text-3xl md:text-4xl">👨‍🏫</span>
            <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter italic">DOCENTES</h3>
          </div>
          <div className="flex flex-col md:flex-row gap-4">
            <input type="text" placeholder="Nombre..." className="flex-1 bg-slate-50 border-4 border-black px-4 py-3 rounded-2xl font-black" value={newTeacherName} onChange={(e) => setNewTeacherName(e.target.value)} />
            <button onClick={handleAdd} className="bg-blue-600 text-white font-black px-8 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all uppercase text-xs">Alta</button>
          </div>
          <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
            {teachers.map((t) => (
                  <div key={t.id} className={`p-4 rounded-2xl border-4 border-black flex items-center justify-between shadow-[4px_4px_0px_rgba(0,0,0,1)] transition-colors ${t.isActive !== false ? 'bg-white' : 'bg-slate-200 grayscale'}`}>
                    <div>
                        <span className={`text-sm font-black uppercase italic block ${t.isActive !== false ? 'text-black' : 'text-slate-500 line-through'}`}>{t.name}</span>
                        <span className="text-[9px] font-bold uppercase text-slate-400">{t.isActive !== false ? 'ACTIVO' : 'INACTIVO'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="bg-yellow-400 border-2 border-black px-2 py-1 rounded-lg text-[9px] font-black">{t.loginCode}</span>
                        <button 
                            onClick={() => onToggleStatus(t.id)} 
                            className={`px-3 py-1 rounded-lg border-2 border-black font-black text-[10px] uppercase shadow-[2px_2px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none transition-all ${t.isActive !== false ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' : 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'}`}
                        >
                            {t.isActive !== false ? 'PAUSAR' : 'ACTIVAR'}
                        </button>
                        <button 
                            onClick={() => onDeleteTeacher(t.id)} 
                            className="bg-red-500 text-white p-2 rounded-lg border-2 border-black shadow-[2px_2px_0px_rgba(0,0,0,1)] active:translate-y-0.5 active:shadow-none hover:bg-red-600 transition-all"
                            title="Eliminar Docente"
                        >
                            🗑️
                        </button>
                    </div>
                  </div>
            ))}
          </div>
        </div>

        {/* GESTIÓN DE COMISIONES */}
        <div className="bg-white p-6 md:p-10 rounded-[40px] md:rounded-[50px] border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8 md:space-y-10">
          <div className="flex items-center gap-4 border-b-4 border-black pb-4">
            <span className="text-3xl md:text-4xl">📋</span>
            <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter italic">COMISIONES</h3>
          </div>
          
          <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
            {courses.length === 0 ? (
                <p className="text-slate-400 font-bold text-center italic">NO HAY COMISIONES CREADAS</p>
            ) : (
                courses.map((c) => {
                    const teacher = teachers.find(t => t.id === c.teacherId);
                    return (
                      <div key={c.id} className="p-4 rounded-2xl border-4 border-black flex items-center justify-between bg-white shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                        <div>
                            <p className="text-sm font-black uppercase italic">{c.name}</p>
                            <p className="text-[10px] font-bold text-slate-500 uppercase">{teacher?.name || 'Docente Desconocido'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="bg-blue-100 border-2 border-black px-2 py-1 rounded-lg text-[9px] font-black">{c.accessKey}</span>
                            <button onClick={() => onDeleteCourse(c.id)} className="text-red-500 text-xs hover:scale-110 transition-transform">🗑️</button>
                        </div>
                      </div>
                    );
                })
            )}
          </div>
        </div>

        {/* BÓVEDA DE RESPALDO TAEGEN (Azul Eléctrico) */}
        <div className="space-y-12">
          <div className="bg-blue-600 text-white p-6 md:p-10 rounded-[40px] md:rounded-[50px] border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8">
            <div className="flex items-center gap-4 border-b-4 border-white/20 pb-4">
              <span className="text-3xl md:text-4xl">🔐</span>
              <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter italic">BÓVEDA DE DATOS</h3>
              <div className={`ml-auto w-4 h-4 rounded-full animate-pulse border-2 border-white ${teachers.length > 0 ? 'bg-emerald-400 shadow-[0_0_15px_rgba(52,211,153,1)]' : 'bg-red-400'}`}></div>
            </div>

            <div className="space-y-6">
              <div className="bg-black/20 p-6 rounded-[35px] border-4 border-white/20 space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-200">RECONSTRUCCIÓN INSTANTÁNEA</p>
                
                <button 
                  onClick={handleGenerateMasterKey}
                  disabled={isSyncing}
                  className="w-full bg-white text-blue-600 py-5 rounded-2xl font-black uppercase text-sm border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all"
                >
                  {isSyncing ? "SINCRONIZANDO..." : "GENERAR LLAVE MAESTRA"}
                </button>

                {syncUrl && (
                  <div className="animate-slide-up space-y-4 pt-4 border-t border-white/10">
                     <div className="space-y-2">
                       <label className="text-[9px] font-black uppercase text-emerald-300">Enlace Mágico (Abrir en otro celular):</label>
                       <div className="flex gap-2">
                          <input readOnly value={syncUrl} className="flex-1 bg-black/40 text-[9px] font-mono p-3 rounded-xl border border-white/20 text-white/70 overflow-hidden" />
                          <button onClick={() => handleCopy(syncUrl, "Enlace")} className="bg-emerald-400 text-black px-4 rounded-xl font-black text-[10px] border-2 border-black shadow-[2px_2px_0px_rgba(0,0,0,1)]">COPIAR</button>
                       </div>
                     </div>
                     
                     <div className="space-y-2">
                       <label className="text-[9px] font-black uppercase text-yellow-300">Código de Texto (Llave Maestra):</label>
                       <div className="flex gap-2">
                          <input readOnly value={masterKey} className="flex-1 bg-black/40 text-[9px] font-mono p-3 rounded-xl border border-white/20 text-white/70 overflow-hidden" />
                          <button onClick={() => handleCopy(masterKey, "Llave")} className="bg-yellow-400 text-black px-4 rounded-xl font-black text-[10px] border-2 border-black shadow-[2px_2px_0px_rgba(0,0,0,1)]">COPIAR</button>
                       </div>
                     </div>
                  </div>
                )}
              </div>

              <div className="bg-white/10 p-6 rounded-[35px] border-4 border-white/10 space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-blue-100">RESTAURAR SISTEMA ANTERIOR</p>
                <div className="flex gap-3">
                  <input 
                    type="text" 
                    placeholder="Pega aquí el código de texto..." 
                    className="flex-1 bg-white text-black p-4 rounded-2xl font-bold text-xs border-2 border-black" 
                    value={inputMasterKey}
                    onChange={(e) => setInputMasterKey(e.target.value)}
                  />
                  <button onClick={handleRestoreFromKey} className="bg-black text-white px-6 rounded-2xl font-black text-[10px] border-2 border-white/20 shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all">PEGAR</button>
                </div>
              </div>
              
              <button onClick={handleDownloadBackup} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-xs uppercase border-2 border-white/20 flex items-center justify-center gap-3">
                 <span>Descargar Archivo .JSON</span>
                 <span>📥</span>
              </button>
            </div>
          </div>

          {/* CONFIGURACIÓN DEL SISTEMA */}
          {systemConfig && onConfigUpdate && (
            <div className="bg-slate-900 text-white p-6 md:p-10 rounded-[40px] md:rounded-[50px] border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8">
              <div className="flex items-center gap-4 border-b-4 border-white/20 pb-4">
                <span className="text-3xl md:text-4xl">⚙️</span>
                <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter italic">CONFIGURACIÓN</h3>
              </div>
              
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* BOTÓN PRE-TAEGEN */}
                  <button 
                    onClick={() => onConfigUpdate({ ...systemConfig, enablePreSurvey: !systemConfig.enablePreSurvey })}
                    className={`p-8 rounded-[30px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] transition-all flex flex-col items-center gap-4 relative overflow-hidden ${systemConfig.enablePreSurvey ? 'bg-yellow-400 hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-700 text-slate-400'}`}
                  >
                    <span className="text-5xl">🌱</span>
                    <div className="text-center">
                        <h4 className={`text-xl font-black uppercase italic ${systemConfig.enablePreSurvey ? 'text-black' : 'text-white'}`}>FASE 1: PRE-TAEGEN</h4>
                        <p className="text-[10px] font-bold uppercase tracking-widest mt-2">{systemConfig.enablePreSurvey ? '🟢 HABILITADO (DOCENTES Y ALUMNOS)' : '🔴 DESHABILITADO'}</p>
                    </div>
                  </button>

                  {/* BOTÓN POST-TAEGEN */}
                  <button 
                    onClick={() => onConfigUpdate({ ...systemConfig, enablePostSurvey: !systemConfig.enablePostSurvey })}
                    className={`p-8 rounded-[30px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] transition-all flex flex-col items-center gap-4 relative overflow-hidden ${systemConfig.enablePostSurvey ? 'bg-emerald-500 text-white hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-700 text-slate-400'}`}
                  >
                    <span className="text-5xl">🚀</span>
                    <div className="text-center">
                        <h4 className={`text-xl font-black uppercase italic ${systemConfig.enablePostSurvey ? 'text-white' : 'text-white'}`}>FASE 2: POST-TAEGEN</h4>
                        <p className="text-[10px] font-bold uppercase tracking-widest mt-2">{systemConfig.enablePostSurvey ? '🟢 HABILITADO (DOCENTES Y ALUMNOS)' : '🔴 DESHABILITADO'}</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
