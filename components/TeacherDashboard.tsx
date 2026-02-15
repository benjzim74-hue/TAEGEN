
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Course, TeacherInput, Activity, ActivityFormat, ActivityStatus, StudentProfile, StudentMapping } from '../types';
import { geminiService } from '../services/geminiService';
import VoiceAssistant from './VoiceAssistant';

interface TeacherDashboardProps {
  courses: Course[];
  onActivitiesGenerated: (activities: Activity[]) => void;
  allStudentProfiles: StudentProfile[];
  onUpdateCourse: (course: Course) => void;
  teacherId: string;
  onLogout: () => void;
}

const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ 
  courses, 
  onActivitiesGenerated, 
  allStudentProfiles, 
  onUpdateCourse,
  teacherId,
  onLogout
}) => {
  const [view, setView] = useState<'MENU' | 'ROSTER' | 'CLASSES'>('MENU');
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [unlockKeyInput, setUnlockKeyInput] = useState('');
  
  const [newCourseData, setNewCourseData] = useState({ year: '', division: '', shift: '' });
  const [isCreatingCourse, setIsCreatingCourse] = useState(false);
  const [studentNameInput, setStudentNameInput] = useState('');

  const [input, setInput] = useState<TeacherInput>({
    curricularSpace: '', 
    grade: '', 
    topic: '', 
    generalObjective: '', 
    specificObjectives: [''], 
    durationMinutes: '', 
    dueDate: '',
    dueTime: '',
    resources: '', 
    courseId: ''
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [tempActivities, setTempActivities] = useState<Activity[]>([]);

  // Estados para Asistente y Seguridad Master
  const [showVoice, setShowVoice] = useState(false);
  const [voiceInitMode, setVoiceInitMode] = useState<'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED'>('STANDARD');
  
  // Modal de Selección de Método de Ingreso Master
  const [showMasterSelection, setShowMasterSelection] = useState(false);
  const [showWrittenAuth, setShowWrittenAuth] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [showPasswordChars, setShowPasswordChars] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showWrittenAuth && passwordInputRef.current) {
      setTimeout(() => passwordInputRef.current?.focus(), 100);
    }
  }, [showWrittenAuth]);

  const isProfileDeadlinePassed = useMemo(() => {
    if (!selectedCourse?.profileDeadlineDate || !selectedCourse?.profileDeadlineTime) return false;
    const deadline = new Date(`${selectedCourse.profileDeadlineDate}T${selectedCourse.profileDeadlineTime}`);
    return new Date() > deadline;
  }, [selectedCourse]);

  // Instrucción Dinámica para la IA basada en la Tesis TAEGEN (Incluye correcciones aprendidas)
  const currentSystemInstruction = useMemo(() => {
    // Obtenemos la base dinámica que incluye las correcciones guardadas por el Prof. Zimerman
    const baseInstruction = geminiService.getDynamicKnowledgeBase() + `
      ROL: Eres el Asistente Pedagógico Experto del modelo TAEGEN para DOCENTES.
      TU MISIÓN: Ayudar al docente a transitar de un modelo tradicional a uno mediado por IA, reduciendo su incertidumbre y carga operativa.
    `;

    if (view === 'MENU') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Menú Principal.
        ACCIÓN: Explica brevemente que TAEGEN requiere dos pasos fundamentales:
        1. Gestión Administrativa (Comisiones): Crear el espacio y asegurar el acceso equitativo.
        2. Gestión Pedagógica (Clases): Donde ocurre la "magia" de la personalización masiva.
      `;
    }
    
    if (view === 'ROSTER') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Gestión de Comisiones (Roster).
        ACCIÓN: Asiste en la carga de alumnos.
        RECORDATORIO IMPORTANTE: Explica que el "Código TAE" anonimizado es crucial para la ética del modelo (Capítulo III, apartado ético). Sin este código, no hay protección de datos ni personalización segura.
      `;
    }

    if (view === 'CLASSES') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Planificador de Clases (TPACK en acción).
        ACCIÓN: Guía al docente para definir objetivos claros.
        CONSEJO PEDAGÓGICO: Si el docente pregunta qué poner en "Tema", sugiérele temas que permitan vinculación con la realidad (Aprendizaje Significativo).
        EXPLICA EL PROCESO: "Profe, primero defina el QUÉ (objetivo). Luego, la IA se encargará del CÓMO (personalización) usando los perfiles de los chicos."
      `;
    }

    return baseInstruction;
  }, [view]);

  const handleGoBackToMenu = () => {
    setView('MENU');
    setSelectedCourse(null);
    setIsUnlocked(false);
    setUnlockKeyInput('');
    setTempActivities([]);
  };

  const handleCopy = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        alert(`¡Copiado!: ${text}`);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "0";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        if (successful) {
          alert(`¡Copiado!: ${text}`);
        } else {
          throw new Error('Fallback failed');
        }
      }
    } catch (err) {
      console.error('Error al copiar:', err);
      alert('Error al copiar. Selecciona el código manualmente.');
    }
  };

  const generateStudentCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = 'TAE-';
    for (let i = 0; i < 4; i++) { result += chars.charAt(Math.floor(Math.random() * chars.length)); }
    return result;
  };

  const handleCreateCourse = async () => {
    if (!newCourseData.year || !newCourseData.division) { 
      alert("Completa Año y División."); 
      return; 
    }
    
    setIsCreatingCourse(true);
    try {
      const generatedKey = await geminiService.generateAccessKey();
      const newCourse: Course = {
        id: `course-${Date.now()}`,
        name: `${newCourseData.year}° "${newCourseData.division}"`,
        teacherId: teacherId, 
        studentCodes: [], 
        studentMappings: [], 
        year: newCourseData.year, 
        division: newCourseData.division, 
        shift: newCourseData.shift,
        accessKey: generatedKey
      };
      onUpdateCourse(newCourse);
      alert(`Comisión creada con éxito. La clave generada por IA es: ${generatedKey}`);
      setNewCourseData({ year: '', division: '', shift: '' });
    } catch (e) {
      alert("Error al generar la clave con IA. Reintente.");
    } finally {
      setIsCreatingCourse(false);
    }
  };

  const handleAddStudent = () => {
    if (!selectedCourse || !studentNameInput.trim()) return;
    const name = studentNameInput.trim();
    if (selectedCourse.studentMappings?.some(m => m.name.toLowerCase() === name.toLowerCase())) { alert("Ya existe."); return; }
    const newMapping: StudentMapping = { name, code: generateStudentCode() };
    const updated = { ...selectedCourse, studentMappings: [...(selectedCourse.studentMappings || []), newMapping], studentCodes: [...selectedCourse.studentCodes, newMapping.code] };
    onUpdateCourse(updated);
    setSelectedCourse(updated);
    setStudentNameInput('');
  };

  const removeStudent = (code: string) => {
    if (!selectedCourse || !window.confirm("¿Eliminar?")) return;
    const updated = { ...selectedCourse, studentMappings: selectedCourse.studentMappings?.filter(m => m.code !== code), studentCodes: selectedCourse.studentCodes.filter(c => c !== code) };
    onUpdateCourse(updated);
    setSelectedCourse(updated);
  };

  const handleUnlockCourse = () => {
    if (selectedCourse && unlockKeyInput.toUpperCase() === selectedCourse.accessKey) {
      setIsUnlocked(true);
      setUnlockKeyInput('');
    } else {
      alert("Clave incorrecta.");
    }
  };

  const handleUpdateProfileDeadline = (field: 'date' | 'time', value: string) => {
    if (!selectedCourse) return;
    const updatedCourse = {
      ...selectedCourse,
      [field === 'date' ? 'profileDeadlineDate' : 'profileDeadlineTime']: value
    };
    onUpdateCourse(updatedCourse);
    setSelectedCourse(updatedCourse);
  };

  const handleGenerate = async () => {
    if (!selectedCourse || selectedCourse.studentCodes.length === 0) { alert("Seleccione comisión con alumnos."); return; }
    if (!input.topic || !input.dueDate || !input.dueTime) { alert("Faltan datos de la clase."); return; }
    if (!isProfileDeadlinePassed) { alert("Aún no ha expirado el tiempo límite para los perfiles estudiantiles. La personalización requiere los datos de intereses."); return; }
    
    setIsGenerating(true);
    const newActivities: Activity[] = [];
    for (const code of selectedCourse.studentCodes) {
      let profile = allStudentProfiles.find(p => p.anonymousCode === code) || { studentId: `std-${code}`, anonymousCode: code, interviewResponses: [], likertScores: {}, interests: [], motivators: [], isProfileComplete: false };
      try {
        const aiResponse = await geminiService.generatePersonalizedActivity(profile, { ...input, grade: selectedCourse.name });
        newActivities.push({
          id: `act-${Date.now()}-${code}`, 
          courseId: selectedCourse.id, 
          studentCode: code, 
          topic: input.topic, 
          objectives: [input.generalObjective], 
          content: JSON.stringify(aiResponse), 
          format: (aiResponse.format as ActivityFormat) || ActivityFormat.PROJECT, 
          status: ActivityStatus.PENDING_REVIEW, 
          teacherId: teacherId 
        });
      } catch (e) { console.error(e); }
    }
    setTempActivities(newActivities);
    setIsGenerating(false);
  };

  const approveAll = () => {
    onActivitiesGenerated(tempActivities.map(a => ({ ...a, status: ActivityStatus.APPROVED })));
    setTempActivities([]);
    setInput({ curricularSpace: '', grade: '', topic: '', generalObjective: '', specificObjectives: [''], durationMinutes: '', dueDate: '', dueTime: '', resources: '', courseId: '' });
    setSelectedCourse(null);
    setIsUnlocked(false);
    alert("Actividades publicadas con éxito. Ahora son visibles para los estudiantes.");
    setView('MENU');
  };

  // --- LÓGICA DE AUTENTICACIÓN MASTER ---
  
  const handleVerifyWrittenPassword = () => {
    const validCodes = ['TDBDZ26', 'ETPF26']; // Aceptamos ambas por seguridad
    if (validCodes.includes(masterPassword.trim().toUpperCase())) {
      setShowWrittenAuth(false);
      setMasterPassword('');
      setVoiceInitMode('GOLDEN');
      setShowVoice(true);
    } else {
      alert("CLAVE ESCRITA INCORRECTA.");
    }
  };

  const handleSelectOralAuth = () => {
    setShowMasterSelection(false);
    setVoiceInitMode('AUTH_REQUIRED'); // Activa modo "Escuchar clave verbal"
    setShowVoice(true);
  };

  return (
    <div className="space-y-6 animate-fade-in bg-white max-w-6xl mx-auto pb-20 px-4 min-h-screen">
      
      {/* Botones Flotantes de Asistencia IA */}
      
      {/* Botón Standard (IZQUIERDA - AZUL) */}
      <div className="fixed bottom-6 left-6 z-[100] flex flex-col items-center gap-2">
        <button
          onClick={() => {
            setVoiceInitMode('STANDARD');
            setShowVoice(true);
          }}
          className="bg-indigo-600 text-white p-5 rounded-full border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:scale-110 hover:-translate-y-1 hover:shadow-[8px_8px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all group relative"
          aria-label="Asistente de Orientación IA"
        >
          <span className="text-3xl block group-hover:rotate-12 transition-transform">🤖</span>
        </button>
        <div className="bg-white border-2 border-black px-3 py-1 rounded-xl shadow-[3px_3px_0px_rgba(0,0,0,1)]">
            <span className="text-[10px] font-black uppercase tracking-tight">¿En qué puedo ayudarte?</span>
        </div>
      </div>

      {/* Botón Dorado Master (DERECHA - 50% MÁS PEQUEÑO) */}
      <div className="fixed bottom-6 right-6 z-[100]">
        <button
          onClick={() => setShowMasterSelection(true)}
          className="bg-[#D4AF37] text-black p-2 rounded-full border-4 border-black shadow-[3px_3px_0px_rgba(0,0,0,1)] hover:scale-110 hover:-translate-y-1 hover:shadow-[5px_5px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all group relative"
          aria-label="Asistente Master"
        >
          <span className="text-lg block group-hover:rotate-12 transition-transform">🤖</span>
          <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-black text-[#D4AF37] text-[9px] font-black uppercase px-2 py-1 rounded border border-[#D4AF37] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
              Master
          </span>
        </button>
      </div>

      {/* Modal 1: Selección de Método de Ingreso */}
      {showMasterSelection && (
        <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
           <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-md w-full text-center space-y-6">
              <div className="flex justify-center mb-2">
                 <div className="w-20 h-20 bg-[#D4AF37] rounded-full border-4 border-black flex items-center justify-center text-4xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                    🤖
                 </div>
              </div>
              <div>
                <h3 className="text-3xl font-black uppercase italic tracking-tighter">ASISTENTE TAEGEN</h3>
                <p className="text-sm font-bold text-slate-500 uppercase mt-2">¿Cómo deseas ingresar al Modo Master?</p>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                 <button 
                   onClick={() => {
                     setShowMasterSelection(false);
                     setShowWrittenAuth(true);
                   }}
                   className="bg-slate-100 hover:bg-slate-200 border-4 border-black p-6 rounded-3xl flex flex-col items-center gap-2 transition-all active:scale-95"
                 >
                    <span className="text-3xl">📝</span>
                    <span className="font-black uppercase text-xs">ESCRITA</span>
                 </button>
                 <button 
                   onClick={handleSelectOralAuth}
                   className="bg-yellow-100 hover:bg-yellow-200 border-4 border-black p-6 rounded-3xl flex flex-col items-center gap-2 transition-all active:scale-95"
                 >
                    <span className="text-3xl">🎙️</span>
                    <span className="font-black uppercase text-xs">ORAL</span>
                 </button>
              </div>
              
              <button onClick={() => setShowMasterSelection(false)} className="text-xs font-black uppercase underline text-slate-400 hover:text-red-500">
                Cancelar
              </button>
           </div>
        </div>
      )}

      {/* Modal 2: Ingreso Escrito (MEJORADO) */}
      {showWrittenAuth && (
        <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-yellow-400 p-8 rounded-[30px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] max-w-sm w-full space-y-6">
             <div className="text-center">
               <h3 className="text-2xl font-black uppercase italic tracking-tighter">CLAVE ESCRITA</h3>
               <p className="text-xs font-bold uppercase tracking-widest mt-2">Solo Organizadores</p>
             </div>
             
             <div className="relative">
               <input 
                 ref={passwordInputRef}
                 type={showPasswordChars ? "text" : "password"}
                 placeholder="CLAVE MASTER" 
                 className="w-full bg-white text-black border-4 border-black p-4 rounded-2xl text-center font-black uppercase tracking-widest text-xl pr-12 focus:outline-none focus:ring-4 focus:ring-black/20"
                 value={masterPassword}
                 onChange={e => setMasterPassword(e.target.value.toUpperCase())}
                 onKeyDown={e => e.key === 'Enter' && handleVerifyWrittenPassword()}
               />
               <button 
                 onClick={() => setShowPasswordChars(!showPasswordChars)}
                 className="absolute right-4 top-1/2 -translate-y-1/2 text-2xl opacity-50 hover:opacity-100"
                 tabIndex={-1}
               >
                 {showPasswordChars ? "🙉" : "👁️"}
               </button>
             </div>

             <div className="flex gap-2">
                <button onClick={() => setShowWrittenAuth(false)} className="flex-1 bg-white border-4 border-black py-3 rounded-xl font-black uppercase text-xs hover:bg-slate-100">Cancelar</button>
                <button onClick={handleVerifyWrittenPassword} className="flex-1 bg-black text-white border-4 border-black py-3 rounded-xl font-black uppercase text-xs hover:bg-slate-800">ENTRAR</button>
             </div>
          </div>
        </div>
      )}

      {showVoice && (
        <VoiceAssistant 
          onClose={() => setShowVoice(false)} 
          systemInstruction={currentSystemInstruction}
          initialMode={voiceInitMode}
        />
      )}
      
      {/* Resto del contenido según la vista */}
      {view === 'MENU' && (
        <div className="max-w-4xl mx-auto space-y-10 animate-fade-in py-10">
           <div className="flex justify-start">
             <button 
                onClick={onLogout} 
                className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
             >
                <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
                    <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
                </div>
                <span className="font-black text-xs uppercase tracking-widest text-black">SALIR AL INICIO</span>
             </button>
           </div>
           <div className="text-center space-y-4">
            <h2 className="text-5xl font-black text-black uppercase tracking-tighter leading-none italic">PANEL <span className="text-blue-600">DOCENTE</span></h2>
            <p className="text-slate-500 font-bold uppercase text-xs tracking-widest">Gestión de Triada Educativa Aumentada</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <button onClick={() => setView('ROSTER')} className="bg-white border-4 border-slate-900 rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all group">
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform origin-left">📋</div>
              <h3 className="text-xl font-black uppercase mb-2">Comisiones</h3>
              <p className="text-slate-500 text-sm font-bold">Alta de cursos y carga de alumnos.</p>
            </button>
            <button onClick={() => setView('CLASSES')} className="bg-white border-4 border-slate-900 rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all group">
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform origin-left">🏫</div>
              <h3 className="text-xl font-black uppercase mb-2">Clases</h3>
              <p className="text-slate-500 text-sm font-bold">Planificación de temas y diseño IA.</p>
            </button>
          </div>
        </div>
      )}

      {view !== 'MENU' && (
        <>
            <div className="flex items-center gap-4 mb-8 sticky top-[72px] bg-white/90 backdrop-blur-md py-4 z-40 border-b-4 border-slate-900">
                <button 
                  onClick={handleGoBackToMenu} 
                  className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all"
                >
                    <div className="w-6 h-6 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
                        <span className="text-white text-sm font-black pb-0.5 group-hover:text-black group-hover:-translate-x-0.5 transition-transform">←</span>
                    </div>
                    <span className="font-black text-[10px] uppercase tracking-widest text-black">MENÚ PRINCIPAL</span>
                </button>
                <div className="flex-1 text-center">
                    <h2 className="font-black uppercase text-xl tracking-tighter">{view === 'ROSTER' ? 'Gestión de Comisiones' : 'Planificación de Clases'}</h2>
                </div>
            </div>

            {view === 'ROSTER' && (
                <div className="space-y-6 animate-fade-in">
                <div className="bg-yellow-50 p-6 rounded-[32px] border-4 border-slate-900 shadow-[8px_8px_0px_rgba(0,0,0,1)]">
                    <h3 className="text-xl font-black text-black uppercase tracking-tighter mb-6">Nueva Comisión</h3>
                    <div className="grid md:grid-cols-4 gap-4 items-end">
                    <input type="text" placeholder="Año" className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold" value={newCourseData.year} onChange={e => setNewCourseData({...newCourseData, year: e.target.value})} />
                    <input type="text" placeholder="División" className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold" value={newCourseData.division} onChange={e => setNewCourseData({...newCourseData, division: e.target.value})} />
                    <select className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold" value={newCourseData.shift} onChange={e => setNewCourseData({...newCourseData, shift: e.target.value})}>
                        <option value="">Turno...</option>
                        <option value="Mañana">Mañana</option>
                        <option value="Tarde">Tarde</option>
                        <option value="Noche">Noche</option>
                    </select>
                    <button disabled={isCreatingCourse} onClick={handleCreateCourse} className="bg-blue-900 text-white font-black py-3 rounded-xl border-b-4 border-black uppercase text-xs disabled:opacity-50">
                        {isCreatingCourse ? "Generando..." : "Crear con Clave IA"}
                    </button>
                    </div>
                </div>
                <div className="grid lg:grid-cols-3 gap-6">
                    <div className="bg-white p-6 rounded-[32px] border-4 border-slate-900 shadow-[8px_8px_0px_rgba(0,0,0,1)]">
                    <h3 className="text-md font-black uppercase mb-4">
                      Mis Comisiones <span className="text-[10px] text-slate-500 ml-1">(Click a la comisión para acceder)</span>
                    </h3>
                    <div className="space-y-3">
                        {courses.length === 0 ? <p className="text-xs font-bold text-slate-400 italic">No hay comisiones creadas.</p> :
                        courses.map(c => (
                            <button 
                            key={c.id} 
                            onClick={() => setSelectedCourse(c)} 
                            className={`w-full p-4 rounded-2xl border-4 border-slate-900 text-left font-black uppercase transition-all shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none ${
                                selectedCourse?.id === c.id ? 'bg-blue-900 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                            >
                            {c.name}
                            </button>
                        ))
                        }
                    </div>
                    </div>
                    <div className="lg:col-span-2 bg-white p-6 rounded-[32px] border-4 border-slate-900 shadow-[8px_8px_0px_rgba(0,0,0,1)] min-h-[500px]">
                    {selectedCourse ? (
                        <>
                        <div className="flex items-center justify-between mb-6">
                            <h4 className="font-black uppercase text-xl">{selectedCourse.name}</h4>
                            <button 
                            onClick={() => handleCopy(selectedCourse.accessKey)}
                            className="group flex items-center gap-2 bg-yellow-400 hover:bg-yellow-500 border-2 border-slate-900 px-3 py-1 rounded-xl shadow-[2px_2px_0px_rgba(0,0,0,1)] transition-all cursor-pointer active:scale-95"
                            >
                            <span className="text-[10px] font-mono font-black italic select-all">CLAVE IA: {selectedCourse.accessKey}</span>
                            <span className="text-[10px]">📋</span>
                            </button>
                        </div>
                        <div className="flex gap-2 mb-6">
                            <input type="text" placeholder="Nombre y apellido del alumno..." className="flex-1 bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold placeholder:text-slate-400" value={studentNameInput} onChange={e => setStudentNameInput(e.target.value)} />
                            <button onClick={handleAddStudent} className="bg-emerald-500 font-black px-6 py-3 rounded-xl border-b-4 border-black uppercase text-xs">Agregar</button>
                        </div>
                        <div className="overflow-y-auto max-h-[400px] border-2 border-slate-100 rounded-2xl no-scrollbar">
                            <table className="w-full text-left">
                            <thead className="bg-slate-900 text-white sticky top-0"><tr><th className="p-4 text-[9px] uppercase">Estudiante</th><th className="p-4 text-[9px] uppercase">Código TAEGEN</th><th className="p-4"></th></tr></thead>
                            <tbody className="divide-y-2">
                                {selectedCourse.studentMappings?.length === 0 ? <tr><td colSpan={3} className="p-8 text-center text-xs font-bold text-slate-400">Sin alumnos cargados.</td></tr> :
                                selectedCourse.studentMappings?.map(m => (
                                    <tr key={m.code} className="hover:bg-slate-50 transition-colors">
                                    <td className="p-4 text-[12px] font-black uppercase">{m.name}</td>
                                    <td className="p-4">
                                        <button 
                                        onClick={() => handleCopy(m.code)}
                                        className="group flex items-center gap-2 bg-yellow-50 hover:bg-yellow-100 border-2 border-slate-900 px-3 py-1 rounded transition-colors cursor-pointer active:scale-95"
                                        >
                                        <span className="font-mono font-black text-[11px] select-all">{m.code}</span>
                                        <span className="text-[10px] opacity-60 group-hover:opacity-100">📋</span>
                                        </button>
                                    </td>
                                    <td className="p-4 text-right"><button onClick={() => removeStudent(m.code)} className="text-red-500 hover:scale-110 transition-transform">🗑️</button></td>
                                    </tr>
                                ))
                                }
                            </tbody>
                            </table>
                        </div>
                        </>
                    ) : (
                        <div className="flex items-center justify-center h-full text-slate-300 font-black uppercase text-sm">Selecciona una comisión para gestionar alumnos</div>
                    )}
                    </div>
                </div>
                </div>
            )}

            {view === 'CLASSES' && (
                <div className="space-y-6 animate-fade-in">
                
                {!isUnlocked ? (
                    <div className="max-w-md mx-auto bg-yellow-50 p-10 rounded-[48px] border-8 border-slate-900 shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8 mt-12">
                    <h3 className="text-3xl font-black uppercase tracking-tighter text-center">Acceso de Clase</h3>
                    <select className="w-full bg-white border-4 border-black p-4 rounded-2xl font-bold" onChange={e => setSelectedCourse(courses.find(c => c.id === e.target.value) || null)}>
                        <option value="">Selecciona Comisión...</option>
                        {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <input type="text" placeholder="CLAVE IA" className="w-full bg-white border-4 border-black p-4 rounded-2xl text-center font-black" value={unlockKeyInput} onChange={e => setUnlockKeyInput(e.target.value.toUpperCase())} />
                    <button onClick={handleUnlockCourse} className="w-full bg-blue-600 text-white py-6 rounded-3xl font-black text-xl border-b-8 border-black">DESBLOQUEAR PLANIFICADOR</button>
                    </div>
                ) : (
                    <div className="bg-white p-12 rounded-[60px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-12">
                        <div className="flex justify-between items-center">
                        <h3 className="text-4xl font-black uppercase italic tracking-tighter">Planificación IA: {selectedCourse?.name}</h3>
                        <button onClick={() => setIsUnlocked(false)} className="text-xs font-black uppercase text-slate-400">Cerrar sesión de clase</button>
                        </div>
                        
                        <div className="grid md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Tema Central</label>
                            <input type="text" className="w-full border-4 border-black p-4 rounded-2xl font-bold" value={input.topic} onChange={e => setInput({...input, topic: e.target.value})} />
                        </div>
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Plazo de entrega</label>
                            <div className="flex gap-2">
                            <input type="date" className="flex-1 border-4 border-black p-4 rounded-2xl font-bold" value={input.dueDate} onChange={e => setInput({...input, dueDate: e.target.value})} />
                            <input type="time" className="flex-1 border-4 border-black p-4 rounded-2xl font-bold" value={input.dueTime} onChange={e => setInput({...input, dueTime: e.target.value})} />
                            </div>
                        </div>
                        </div>
                        
                        <div className="space-y-4">
                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Objetivo General</label>
                        <textarea className="w-full border-4 border-black p-6 rounded-[30px] font-bold h-32" value={input.generalObjective} onChange={e => setInput({...input, generalObjective: e.target.value})} />
                        </div>

                        <div className="bg-slate-50 p-8 rounded-[40px] border-4 border-black space-y-4">
                        <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Plazo de Perfiles (SAMR Scale Prep)</p>
                        <div className="flex flex-wrap gap-4 items-center">
                            <input type="date" className="border-2 border-black p-3 rounded-xl font-bold" value={selectedCourse?.profileDeadlineDate || ""} onChange={e => handleUpdateProfileDeadline('date', e.target.value)} />
                            <input type="time" className="border-2 border-black p-3 rounded-xl font-bold" value={selectedCourse?.profileDeadlineTime || ""} onChange={e => handleUpdateProfileDeadline('time', e.target.value)} />
                            <div className={`px-4 py-2 rounded-full border-2 border-black font-black text-[10px] uppercase ${isProfileDeadlinePassed ? 'bg-emerald-500 text-white' : 'bg-yellow-400 text-black animate-pulse'}`}>
                                {isProfileDeadlinePassed ? "PERFILES CERRADOS" : "PERFILES EN CURSO"}
                            </div>
                        </div>
                        </div>

                        <button 
                        disabled={isGenerating} 
                        onClick={handleGenerate}
                        className="w-full bg-blue-600 text-white py-10 rounded-[45px] font-black text-3xl uppercase border-b-[16px] border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] active:translate-y-4 active:border-b-0 transition-all disabled:grayscale"
                        >
                        {isGenerating ? "DISEÑANDO MISIONES PERSONALIZADAS..." : "DISEÑAR CON IA ✨"}
                        </button>

                        {tempActivities.length > 0 && (
                        <div className="pt-12 border-t-8 border-black space-y-8 animate-slide-up">
                            <h4 className="text-3xl font-black uppercase italic tracking-tighter">Propuestas de Misiones ({tempActivities.length})</h4>
                            <div className="grid gap-6">
                            {tempActivities.map(act => {
                                const content = JSON.parse(act.content);
                                return (
                                <div key={act.id} className="bg-white border-4 border-black p-6 rounded-[35px] shadow-[8px_8px_0px_rgba(0,0,0,1)]">
                                    <div className="flex justify-between items-center mb-4">
                                    <span className="bg-yellow-400 text-[10px] font-black uppercase px-3 py-1 rounded-full border-2 border-black">{act.studentCode}</span>
                                    <span className="text-[10px] font-black uppercase text-slate-400">{content.format}</span>
                                    </div>
                                    <p className="font-black uppercase text-xl leading-none mb-2">{content.title}</p>
                                    <p className="text-xs font-bold text-slate-500 line-clamp-2">{content.description}</p>
                                </div>
                                );
                            })}
                            </div>
                            <button onClick={approveAll} className="w-full bg-emerald-500 text-white py-6 rounded-3xl font-black text-xl uppercase border-4 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)]">PUBLICAR TODAS LAS MISIONES</button>
                        </div>
                        )}
                    </div>
                )}
                </div>
            )}
        </>
      )}
    </div>
  );
};

export default TeacherDashboard;
