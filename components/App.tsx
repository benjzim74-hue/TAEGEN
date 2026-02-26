
import React, { useState, useEffect, useRef } from 'react';
import { UserRole, User, Course, StudentProfile, Activity, ActivityStatus, StudentMapping, SystemConfig } from '../types';
import { INITIAL_TEACHERS, INITIAL_COURSES } from '../constants';
import Layout from './Layout';
import AdminDashboard from './AdminDashboard';
import TeacherDashboard from './TeacherDashboard';
import StudentDashboard from './StudentDashboard';
import ResultsDashboard from './ResultsDashboard';
import { geminiService } from './services/geminiService';
import { saveStateToCloud, cloudIsAvailable } from './services/cloudStore';

// Función auxiliar para fusionar listas evitando duplicados y preservando datos locales
const mergeUnique = <T extends { id?: string; anonymousCode?: string }>(localList: T[], incomingList: T[]): T[] => {
  if (!incomingList || !Array.isArray(incomingList) || incomingList.length === 0) return localList;
  
  const map = new Map();
  
  // 1. Mantener datos locales primero
  localList.forEach(item => {
    const key = item.id || item.anonymousCode; // Usar ID o código anónimo como clave
    if (key) map.set(key, item);
  });

  // 2. Insertar o Actualizar con datos entrantes
  incomingList.forEach(item => {
    const key = item.id || item.anonymousCode;
    if (key) {
      map.set(key, item);
    }
  });

  return Array.from(map.values());
};

