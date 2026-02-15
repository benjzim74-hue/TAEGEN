
import React, { useMemo, useState, useRef, useEffect } from "react";
import { User, Course, Activity, ActivityStatus, StudentProfile } from "../types";
import { geminiService } from "../services/geminiService";
import { googleDriveService } from "../services/googleDriveService";

interface AdminDashboardProps {
  teachers: User[];
  onAddTeacher: (name: string) => void;
  onToggleStatus: (id: string) => void;
  onDeleteTeacher: (id: string) => void;
  courses: Course[];
  onAddStudentToCourse: (courseId: string, studentName: string) => void;
  currentUser: User;
  setCurrentUser: React.Dispatch<React.SetStateAction<User | null>>;
  activities: Activity[];
  onLogout: () => void;
  onImportCloud?: (key: string) => void;
  studentProfiles?: StudentProfile[];
  onFullRestore?: (data: any) => void;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  teachers,
  onAddTeacher,
  onToggleStatus,
  onDeleteTeacher,
  courses,
  onAddStudentToCourse,
  currentUser,
  setCurrentUser,
  activities,
  onLogout,
  onImportCloud,
  studentProfiles,
  onFullRestore
}) => {
  const [newTeacherName, setNewTeacherName] = useState("");
  const [notification, setNotification] = useState<{ message: string; show: boolean }>({ message: "", show: false });
  const [showReport, setShowReport] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [cloudKey, setCloudKey] = useState("");
  const [importKey, setImportKey] = useState("");
  
  // Drive States
  const [isDriveReady, setIsDriveReady] = useState(false);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'IDLE' | 'SAVING' | 'SAVED' | 'ERROR'>('IDLE');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Intentar inicializar Drive si está configurado
    if (googleDriveService.isConfigured()) {
        googleDriveService.init()
            .then(() => setIsDriveReady(true))
            .catch(e => console.log("Drive API no iniciada (falta configuración o error)", e));
    }
  }, []);

  // Lógica de Auto-Guardado en Drive
  useEffect(() => {
    if (!isDriveReady) return;

    // Indicamos que hay cambios pendientes
    setAutoSaveStatus('SAVING');

    const timeoutId = setTimeout(async () => {
        try {
            const data = {
                teachers,
                courses,
                activities,
                studentProfiles,
                exportDate: new Date().toISOString(),
                version: "2.0"
            };
            await googleDriveService.saveData('taegen_backup.json', data);
            setAutoSaveStatus('SAVED');
            
            // Volver a estado neutro visualmente después de unos segundos
            setTimeout(() => setAutoSaveStatus('IDLE'), 3000);
        } catch (error) {
            console.error("Error en Auto-Save:", error);
            setAutoSaveStatus('ERROR');
        }
    }, 4000); // Debounce de 4 segundos para no saturar la API

    return () => clearTimeout(timeoutId);
  }, [teachers, courses, activities, studentProfiles, isDriveReady]);

  const showNotification = (msg: string) => {
    setNotification({ message: msg, show: true });
    setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 4000);
  };

  const handleAdd = () => {
    const name = newTeacherName.trim();
    if (!name) return;
    onAddTeacher(name);
    setNewTeacherName("");
    showNotification(`Docente ${name} dado de alta.`);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showNotification(`Código copiado al portapapeles.`);
    } catch (err) {
      console.error('Error al copiar:', err);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    const fullState = { teachers, courses, activities, studentProfiles, timestamp: new Date().toISOString() };
    const encoded = btoa(JSON.stringify(fullState));
    
    setTimeout(() => {
      setCloudKey(encoded);
      setIsSyncing(false);
      showNotification("Sincronización a la nube exitosa.");
    }, 1500);
  };

  const handleImport = () => {
    if (!importKey.trim()) return;
    if (onImportCloud) {
        onImportCloud(importKey);
        setImportKey("");
        showNotification("Datos restaurados correctamente.");
    }
  };

  // Funciones de Respaldo Local (Archivo)
  const handleDownloadBackup = () => {
    const data = {
      teachers,
      courses,
      activities,
      studentProfiles,
      exportDate: new Date().toISOString(),
      version: "2.0"
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TAEGEN_BACKUP_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotification("Respaldo descargado en tu dispositivo.");
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm("Se fusionarán los datos del archivo con los actuales. ¿Deseas continuar?")) {
        e.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (onFullRestore) {
            onFullRestore(json);
            showNotification("Sistema sincronizado (Fusión de datos).");
        }
      } catch (err) {
        alert("Error: El archivo está dañado o no es válido.");
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Limpiar input
  };

  // DRIVE FUNCTIONS
  const handleConnectDrive = async () => {
      if (!googleDriveService.isConfigured()) {
          alert("FALTA CONFIGURACIÓN: Debes añadir tu CLIENT_ID y API_KEY en el archivo services/googleDriveService.ts");
          return;
      }
      try {
          await googleDriveService.init();
          await googleDriveService.signIn();
          setIsDriveReady(true);
          showNotification("Conectado a Google Drive correctamente.");
      } catch (e) {
          console.error(e);
          alert("Error al conectar con Drive. Verifica consola.");
      }
  };

  const handleSaveToDrive = async () => {
      if (!isDriveReady) return;
      setIsDriveLoading(true);
      try {
        const data = {
            teachers,
            courses,
            activities,
            studentProfiles,
            exportDate: new Date().toISOString(),
            version: "2.0"
        };
        await googleDriveService.saveData('taegen_backup.json', data);
        showNotification("Guardado en carpeta 'TAEGEN_SYSTEM' de Drive.");
        setAutoSaveStatus('SAVED');
      } catch (e) {
          console.error(e);
          alert("Error al guardar en Drive.");
      } finally {
          setIsDriveLoading(false);
      }
  };

  const handleLoadFromDrive = async () => {
      if (!isDriveReady) return;
      if (!window.confirm("Se combinarán los datos de Drive con los de este dispositivo (No se borrará nada). ¿Continuar?")) return;
      
      setIsDriveLoading(true);
      try {
          const data = await googleDriveService.loadData('taegen_backup.json');
          if (onFullRestore) {
              onFullRestore(data);
              showNotification("Datos fusionados desde Drive correctamente.");
          }
      } catch (e) {
          console.error(e);
          alert("No se encontró 'taegen_backup.json' en la carpeta TAEGEN_SYSTEM.");
      } finally {
          setIsDriveLoading(false);
      }
  };

  const reportData = useMemo(() => {
    return courses.flatMap(course => {
      const teacher = teachers.find(t => t.id === course.teacherId);
      return course.studentCodes.map(sCode => {
        const studentActivities = activities.filter(a => a.studentCode === sCode && a.courseId === course.id);
        const completed = studentActivities.filter(a => a.status === ActivityStatus.COMPLETED).length;
        const total = studentActivities.length;
        const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
        
        return {
          teacherCode: teacher?.loginCode || 'N/A',
          studentCode: sCode,
          courseName: course.name,
          progress,
          completed,
          total
        };
      });
    });
  }, [courses, teachers, activities]);

  const statsByCourse = useMemo(() => {
    const map: Record<string, { total: number, completed: number, count: number }> = {};
    reportData.forEach(row => {
      if (!map[row.courseName]) map[row.courseName] = { total: 0, completed: 0, count: 0 };
      map[row.courseName].total += row.total;
      map[row.courseName].completed += row.completed;
      map[row.courseName].count++;
    });
    return Object.entries(map).map(([name, val]) => ({
      name,
      avgProgress: val.total > 0 ? Math.round((val.completed / val.total) * 100) : 0
    }));
  }, [reportData]);

  const handleSendEmailReport = async () => {
    setIsSendingEmail(true);
    try {
      const summary = await geminiService.generateEmailReportSummary({
        totalStudents: reportData.length,
        totalCourses: courses.length,
        averageProgress: Math.round(reportData.reduce((acc, curr) => acc + curr.progress, 0) / (reportData.length || 1)),
        statsByCourse,
        timestamp: new Date().toLocaleString()
      });

      const recipient = "benjzim74@gmail.com";
      const subject = encodeURIComponent(`REPORTE INSTITUCIONAL TAEGEN - ${new Date().toLocaleDateString()}`);
      const body = encodeURIComponent(summary || "Resumen no generado.");
      
      const mailtoUrl = `mailto:${recipient}?subject=${subject}&body=${body}`;
      await new Promise(resolve => setTimeout(resolve, 1000));
      window.location.href = mailtoUrl;
      showNotification("Abriendo correo para benjzim74@gmail.com");
    } catch (error) {
      showNotification("Error al procesar el reporte.");
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <div className="space-y-12 pb-20 relative">
      {/* Indicador de Auto-Save */}
      {isDriveReady && (
        <div className="fixed bottom-4 left-4 z-[400] pointer-events-none animate-fade-in">
           <div className={`
             flex items-center gap-2 px-4 py-2 rounded-full border-2 border-black shadow-[4px_4px_0px_rgba(0,0,0,0.5)] transition-all
             ${autoSaveStatus === 'SAVING' ? 'bg-yellow-400 text-black' : 
               autoSaveStatus === 'SAVED' ? 'bg-emerald-500 text-white' : 
               autoSaveStatus === 'ERROR' ? 'bg-red-500 text-white' : 'bg-white text-slate-500 opacity-50'}
           `}>
             <span className="text-xs font-black uppercase tracking-widest">
               {autoSaveStatus === 'SAVING' ? 'Guardando en Drive...' : 
                autoSaveStatus === 'SAVED' ? 'Cambios Guardados' : 
                autoSaveStatus === 'ERROR' ? 'Error al Guardar' : 'Drive Conectado'}
             </span>
             {autoSaveStatus === 'SAVING' && <div className="w-2 h-2 bg-black rounded-full animate-ping"/>}
           </div>
        </div>
      )}

      {notification.show && (
        <div className="fixed top-24 right-4 z-[300] animate-slide-up">
          <div className="bg-black text-white border-4 border-blue-400 p-6 rounded-2xl shadow-[8px_8px_0px_rgba(0,0,0,1)] flex items-center gap-4 max-w-sm">
            <div className="w-4 h-4 bg-emerald-500 rounded-full animate-pulse"></div>
            <p className="text-xs font-black uppercase tracking-widest leading-snug">{notification.message}</p>
          </div>
        </div>
      )}

      {showReport && (
        <div className="fixed inset-0 z-[200] bg-white overflow-y-auto animate-slide-up flex flex-col">
          <header className="bg-[#101827] text-white p-8 md:p-12 border-b-[12px] border-black sticky top-0 z-10">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
              <div className="space-y-2 text-center md:text-left">
                <h2 className="text-5xl md:text-7xl font-black uppercase italic tracking-tighter leading-none">
                  REPORTE <span className="text-blue-500">INSTITUCIONAL</span>
                </h2>
                <p className="text-sm font-black text-blue-400 uppercase tracking-[0.3em] italic">
                  ORGANIZACIÓN CENTRAL TAEGEN V2.0
                </p>
              </div>
              
              <div className="flex flex-wrap justify-center gap-4">
                <button 
                  disabled={isSendingEmail}
                  onClick={handleSendEmailReport}
                  className="bg-[#10b981] text-white font-black px-8 py-5 rounded-[20px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center gap-3 disabled:opacity-50 text-sm md:text-base uppercase"
                >
                  {isSendingEmail ? (
                    <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <>
                      <span>ENVIAR A benjzim74@gmail.com</span>
                      <span className="text-xl">📧</span>
                    </>
                  )}
                </button>
                <button 
                  onClick={() => setShowReport(false)}
                  className="bg-[#ef4444] text-white font-black px-10 py-5 rounded-[20px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all uppercase"
                >
                  CERRAR
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-12 space-y-12">
            <div className="grid lg:grid-cols-2 gap-12">
              <div className="bg-white p-10 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] flex flex-col h-full">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-3 h-10 bg-black rounded-full"></div>
                  <h3 className="text-3xl font-black uppercase italic tracking-tighter">PROGRESO POR CURSO</h3>
                </div>
                <div className="flex-1 space-y-8">
                  {statsByCourse.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-30 py-20">
                      <div className="text-6xl">📊</div>
                      <p className="font-black uppercase tracking-widest text-sm">No hay datos suficientes.</p>
                    </div>
                  ) : (
                    statsByCourse.map(c => (
                      <div key={c.name} className="space-y-3">
                        <div className="flex justify-between items-end">
                          <span className="text-lg font-black uppercase italic">{c.name}</span>
                          <span className="text-2xl font-black text-blue-600 italic">{c.avgProgress}%</span>
                        </div>
                        <div className="w-full h-10 bg-slate-100 border-4 border-black rounded-2xl overflow-hidden shadow-inner">
                           <div 
                             className="h-full bg-blue-600 border-r-4 border-black transition-all duration-1000 ease-out" 
                             style={{ width: `${c.avgProgress}%`, backgroundImage: 'linear-gradient(45deg, rgba(255,255,255,0.1) 25%, transparent 25%, transparent 50%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.1) 75%, transparent 75%, transparent)' , backgroundSize: '20px 20px'}}
                           ></div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="bg-[#10b981] p-10 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] flex flex-col justify-center items-center text-center space-y-8 min-h-[400px]">
                 <h3 className="text-white text-2xl font-black uppercase tracking-widest italic opacity-90">PROGRESO GLOBAL</h3>
                 <div className="relative w-64 h-64 md:w-80 md:h-80">
                    <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                      <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(0,0,0,0.2)" strokeWidth="3" />
                      <circle cx="18" cy="18" r="16" fill="none" stroke="white" strokeWidth="3" strokeDasharray={`${reportData.length > 0 ? Math.round(reportData.reduce((acc, curr) => acc + curr.progress, 0) / reportData.length) : 0}, 100`} strokeLinecap="round" className="transition-all duration-[2000ms] ease-in-out" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-7xl md:text-9xl font-black text-white italic tracking-tighter drop-shadow-[4px_4px_0px_rgba(0,0,0,0.3)]">
                        {reportData.length > 0 ? Math.round(reportData.reduce((acc, curr) => acc + curr.progress, 0) / reportData.length) : 0}%
                      </span>
                    </div>
                 </div>
              </div>
            </div>
          </main>
        </div>
      )}

      <div className="flex justify-start px-4">
        <button onClick={onLogout} className="bg-yellow-50 border-4 border-black px-6 py-3 rounded-2xl text-black font-black text-xs uppercase shadow-[6px_6px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all">
          ← SALIR DEL SISTEMA
        </button>
      </div>

      <div className="bg-[#0f172a] text-white p-12 md:p-16 rounded-[60px] border-8 border-black shadow-[25px_25px_0px_rgba(0,0,0,1)] relative overflow-hidden flex flex-col lg:flex-row justify-between items-center gap-12 mx-4">
        <div className="space-y-6 text-center lg:text-left z-10">
          <h2 className="text-6xl md:text-8xl font-black uppercase tracking-tighter italic leading-[0.8]">
            PANEL <br /> <span className="text-blue-500">CONTROL</span>
          </h2>
          <div className="flex items-center gap-4 justify-center lg:justify-start">
             <div className="w-4 h-4 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_20px_rgba(16,185,129,1)]"></div>
             <span className="text-xs font-black uppercase tracking-[0.5em] text-blue-300">ADMINISTRADOR MASTER</span>
          </div>
        </div>
        <div className="w-full max-w-lg z-10">
          <button onClick={() => setShowReport(true)} className="group w-full bg-white text-black p-10 rounded-[40px] border-4 border-black shadow-[12px_12px_0px_rgba(30,58,138,1)] hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all">
            <div className="flex flex-col items-center gap-4">
               <span className="text-5xl group-hover:scale-110 transition-transform">📈</span>
               <span className="text-2xl font-black uppercase italic tracking-tighter">REPORTE INSTITUCIONAL</span>
            </div>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 px-4">
        <div className="bg-white p-10 rounded-[50px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-10">
          <div className="flex items-center gap-4 border-b-4 border-black pb-4">
            <div className="w-12 h-12 bg-blue-600 rounded-xl border-4 border-black flex items-center justify-center text-white font-black">@</div>
            <h3 className="text-3xl font-black uppercase tracking-tighter italic">PLANTEL DOCENTE</h3>
          </div>
          <div className="bg-slate-50 p-4 rounded-3xl border-4 border-black flex gap-4 shadow-[6px_6px_0px_rgba(0,0,0,1)]">
            <input type="text" placeholder="Nombre completo del profesor..." className="flex-1 bg-transparent border-none px-4 py-2 text-lg font-black outline-none placeholder:text-slate-300" value={newTeacherName} onChange={(e) => setNewTeacherName(e.target.value)} />
            <button onClick={handleAdd} className="bg-blue-600 text-white font-black px-10 py-4 rounded-2xl text-xs uppercase border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all">ALTA</button>
          </div>
          <div className="space-y-6 max-h-[500px] overflow-y-auto pr-4 no-scrollbar">
            {teachers.map((t) => (
              <div key={t.id} className={`p-8 rounded-[40px] border-4 border-black flex items-center justify-between transition-all hover:bg-slate-50 ${t.isActive ? "bg-white" : "bg-red-50 grayscale opacity-60 shadow-none"}`}>
                <div className="flex flex-col">
                  <span className="text-2xl font-black uppercase italic tracking-tight">{t.name}</span>
                  <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">ID: {t.loginCode}</span>
                </div>
                <div className="flex gap-4">
                  <button onClick={() => handleCopy(t.loginCode || '')} className="bg-yellow-400 border-4 border-black p-4 rounded-2xl shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all">📋</button>
                  <button onClick={() => onToggleStatus(t.id)} className={`border-4 border-black p-4 rounded-2xl font-black text-xs uppercase shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all ${t.isActive ? 'bg-emerald-400' : 'bg-red-400'}`}>{t.isActive ? "ON" : "OFF"}</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-blue-600 p-10 rounded-[50px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-10 text-white">
          <div className="flex items-center gap-4">
            <span className="text-5xl">💾</span>
            <h3 className="text-4xl font-black uppercase tracking-tighter italic">GESTIÓN DE DATOS</h3>
          </div>
          
          <div className="bg-white/10 p-10 rounded-[45px] border-4 border-white/20 space-y-8">
            <div className="space-y-4">
                 <p className="text-xs font-black uppercase tracking-widest text-center italic text-blue-200">OPCIÓN 1: RESPALDO LOCAL (ARCHIVO)</p>
                 <button onClick={handleDownloadBackup} className="w-full bg-emerald-500 text-white py-6 rounded-[30px] font-black text-lg uppercase border-b-8 border-emerald-800 shadow-[8px_8px_0px_rgba(0,0,0,0.3)] hover:translate-y-1 hover:border-b-4 hover:shadow-none transition-all flex items-center justify-center gap-3">
                    <span>DESCARGAR COPIA DE SEGURIDAD</span>
                    <span className="text-2xl">📥</span>
                 </button>
                 
                 <div className="relative group">
                     <button className="w-full bg-white text-black py-6 rounded-[30px] font-black text-lg uppercase border-b-8 border-slate-300 shadow-[8px_8px_0px_rgba(0,0,0,0.3)] flex items-center justify-center gap-3 group-hover:bg-slate-100">
                        <span>FUSIONAR DESDE ARCHIVO</span>
                        <span className="text-2xl">📤</span>
                     </button>
                     <input 
                        type="file" 
                        accept=".json" 
                        ref={fileInputRef}
                        onChange={handleRestoreBackup}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                     />
                 </div>
            </div>

            <div className="pt-8 border-t-2 border-white/10 space-y-4">
                <p className="text-xs font-black uppercase tracking-widest text-center italic text-blue-200">OPCIÓN 2: GOOGLE DRIVE (TAEGEN_SYSTEM)</p>
                
                {!isDriveReady ? (
                     <button onClick={handleConnectDrive} className="w-full bg-white text-blue-600 py-4 rounded-2xl font-black text-sm uppercase border-4 border-blue-900 hover:bg-slate-100 flex items-center justify-center gap-2">
                        <span>CONECTAR GOOGLE DRIVE</span>
                        <span>🔑</span>
                     </button>
                ) : (
                    <div className="space-y-3">
                         <div className="bg-emerald-500/20 text-emerald-100 p-2 rounded text-center text-[10px] font-black uppercase flex justify-between items-center">
                            <span>✓ DRIVE CONECTADO</span>
                            <span className="opacity-50 text-[9px]">(AUTO-SAVE ACTIVO)</span>
                         </div>
                         <button 
                            onClick={handleSaveToDrive} 
                            disabled={isDriveLoading || autoSaveStatus === 'SAVING'}
                            className="w-full bg-blue-800 text-white py-4 rounded-2xl font-black text-xs uppercase border-4 border-blue-900 hover:bg-blue-900 disabled:opacity-50"
                         >
                            {isDriveLoading || autoSaveStatus === 'SAVING' ? "GUARDANDO..." : "FORZAR GUARDADO ☁️"}
                         </button>
                         <button 
                            onClick={handleLoadFromDrive} 
                            disabled={isDriveLoading}
                            className="w-full bg-transparent text-white py-4 rounded-2xl font-black text-xs uppercase border-2 border-white/30 hover:bg-white/10 disabled:opacity-50"
                         >
                            {isDriveLoading ? "BUSCANDO..." : "FUSIONAR CON LA NUBE 📥"}
                         </button>
                    </div>
                )}
            </div>
            
            <div className="pt-4 border-t-2 border-white/10 opacity-60">
                <p className="text-[10px] font-bold text-center mb-2">Opción Legacy (Hash URL):</p>
                <button onClick={handleSync} className="w-full bg-black/50 text-white py-2 rounded-xl font-black text-[10px] uppercase border border-white/20">GENERAR ENLACE RÁPIDO</button>
                {cloudKey && (
                   <div className="mt-2 text-center">
                     <button onClick={() => handleCopy(cloudKey)} className="text-[10px] text-yellow-400 underline">Copiar Hash</button>
                   </div>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
