
import React, { useState, useEffect } from 'react';
import { UserRole, User, Course, StudentProfile, Activity, ActivityStatus, StudentMapping, SystemConfig } from '../types';
import { INITIAL_TEACHERS, INITIAL_COURSES } from '../constants';
import Layout from './Layout';
import AdminDashboard from './AdminDashboard';
import TeacherDashboard from './TeacherDashboard';
import StudentDashboard from './StudentDashboard';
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

  const [loginMode, setLoginMode] = useState<'MAIN' | 'ADMIN' | 'TEACHER' | 'STUDENT'>('MAIN');
  const [adminCode, setAdminCode] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [studentCode, setStudentCode] = useState('');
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

  const handleAddTeacher = (name: string) => {
    const newTeacher: User = {
      id: `tea_${Math.random().toString(36).substr(2, 9)}_${Date.now()}`,
      name: name.trim(),
      role: UserRole.TEACHER,
      courseIds: [],
      isActive: true,
      loginCode: generateTeacherCode()
    };
    setTeachers(prev => [...prev, newTeacher]);
  };

  const handleToggleTeacherStatus = (id: string) => {
    setTeachers(prev => prev.map(t => 
      t.id === id ? { ...t, isActive: !t.isActive } : t
    ));
  };

  const handleDeleteTeacher = (id: string) => {
    setTeachers(prev => prev.filter(t => t.id !== id));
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

  const validateAdminLogin = () => {
    setLoginError('');
    if (adminCode === 'TDBDZ26' || adminCode === 'ETPF26') {
      setCurrentUser({ id: 'admin-main', name: 'Administración TAEGEN', role: UserRole.ADMIN });
      setIsLoggedIn(true);
    } else {
      setLoginError('Código Incorrecto.');
    }
  };

  const validateTeacherLogin = () => {
    setLoginError('');
    const code = teacherCode.trim().toUpperCase();
    const found = teachers.find(t => t.isActive && t.loginCode === code);
    if (found) {
      setCurrentUser(found);
      setIsLoggedIn(true);
    } else {
      setLoginError('Código docente no válido.');
    }
  };

  const validateStudentLogin = () => {
    setLoginError('');
    const code = studentCode.trim().toUpperCase();
    
    // Acceso Demo STU-DEMO (o legacy STU-10PF)
    if (code === 'STU-10PF' || code === 'STU-DEMO') {
      setCurrentUser({ id: code, name: 'Estudiante Demo', role: UserRole.STUDENT });
      setIsLoggedIn(true);
      return;
    }

    const isValid = courses.some(c => c.studentCodes.includes(code));
    if (isValid) {
      setCurrentUser({ id: code, name: 'Estudiante', role: UserRole.STUDENT });
      setIsLoggedIn(true);
    } else {
      setLoginError('Código no reconocido.');
    }
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setCurrentUser(null);
    setLoginMode('MAIN');
    setAdminCode('');
    setTeacherCode('');
    setStudentCode('');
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

  // --- FUNCIÓN GLOBAL DE GUARDADO ---
  const handleGlobalSave = async () => {
    const fullState = { teachers, courses, activities, studentProfiles };
    // 1. LocalStorage (Automático por efectos)
    
    // 2. Nube (Firebase)
    if (cloudIsAvailable()) {
      try {
        await saveStateToCloud(fullState);
        return true;
      } catch (e) {
        console.error("Error saving to cloud:", e);
        return false;
      }
    } else {
      console.warn("Cloud not configured");
      return false; // Indicamos que no se guardó en la nube
    }
  };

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

                    <div className="w-full max-w-md bg-white/95 backdrop-blur-lg border-8 border-black p-8 md:p-12 shadow-[25px_25px_0px_rgba(0,0,0,1)] rounded-[50px] space-y-8">
                      <div className="space-y-2 text-center">
                        <h3 className="text-2xl font-black uppercase tracking-tighter italic">INGRESAR</h3>
                        <div className="h-2 w-16 bg-blue-600 mx-auto rounded-full"></div>
                      </div>
                      
                      <div className="grid gap-5">
                        <button 
                          onClick={() => setLoginMode('STUDENT')} 
                          className="w-full bg-emerald-500 text-white font-black py-5 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 transition-all"
                        >
                          ESTUDIANTE 🚀
                        </button>
                        <button 
                          onClick={() => setLoginMode('TEACHER')} 
                          className="w-full bg-blue-600 text-white font-black py-5 rounded-3xl border-4 border-black text-lg uppercase tracking-widest shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-1 hover:translate-y-1 transition-all"
                        >
                          DOCENTE 🏫
                        </button>
                        <div className="pt-6 border-t-2 border-slate-100 mt-2">
                          <button 
                            onClick={() => setLoginMode('ADMIN')} 
                            className="w-full bg-slate-900 text-white font-black py-4 rounded-2xl border-4 border-black text-[10px] uppercase tracking-widest hover:bg-black transition-all"
                          >
                            ADMINISTRACIÓN ⚙️
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {loginMode !== 'MAIN' && (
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
                    
                    <div className="space-y-2">
                      <h2 className="text-4xl font-black uppercase tracking-tighter italic leading-none">
                        {loginMode === 'ADMIN' ? 'ACCESO ADMIN' : loginMode === 'TEACHER' ? 'ACCESO DOCENTE' : 'ACCESO ALUMNO'}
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
                />
              )}
              {currentUser?.role === UserRole.TEACHER && (
                <TeacherDashboard 
                  courses={courses.filter(c => c.teacherId === currentUser.id)} 
                  allStudentProfiles={studentProfiles} 
                  onActivitiesGenerated={addActivities} 
                  onUpdateCourse={handleUpdateCourse} 
                  teacherId={currentUser.id} 
                  onLogout={handleLogout}
                  onConfigUpdate={setSystemConfig}
                  onSave={handleGlobalSave}
                />
              )}
              {currentUser?.role === UserRole.STUDENT && (
                <StudentDashboard 
                  profile={studentProfiles.find(p => p.anonymousCode === currentUser.id) || { studentId: `std-${currentUser.id}`, anonymousCode: currentUser.id, interviewResponses: [], likertScores: {}, interests: [], motivators: [], isProfileComplete: false }} 
                  activities={activities.filter(a => a.studentCode === currentUser.id)} 
                  course={courses.find(c => c.studentCodes.includes(currentUser.id))}
                  onProfileUpdate={updateStudentProfile} 
                  onActivityComplete={completeActivity} 
                  onLogout={handleLogout}
                  onSave={handleGlobalSave}
                />
              )}
            </div>
          )}
        </Layout>
      )}
    </div>
  );
};

export default App;