const App: React.FC = () => {
  const [teachers, setTeachers] = useState<User[]>(() => {
    const saved = localStorage.getItem('taegen_teachers');
    return saved ? JSON.parse(saved) : INITIAL_TEACHERS;
  });

  const [courses, setCourses] = useState<Course[]>(() => {
    const saved = localStorage.getItem('taegen_courses');
    return saved ? JSON.parse(saved) : INITIAL_COURSES;
  });

  const [activities, setActivities] = useState<Activity[]>(() => {
    const saved = localStorage.getItem('taegen_activities');
    return saved ? JSON.parse(saved) : [];
  });

  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('taegen_current_user');
    return saved ? JSON.parse(saved) : null;
  });
  
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return !!localStorage.getItem('taegen_current_user');
  });

  const [studentProfiles, setStudentProfiles] = useState<StudentProfile[]>(() => {
    const saved = localStorage.getItem('taegen_profiles');
    return saved ? JSON.parse(saved) : [];
  });

  // NUEVO: Estado de configuración del sistema (Controlado por Voz)
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(() => geminiService.getSystemConfig());

  const [loginMode, setLoginMode] = useState<'MAIN' | 'ADMIN' | 'TEACHER' | 'STUDENT' | 'RESULTS' | 'RESULTS_STUDENT' | 'RESULTS_TEACHER' | 'RESULTS_GLOBAL' | 'ANALYSIS'>('MAIN');
  const [adminCode, setAdminCode] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [accessCode, setAccessCode] = useState(''); // Para Resultados y Análisis
  const [isAccessGranted, setIsAccessGranted] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Lógica de Sincronización Global vía URL (Hash Strategy) con DECODIFICACION SEGURA
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let syncData = params.get('sync');

    if (!syncData && window.location.hash) {
      const hashContent = window.location.hash.substring(1);
      const match = hashContent.match(/sync=([^&]*)/);
      if (match && match[1]) {
        syncData = match[1];
      }
    }
    
    if (syncData) {
      try {
        // Decodificación UTF-8 segura
        const decoded = JSON.parse(decodeURIComponent(escape(atob(syncData))));
        
        // SAFETY CHECK: Crear backup local antes de tocar nada
        const safetyBackup = { teachers, courses, activities, studentProfiles };
        localStorage.setItem('taegen_safety_backup', JSON.stringify(safetyBackup));

        // FUSIÓN DE DATOS (NO REEMPLAZO)
        if (decoded.teachers) setTeachers(prev => mergeUnique(prev, decoded.teachers));
        if (decoded.courses) setCourses(prev => mergeUnique(prev, decoded.courses));
        if (decoded.activities) setActivities(prev => mergeUnique(prev, decoded.activities));
        if (decoded.studentProfiles) setStudentProfiles(prev => mergeUnique(prev, decoded.studentProfiles));
        
        window.history.replaceState({}, document.title, window.location.pathname);
        alert("¡FUSIÓN EXITOSA! Datos sincronizados correctamente.");
      } catch (e) {
        console.error("Error en sincronización:", e);
        // Si falla el b64 normal, intentamos el simple como fallback
        try {
            const decodedFallback = JSON.parse(atob(syncData!));
            handleSafeMergeRestore(decodedFallback);
            window.history.replaceState({}, document.title, window.location.pathname);
            alert("Sincronización completada (modo compatible).");
        } catch (e2) {
            alert("El enlace parece estar dañado o incompleto.");
        }
      }
    }
  }, []);

  const currentUserRef = useRef(currentUser);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);

  // Sincronización con Servidor (Full-Stack) al iniciar y periódicamente
  useEffect(() => {
    async function syncFromServer(isInitial = false) {
      if (cloudIsAvailable()) {
        const cloudState = await import('./services/cloudStore').then(m => m.loadStateFromCloud());
        if (cloudState && cloudState.payload) {
           const payload = cloudState.payload as any;
           // console.log("Sincronizando desde servidor...", payload); // Log ruidoso, comentado
           
           const isAdmin = currentUserRef.current?.role === UserRole.ADMIN;

           // Si es Admin y NO es la carga inicial, evitamos sobrescribir docentes/cursos 
           // para prevenir que reaparezcan items eliminados por latencia del servidor.
           // El Admin es la "Fuente de Verdad" de la estructura.
           const shouldSyncStructure = isInitial || !isAdmin;

           if (shouldSyncStructure) {
               if (payload.teachers) setTeachers(prev => mergeUnique(prev, payload.teachers));
               if (payload.courses) setCourses(prev => mergeUnique(prev, payload.courses));
           }

           // Actividades y Perfiles siempre se sincronizan (colaborativo)
           if (payload.activities) setActivities(prev => mergeUnique(prev, payload.activities));
           if (payload.studentProfiles) setStudentProfiles(prev => mergeUnique(prev, payload.studentProfiles));
        }
      }
    }
    
    syncFromServer(true); // Ejecutar al montar (Initial Load)
    
    const intervalId = setInterval(() => syncFromServer(false), 5000); // Polling cada 5s
    return () => clearInterval(intervalId); // Limpiar al desmontar
  }, []);

  // ESTADO DE ACEPTACIÓN DE TÉRMINOS
  const [termsAccepted, setTermsAccepted] = useState(() => {
    return localStorage.getItem('taegen_terms_accepted') === 'true';
  });

  const handleAcceptTerms = () => {
    localStorage.setItem('taegen_terms_accepted', 'true');
    setTermsAccepted(true);
  };

  // Persistencia
  useEffect(() => { localStorage.setItem('taegen_teachers', JSON.stringify(teachers)); }, [teachers]);
  useEffect(() => { localStorage.setItem('taegen_courses', JSON.stringify(courses)); }, [courses]);
  useEffect(() => { localStorage.setItem('taegen_activities', JSON.stringify(activities)); }, [activities]);
  useEffect(() => { localStorage.setItem('taegen_profiles', JSON.stringify(studentProfiles)); }, [studentProfiles]);
  
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('taegen_current_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('taegen_current_user');
    }
  }, [currentUser]);

  // Generar perfiles vacíos para nuevos alumnos (Safe Merge)
  useEffect(() => {
    const allCodes: string[] = Array.from(new Set(courses.flatMap(c => c.studentCodes)));
    setStudentProfiles(prev => {
        const currentCodes = prev.map(p => p.anonymousCode);
        const newProfiles = allCodes
            .filter(code => !currentCodes.includes(code))
            .map(code => ({
                studentId: `std-${code}`,
                anonymousCode: code,
                interviewResponses: [],
                likertScores: {},
                interests: [],
                motivators: [],
                isProfileComplete: false
            }));
        
        return [...prev, ...newProfiles];
    });
  }, [courses]);

  const generateTeacherCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = 'TCH-';
    for (let i = 0; i < 4; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  const handleAddTeacher = (name: string): User => {
    const newTeacher: User = {
      id: `tea_${Math.random().toString(36).substr(2, 9)}_${Date.now()}`,
      name: name.trim(),
      role: UserRole.TEACHER,
      courseIds: [],
      isActive: true,
      loginCode: generateTeacherCode()
    };
    setTeachers(prev => [...prev, newTeacher]);
    return newTeacher;
  };

  // Sincronización entre pestañas
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'taegen_teachers' && e.newValue) setTeachers(JSON.parse(e.newValue));
      if (e.key === 'taegen_courses' && e.newValue) setCourses(JSON.parse(e.newValue));
      if (e.key === 'taegen_activities' && e.newValue) setActivities(JSON.parse(e.newValue));
      if (e.key === 'taegen_profiles' && e.newValue) setStudentProfiles(JSON.parse(e.newValue));
    };
    window.addEventListener('storage', handleStorageChange);
    
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleToggleTeacherStatus = (id: string) => {
    setTeachers(prev => prev.map(t => 
      t.id === id ? { ...t, isActive: !t.isActive } : t
    ));
  };

  const handleDeleteTeacher = (id: string) => {
    setTeachers(prev => prev.filter(t => t.id !== id));
  };

  const handleDeleteCourse = (id: string) => {
    setCourses(prev => prev.filter(c => c.id !== id));
  };

  const handleUpdateTeacher = (updatedTeacher: User) => {
    setTeachers(prev => prev.map(t => t.id === updatedTeacher.id ? updatedTeacher : t));
    if (currentUser?.id === updatedTeacher.id) {
      setCurrentUser(updatedTeacher);
    }
  };

  const handleUpdateCourse = (updatedCourse: Course) => {
    setCourses(prev => {
      const exists = prev.find(c => c.id === updatedCourse.id);
      if (exists) {
        return prev.map(c => c.id === updatedCourse.id ? updatedCourse : c);
      }
      return [...prev, updatedCourse];
    });
  };

  const handleAddStudentToCourse = (courseId: string, studentName: string) => {
    setCourses(prev => prev.map(c => {
      if (c.id === courseId) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let newCode = 'TAE-';
        for (let i = 0; i < 4; i++) {
          newCode += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const newMapping: StudentMapping = { name: studentName, code: newCode };
        return {
          ...c,
          studentMappings: [...(c.studentMappings || []), newMapping],
          studentCodes: [...(c.studentCodes || []), newCode]
        };
      }
      return c;
    }));
  };

  const validateAdminLogin = async () => {
    setLoginError('');
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: adminCode, role: 'ADMIN' })
        });
        const data = await res.json();
        
        if (data.success) {
            setCurrentUser(data.user);
            setIsLoggedIn(true);
        } else {
            setLoginError(data.error || 'Error de autenticación');
        }
    } catch (e) {
        // Fallback local si falla la red
        if (adminCode === 'TDBDZ26' || adminCode === 'ETPF26') {
             setCurrentUser({ id: 'admin-main', name: 'Organizador TAEGEN', role: UserRole.ADMIN });
             setIsLoggedIn(true);
        } else {
             setLoginError('Error de conexión con el servidor de autenticación.');
        }
    }
  };

  const validateTeacherLogin = async () => {
    setLoginError('');
    const code = teacherCode.trim().toUpperCase();
    
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, role: 'TEACHER' })
        });
        const data = await res.json();

        if (data.success) {
            setCurrentUser(data.user);
            setIsLoggedIn(true);
        } else {
            setLoginError(data.error || 'Código docente no válido.');
        }
    } catch (e) {
        setLoginError('Error de conexión. Intente nuevamente.');
    }
  };

  const validateStudentLogin = async () => {
    setLoginError('');
    const code = studentCode.trim().toUpperCase();
    
    // Acceso Demo Local
    if (code === 'STU-10PF' || code === 'STU-DEMO') {
      setCurrentUser({ id: code, name: 'Estudiante Demo', role: UserRole.STUDENT });
      setIsLoggedIn(true);
      return;
    }

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, role: 'STUDENT' })
        });
        const data = await res.json();

        if (data.success) {
            const studentUser: User = {
                id: data.user.id,
                name: data.user.name || 'Estudiante',
                role: UserRole.STUDENT,
                courseIds: [data.user.courseId]
            };
            setCurrentUser(studentUser);
            setIsLoggedIn(true);
        } else {
            setLoginError(data.error || 'Código de alumno no encontrado.');
        }
    } catch (e) {
        setLoginError('Error de conexión. Verifique su internet.');
    }
  };

  const validateAccessCode = () => {
    setLoginError('');
    const code = accessCode.trim().toUpperCase();
    // Códigos válidos: Admin (TDBDZ26, ETPF26) o Invitado (VISITA26)
    if (code === 'TDBDZ26' || code === 'ETPF26' || code === 'VISITA26') {
      setIsAccessGranted(true);
    } else {
      setLoginError('Código de acceso no válido.');
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setCurrentUser(null);
    setLoginMode('MAIN');
    setAdminCode('');
    setTeacherCode('');
    setStudentCode('');
    setAccessCode('');
    setIsAccessGranted(false);
    setLoginError('');
    localStorage.removeItem('taegen_current_user');
  };

  const updateStudentProfile = (updated: StudentProfile) => {
    setStudentProfiles(prev => {
        const exists = prev.some(p => p.anonymousCode === updated.anonymousCode);
        if (exists) {
            return prev.map(p => p.anonymousCode === updated.anonymousCode ? updated : p);
        }
        return [...prev, updated];
    });
  };

  const addActivities = (newActs: Activity[]) => {
    setActivities(prev => [...prev, ...newActs]);
  };

  const completeActivity = (id: string, submissionData?: Partial<Activity>) => {
    setActivities(prev => prev.map(a => a.id === id ? { ...a, ...submissionData, status: ActivityStatus.COMPLETED } : a));
  };

  const handleSafeMergeRestore = (data: any) => {
    localStorage.setItem('taegen_restore_backup', JSON.stringify({ teachers, courses, activities, studentProfiles }));

    if (data.teachers) setTeachers(prev => mergeUnique(prev, data.teachers));
    if (data.courses) setCourses(prev => mergeUnique(prev, data.courses));
    if (data.activities) setActivities(prev => mergeUnique(prev, data.activities));
    if (data.studentProfiles) setStudentProfiles(prev => mergeUnique(prev, data.studentProfiles));
  };

  const handleImportState = (base64: string) => {
    try {
        const decoded = JSON.parse(decodeURIComponent(escape(atob(base64))));
        handleSafeMergeRestore(decoded);
        alert("Datos importados correctamente.");
    } catch (e) {
        alert("Llave inválida.");
    }
  };

  // AUTO-SAVE: Persistir en servidor cada vez que cambia el estado
  useEffect(() => {
    if (cloudIsAvailable()) {
        const fullState = { teachers, courses, activities, studentProfiles };
        // Debounce opcional si fuera necesario, pero para este prototipo está bien directo
        saveStateToCloud(fullState).catch(e => console.error("Auto-save failed:", e));
    }
  }, [teachers, courses, activities, studentProfiles]);

  // --- FUNCIÓN GLOBAL DE GUARDADO (Ahora redundante por Auto-Save, pero mantenemos la firma) ---
  const handleGlobalSave = async () => {
    // El guardado ya es automático vía useEffect.
    // Esta función solo sirve para feedback visual si fuera necesario.
    return true; 
  };

  if (!termsAccepted) {
      return (
        <div className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white border-8 border-black rounded-[50px] p-8 max-w-4xl w-full shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-6 animate-slide-up max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b-4 border-black pb-4">
              <h3 className="text-2xl font-black uppercase italic tracking-tighter">AVISO LEGAL Y PROPIEDAD INTELECTUAL</h3>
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
                onClick={handleAcceptTerms}
                className="w-full bg-black text-white font-black py-4 rounded-2xl border-4 border-slate-800 shadow-[4px_4px_0px_rgba(100,100,100,1)] active:translate-y-1 active:shadow-none transition-all uppercase text-sm"
              >
                ENTENDIDO Y ACEPTADO
              </button>
            </div>
          </div>
        </div>
      );
  }

  return (
    <div className={`min-h-screen ${systemConfig.themeMode === 'HIGH_CONTRAST' ? 'grayscale contrast-150' : ''}`}>
      {/* ANUNCIO GLOBAL ACTIVADO POR VOZ */}
      {systemConfig.globalAnnouncement && (
        <div className="bg-red-600 text-white font-black text-sm uppercase py-2 text-center animate-pulse sticky top-0 z-[600]">
          ⚠️ ANUNCIO URGENTE: {systemConfig.globalAnnouncement} ⚠️
        </div>
      )}

      {systemConfig.maintenanceMode && currentUser?.role !== UserRole.ADMIN && currentUser?.role !== UserRole.TEACHER ? (
        <div className="fixed inset-0 z-[1000] bg-black flex flex-col items-center justify-center text-white space-y-6">
          <div className="text-8xl">🚧</div>
          <h1 className="text-4xl font-black uppercase text-center">EN MANTENIMIENTO</h1>
          <p className="font-mono text-xs">El sistema está siendo actualizado por el Organizador.</p>
        </div>
      ) : (
        <Layout 
          role={currentUser?.role || UserRole.STUDENT} 
          onLogout={handleLogout} 
          isLoggedIn={isLoggedIn}
          userName={currentUser?.name}
          currentState={{ teachers, courses, activities, studentProfiles }}
        >
          {!isLoggedIn ? (
            <div className="relative min-h-[80vh] w-full flex items-center justify-center overflow-hidden px-4 py-12">
              <div className="absolute inset-0 flex flex-col items-center justify-center opacity-10 pointer-events-none select-none z-0">
                 <h1 className="text-[12vw] font-black uppercase tracking-tighter italic leading-none whitespace-nowrap watermark-text">
                   PERSONALIZA
                 </h1>
                 <h1 className="text-[12vw] font-black uppercase tracking-tighter italic leading-none whitespace-nowrap watermark-text">
                   EL AULA.
                 </h1>
              </div>

              <div className="relative z-10 w-full max-w-4xl flex flex-col items-center space-y-10 animate-slide-up">
                {loginMode === 'MAIN' && (
                  <>
                    <div className="text-center space-y-4">
                      <div className="inline-block bg-yellow-400 border-4 border-black px-6 py-2 rounded-full font-black text-xs uppercase tracking-widest shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                        Triada Educativa Aumentada
                      </div>
                      <h2 className="text-3xl md:text-5xl font-black uppercase tracking-tighter italic">
                        DISEÑO PEDAGÓGICO <span className="text-blue-600">INTELIGENTE</span>
                      </h2>
                    </div>

                    <div className="w-full max-w-md bg-white/95 backdrop-blur-lg border-8 border-black p-6 md:p-12 shadow-[15px_15px_0px_rgba(0,0,0,1)] md:shadow-[25px_25px_0px_rgba(0,0,0,1)] rounded-[40px] md:rounded-[50px] space-y-6 md:space-y-8">
                      <div className="space-y-2 text-center">
                        <h3 className="text-2xl font-black uppercase tracking-tighter italic">INGRESAR</h3>
                        <div className="h-2 w-16 bg-blue-600 mx-auto rounded-full"></div>
                      </div>
                      
                      <div className="grid gap-4">
                        <button 
                          onClick={() => setLoginMode('STUDENT')} 
                          className="w-full bg-teal-600 text-white font-bold py-4 rounded-xl border border-teal-800 text-lg uppercase tracking-widest shadow-lg hover:bg-teal-500 hover:shadow-xl hover:-translate-y-0.5 transition-all"
                        >
                          ESTUDIANTE 🚀
                        </button>
                        <button 
                          onClick={() => setLoginMode('TEACHER')} 
                          className="w-full bg-indigo-700 text-white font-bold py-4 rounded-xl border border-indigo-900 text-lg uppercase tracking-widest shadow-lg hover:bg-indigo-600 hover:shadow-xl hover:-translate-y-0.5 transition-all"
                        >
                          DOCENTE 🏫
                        </button>
                        
                        {/* NUEVOS BOTONES DE RESULTADOS */}
                        <div className="flex flex-col sm:flex-row gap-4">
                            <button 
                                onClick={() => { setLoginMode('RESULTS'); setIsAccessGranted(false); setAccessCode(''); setLoginError(''); }}
                                className="flex-1 bg-violet-600 text-white font-bold py-4 rounded-xl border border-violet-800 text-sm uppercase tracking-widest shadow-lg hover:bg-violet-500 hover:shadow-xl hover:-translate-y-0.5 transition-all"
                            >
                                RESULTADOS 📊
                            </button>
                            <button 
                                onClick={() => { setLoginMode('ANALYSIS'); setIsAccessGranted(false); setAccessCode(''); setLoginError(''); }}
                                className="flex-1 bg-slate-600 text-white font-bold py-4 rounded-xl border border-slate-800 text-sm uppercase tracking-widest shadow-lg hover:bg-slate-500 hover:shadow-xl hover:-translate-y-0.5 transition-all"
                            >
                                ANÁLISIS 📈
                            </button>
                        </div>

                        <div className="pt-6 border-t-2 border-slate-100 mt-2">
                          <button 
                            onClick={() => setLoginMode('ADMIN')} 
                            className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl border-4 border-black text-[10px] uppercase tracking-widest hover:bg-black transition-all"
                          >
                            ORGANIZADOR ⚙️
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {loginMode !== 'MAIN' && loginMode !== 'RESULTS_STUDENT' && loginMode !== 'RESULTS_TEACHER' && (
                  <div className="w-full max-w-md bg-white/95 backdrop-blur-lg border-8 border-black p-10 md:p-12 shadow-[20px_20px_0px_rgba(0,0,0,1)] rounded-[45px] space-y-8">
                    <button 
                      onClick={() => {setLoginMode('MAIN'); setLoginError('');}} 
                      className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all mb-4"
                    >
                      <div className="w-6 h-6 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
                         <span className="text-white text-sm font-black pb-0.5 group-hover:text-black group-hover:-translate-x-0.5 transition-transform">←</span>
                      </div>
                      <span className="font-black text-[10px] uppercase tracking-widest text-black">Volver atras</span>
                    </button>
                    
                    {loginMode === 'RESULTS' || loginMode === 'ANALYSIS' ? (
                        <>
                            <div className="space-y-2 text-center">
                                <h2 className="text-3xl font-black uppercase tracking-tighter italic leading-none">
                                    {loginMode === 'RESULTS' ? 'RESULTADOS' : 'ANÁLISIS'}
                                </h2>
                                <div className={`h-2 w-16 mx-auto rounded-full ${loginMode === 'RESULTS' ? 'bg-violet-600' : 'bg-slate-600'}`}></div>
                                {!isAccessGranted && <p className="text-xs font-bold text-slate-500 uppercase pt-2">Acceso Restringido</p>}
                            </div>
                            
                            {!isAccessGranted ? (
                                <div className="space-y-6">
                                    <input 
                                        type="password" 
                                        placeholder="CÓDIGO DE ACCESO" 
                                        className="w-full bg-slate-50 border-4 border-black rounded-2xl px-6 py-5 text-center text-2xl font-black uppercase outline-none focus:bg-white" 
                                        value={accessCode} 
                                        onChange={e => setAccessCode(e.target.value.toUpperCase())} 
                                        onKeyDown={e => e.key === 'Enter' && validateAccessCode()} 
                                    />
                                    {loginError && (
                                        <div className="bg-red-50 border-2 border-red-500 p-3 rounded-xl">
                                            <p className="text-red-600 font-black text-center text-[10px] uppercase animate-pulse">{loginError}</p>
                                        </div>
                                    )}
                                    <button 
                                        onClick={validateAccessCode}
                                        className="w-full bg-black text-white font-black py-6 rounded-3xl border-b-8 border-slate-700 text-xl uppercase tracking-widest hover:translate-y-1 hover:border-b-4 transition-all active:scale-95"
                                    >
                                        VERIFICAR
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4 animate-fade-in">
                                    {loginMode === 'RESULTS' ? (
                                        <>
                                            <p className="text-xs font-bold text-slate-500 uppercase text-center mb-4">Selecciona una categoría</p>
                                            <button 
                                                onClick={() => setLoginMode('RESULTS_STUDENT')}
                                                className="w-full bg-white text-black font-black py-6 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-teal-50 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all flex items-center justify-between px-8"
                                            >
                                                <span>ESTUDIANTES</span>
                                                <span className="text-2xl">🚀</span>
                                            </button>
                                            <button 
                                                onClick={() => setLoginMode('RESULTS_TEACHER')}
                                                className="w-full bg-white text-black font-black py-6 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-indigo-50 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all flex items-center justify-between px-8"
                                            >
                                                <span>DOCENTES</span>
                                                <span className="text-2xl">🏫</span>
                                            </button>
                                        </>
                                    ) : (
                                        <div className="space-y-4 animate-fade-in">
                                            <p className="text-xs font-bold text-slate-500 uppercase text-center mb-4">Selecciona un nivel de análisis</p>
                                            <button 
                                                onClick={() => setLoginMode('RESULTS_STUDENT')}
                                                className="w-full bg-white text-black font-black py-6 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-teal-50 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all flex items-center justify-between px-8"
                                            >
                                                <span>ESTUDIANTES</span>
                                                <span className="text-2xl">🚀</span>
                                            </button>
                                            <button 
                                                onClick={() => setLoginMode('RESULTS_TEACHER')}
                                                className="w-full bg-white text-black font-black py-6 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-indigo-50 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all flex items-center justify-between px-8"
                                            >
                                                <span>DOCENTES</span>
                                                <span className="text-2xl">🏫</span>
                                            </button>
                                            <button 
                                                onClick={() => setLoginMode('RESULTS_GLOBAL')}
                                                className="w-full bg-slate-900 text-white font-black py-6 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-slate-800 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all flex items-center justify-between px-8"
                                            >
                                                <span>ANÁLISIS GLOBAL</span>
                                                <span className="text-2xl">🌍</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            <div className="space-y-2">
                            <h2 className="text-4xl font-black uppercase tracking-tighter italic leading-none">
                                {loginMode === 'ADMIN' ? 'ACCESO ORGANIZADOR' : loginMode === 'TEACHER' ? 'ACCESO DOCENTE' : 'ACCESO ALUMNO'}
                            </h2>
                            </div>
                            
                            <div className="space-y-6">
                            {loginMode === 'ADMIN' && (
                                <input 
                                type="password" 
                                placeholder="CÓDIGO" 
                                className="w-full bg-slate-50 border-4 border-black rounded-2xl px-6 py-5 text-center text-2xl font-black uppercase outline-none focus:bg-white" 
                                value={adminCode} 
                                onChange={e => setAdminCode(e.target.value.toUpperCase())} 
                                onKeyDown={e => e.key === 'Enter' && validateAdminLogin()} 
                                />
                            )}
                            {loginMode === 'TEACHER' && (
                                <input 
                                type="text" 
                                placeholder="TCH-XXXX" 
                                className="w-full bg-slate-50 border-4 border-black rounded-2xl px-6 py-5 text-center text-2xl font-black uppercase outline-none focus:bg-white" 
                                value={teacherCode} 
                                onChange={e => setTeacherCode(e.target.value.toUpperCase())} 
                                onKeyDown={e => e.key === 'Enter' && validateTeacherLogin()} 
                                />
                            )}
                            {loginMode === 'STUDENT' && (
                                <input 
                                type="text" 
                                placeholder="TAE-XXXX" 
                                className="w-full bg-slate-50 border-4 border-black rounded-2xl px-6 py-5 text-center text-2xl font-black uppercase outline-none focus:bg-white" 
                                value={studentCode} 
                                onChange={e => setStudentCode(e.target.value.toUpperCase())} 
                                onKeyDown={e => e.key === 'Enter' && validateStudentLogin()} 
                                />
                            )}

                            {loginError && (
                                <div className="bg-red-50 border-2 border-red-500 p-3 rounded-xl">
                                <p className="text-red-600 font-black text-center text-[10px] uppercase animate-pulse">{loginError}</p>
                                </div>
                            )}

                            <button 
                                onClick={() => {
                                if (loginMode === 'ADMIN') validateAdminLogin();
                                if (loginMode === 'TEACHER') validateTeacherLogin();
                                if (loginMode === 'STUDENT') validateStudentLogin();
                                }}
                                className="w-full bg-black text-white font-black py-6 rounded-3xl border-b-8 border-slate-700 text-xl uppercase tracking-widest hover:translate-y-1 hover:border-b-4 transition-all active:scale-95"
                            >
                                ENTRAR AHORA
                            </button>
                            </div>
                        </>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="animate-slide-up">
              {currentUser?.role === UserRole.ADMIN && (
                <AdminDashboard 
                  teachers={teachers} 
                  onAddTeacher={handleAddTeacher} 
                  onToggleStatus={handleToggleTeacherStatus} 
                  onDeleteTeacher={handleDeleteTeacher} 
                  onDeleteCourse={handleDeleteCourse}
                  courses={courses} 
                  onAddStudentToCourse={handleAddStudentToCourse} 
                  currentUser={currentUser} 
                  setCurrentUser={setCurrentUser} 
                  activities={activities} 
                  onLogout={handleLogout} 
                  onImportCloud={handleImportState}
                  studentProfiles={studentProfiles}
                  onFullRestore={handleSafeMergeRestore}
                  onSave={handleGlobalSave}
                  systemConfig={systemConfig}
                  onConfigUpdate={setSystemConfig}
                />
              )}
              {currentUser?.role === UserRole.TEACHER && (
                <TeacherDashboard 
                  courses={courses.filter(c => c.teacherId === currentUser.id)} 
                  allStudentProfiles={studentProfiles} 
                  onActivitiesGenerated={addActivities} 
                  onUpdateCourse={handleUpdateCourse} 
                  teacher={currentUser} 
                  onLogout={handleLogout}
                  onConfigUpdate={setSystemConfig}
                  onSave={handleGlobalSave}
                  systemConfig={systemConfig}
                  onUpdateTeacher={handleUpdateTeacher}
                />
              )}
              {currentUser?.role === UserRole.STUDENT && (
                <StudentDashboard 
                  profile={studentProfiles.find(p => p.anonymousCode === currentUser.id) || { studentId: `std-${currentUser.id}`, anonymousCode: currentUser.id, interviewResponses: [], likertScores: {}, interests: [], motivators: [], isProfileComplete: false }} 
                  activities={activities.filter(a => a.studentCode === currentUser.id && (a.status === ActivityStatus.SENT || a.status === ActivityStatus.IN_PROGRESS || a.status === ActivityStatus.COMPLETED))} 
                  course={courses.find(c => c.studentCodes.includes(currentUser.id))}
                  onProfileUpdate={updateStudentProfile} 
                  onActivityComplete={completeActivity} 
                  onLogout={handleLogout}
                  onSave={handleGlobalSave}
                  systemConfig={systemConfig}
                />
              )}
            </div>
          )}
          
          {/* VISTAS DE RESULTADOS (FUERA DEL LOGIN NORMAL) */}
          {(loginMode === 'RESULTS_STUDENT' || loginMode === 'RESULTS_TEACHER' || loginMode === 'RESULTS_GLOBAL') && (
            <ResultsDashboard 
                type={loginMode === 'RESULTS_STUDENT' ? 'STUDENT' : loginMode === 'RESULTS_TEACHER' ? 'TEACHER' : 'GLOBAL'}
                profiles={studentProfiles}
                activities={activities}
                courses={courses}
                teachers={teachers}
                onBack={() => setLoginMode(loginMode === 'RESULTS_GLOBAL' || loginMode === 'RESULTS_TEACHER' || loginMode === 'RESULTS_STUDENT' ? 'ANALYSIS' : 'RESULTS')}
            />
          )}
        </Layout>
      )}
    </div>
  );
};

export default App;
