
import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Course,
  TeacherInput,
  Activity,
  ActivityFormat,
  ActivityStatus,
  StudentProfile,
  StudentMapping,
  SystemConfig
} from '../types';
import { geminiService } from './services/geminiService';
import VoiceAssistant from './VoiceAssistant';
import { LIKERT_ITEMS } from '../constants';

interface TeacherDashboardProps {
  courses: Course[];
  onActivitiesGenerated: (activities: Activity[]) => void;
  allStudentProfiles: StudentProfile[];
  onUpdateCourse: (course: Course) => void;
  teacherId: string;
  onLogout: () => void;
  onConfigUpdate?: (newConfig: SystemConfig) => void;
  onSave?: () => Promise<boolean>;
}

const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  courses,
  onActivitiesGenerated,
  allStudentProfiles,
  onUpdateCourse,
  teacherId,
  onLogout,
  onConfigUpdate,
  onSave
}) => {
  // AHORA: 4 Vistas posibles (Menu + 3 opciones)
  const [view, setView] = useState<'MENU' | 'ROSTER' | 'CLASSES' | 'INTERVIEWS'>('MENU');
  
  // Sub-estado para la sección de Entrevistas (Antes vs Despues)
  const [interviewStage, setInterviewStage] = useState<'PRE' | 'POST' | null>(null);
  
  // NUEVO: Sub-estado para el tipo de instrumento (Cuestionario vs Formulario)
  const [instrumentType, setInstrumentType] = useState<'QUESTIONNAIRE' | 'FORM' | null>(null);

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

  // Asistente / Master
  const [showVoice, setShowVoice] = useState(false);
  const [voiceInitMode, setVoiceInitMode] = useState<'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED'>('STANDARD');

  const [showMasterSelection, setShowMasterSelection] = useState(false);
  const [showWrittenAuth, setShowWrittenAuth] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [showPasswordChars, setShowPasswordChars] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Estado para notificaciones Toast
  const [notification, setNotification] = useState<{ message: string; show: boolean; type: 'SUCCESS' | 'ERROR' }>({ message: "", show: false, type: 'SUCCESS' });

  useEffect(() => {
    if (showWrittenAuth && passwordInputRef.current) {
      setTimeout(() => passwordInputRef.current?.focus(), 100);
    }
  }, [showWrittenAuth]);

  const showNotification = (msg: string, type: 'SUCCESS' | 'ERROR' = 'SUCCESS') => {
    setNotification({ message: msg, show: true, type });
    setTimeout(() => setNotification(prev => ({ ...prev, show: false })), 4000);
  };

  const isProfileDeadlinePassed = useMemo(() => {
    if (!selectedCourse?.profileDeadlineDate || !selectedCourse?.profileDeadlineTime) return false;
    const deadline = new Date(`${selectedCourse.profileDeadlineDate}T${selectedCourse.profileDeadlineTime}`);
    return new Date() > deadline;
  }, [selectedCourse]);

  const currentSystemInstruction = useMemo(() => {
    const baseInstruction =
      geminiService.getDynamicKnowledgeBase() +
      `
ROL: Eres el Asistente Pedagógico Experto del modelo TAEGEN para DOCENTES.
TU MISIÓN: Ayudar al docente a transitar de un modelo tradicional a uno mediado por IA, reduciendo su incertidumbre y carga operativa.
`;

    if (view === 'MENU') {
      return `${baseInstruction}
CONTEXTO ACTUAL: Menú Principal.
ACCIÓN: Explica brevemente las tres áreas:
1. CUESTIONARIOS Y ENTREVISTAS: Donde conoces a tus alumnos (Diagnóstico).
2. COMISIONES: Gestión administrativa.
3. CLASES: Diseño de experiencias personalizadas.
`;
    }

    if (view === 'INTERVIEWS') {
       return `${baseInstruction}
CONTEXTO ACTUAL: Visualización de Cuestionarios y Entrevistas (Perfiles).
ACCIÓN: Ayuda al docente a interpretar los gráficos. 
- Si ve muchos alumnos "Visuales", sugiérele usar videos.
- Si ve intereses comunes (ej. Fútbol), sugiérele usar eso como analogía en su materia.
`;
    }

    if (view === 'ROSTER') {
      return `${baseInstruction}
CONTEXTO ACTUAL: Gestión de Comisiones (Roster).
ACCIÓN: Asiste en la carga de alumnos.
RECORDATORIO IMPORTANTE: Explica que el "Código TAE" anonimizado es crucial para la ética del modelo.
`;
    }

    if (view === 'CLASSES') {
      return `${baseInstruction}
CONTEXTO ACTUAL: Planificador de Clases (TPACK en acción).
ACCIÓN: Guía al docente para definir objetivos claros.
EXPLICA EL PROCESO: "Profe, primero definí el QUÉ (objetivo). Luego, la IA se encarga del CÓMO (personalización) usando los perfiles."
`;
    }

    return baseInstruction;
  }, [view]);

  const handleManualSave = async () => {
    if (onSave) {
        setIsSaving(true);
        try {
            const success = await onSave();
            if (success) {
                showNotification("✅ COMISIÓN GUARDADA Y SINCRONIZADA CON LA NUBE", 'SUCCESS');
            } else {
                showNotification("⚠️ GUARDADO LOCAL (ERROR EN SINCRONIZACIÓN NUBE)", 'ERROR');
            }
        } catch (e) {
            showNotification("❌ ERROR AL GUARDAR", 'ERROR');
        } finally {
            setIsSaving(false);
        }
    }
  };

  const handleGoBackToMenu = () => {
    setView('MENU');
    setInterviewStage(null);
    setInstrumentType(null);
    setSelectedCourse(null);
    setIsUnlocked(false);
    setUnlockKeyInput('');
    setTempActivities([]);
  };

  // Manejo inteligente del botón "Volver" dentro de Entrevistas
  const handleBackInInterviews = () => {
    if (selectedCourse) {
      setSelectedCourse(null);
      return;
    }
    if (instrumentType) {
      setInstrumentType(null);
      return;
    }
    if (interviewStage) {
      setInterviewStage(null);
      return;
    }
    setView('MENU');
  };

  const handleCopy = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showNotification("¡Copiado al portapapeles!", 'SUCCESS');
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
          showNotification("¡Copiado al portapapeles!", 'SUCCESS');
        } else {
          throw new Error('Fallback copy failed');
        }
      }
    } catch (err) {
      console.error('Error al copiar:', err);
      alert('Error al copiar. Selecciona el texto manualmente.');
      throw err;
    }
  };

  const generateStudentCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = 'TAE-';
    for (let i = 4; i > 0; i--) result += chars.charAt(Math.floor(Math.random() * chars.length));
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
      showNotification(`Comisión creada. Clave IA: ${generatedKey}`, 'SUCCESS');
      setNewCourseData({ year: '', division: '', shift: '' });
      if (onSave) onSave();
    } catch (e) {
      console.error(e);
      showNotification("Error al generar la clave con IA. Reintente.", 'ERROR');
    } finally {
      setIsCreatingCourse(false);
    }
  };

  const handleAddStudent = () => {
    if (!selectedCourse || !studentNameInput.trim()) return;
    const name = studentNameInput.trim();
    if (selectedCourse.studentMappings?.some(m => m.name.toLowerCase() === name.toLowerCase())) {
      alert("Ya existe.");
      return;
    }
    const newMapping: StudentMapping = { name, code: generateStudentCode() };
    const updated: Course = {
      ...selectedCourse,
      studentMappings: [...(selectedCourse.studentMappings || []), newMapping],
      studentCodes: [...selectedCourse.studentCodes, newMapping.code]
    };
    onUpdateCourse(updated);
    setSelectedCourse(updated);
    setStudentNameInput('');
  };

  const removeStudent = (code: string) => {
    if (!selectedCourse || !window.confirm("¿Eliminar?")) return;
    const updated: Course = {
      ...selectedCourse,
      studentMappings: selectedCourse.studentMappings?.filter(m => m.code !== code),
      studentCodes: selectedCourse.studentCodes.filter(c => c !== code)
    };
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
    const updatedCourse: Course = {
      ...selectedCourse,
      [field === 'date' ? 'profileDeadlineDate' : 'profileDeadlineTime']: value
    };
    onUpdateCourse(updatedCourse);
    setSelectedCourse(updatedCourse);
  };

  const handleGenerate = async () => {
    if (!selectedCourse || selectedCourse.studentCodes.length === 0) {
      alert("Seleccione comisión con alumnos.");
      return;
    }
    if (!input.topic || !input.dueDate || !input.dueTime) {
      alert("Faltan datos de la clase.");
      return;
    }
    if (!isProfileDeadlinePassed) {
      alert("Aún no ha expirado el tiempo límite para los perfiles estudiantiles. La personalización requiere los datos de intereses.");
      return;
    }

    setIsGenerating(true);
    const newActivities: Activity[] = [];

    for (const code of selectedCourse.studentCodes) {
      const profile =
        allStudentProfiles.find(p => p.anonymousCode === code) || {
          studentId: `std-${code}`,
          anonymousCode: code,
          interviewResponses: [],
          likertScores: {},
          interests: [],
          motivators: [],
          isProfileComplete: false
        };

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
      } catch (e) {
        console.error(e);
      }
    }

    setTempActivities(newActivities);
    setIsGenerating(false);
  };

  const approveAll = async () => {
    onActivitiesGenerated(tempActivities.map(a => ({ ...a, status: ActivityStatus.APPROVED })));
    setTempActivities([]);
    setInput({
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
    setSelectedCourse(null);
    setIsUnlocked(false);
    
    // Guardado automático al publicar
    if (onSave) {
        await onSave();
        showNotification("Actividades publicadas y sincronizadas", 'SUCCESS');
    } else {
        showNotification("Actividades publicadas localmente", 'SUCCESS');
    }
    
    setView('MENU');
  };

  const handleVerifyWrittenPassword = () => {
    const validCodes = ['TDBDZ26', 'ETPF26'];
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
    setVoiceInitMode('AUTH_REQUIRED');
    setShowVoice(true);
  };

  // Helper para obtener texto de Likert
  const getLikertLabel = (itemId: string) => {
      return LIKERT_ITEMS.find(i => i.id === itemId)?.text || itemId;
  };

  // Helper reusable para el botón de volver
  const BackButton = ({ onClick }: { onClick: () => void }) => (
    <button 
      onClick={onClick} 
      className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[4px] hover:translate-y-[4px] transition-all"
    >
      <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
         <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
      </div>
      <span className="font-black text-xs uppercase tracking-widest text-black">Volver atras</span>
    </button>
  );

  return (
    <div className="space-y-6 animate-fade-in bg-white max-w-7xl mx-auto pb-20 px-4 min-h-screen relative">

      {/* NOTIFICACIÓN FLOTANTE (TOAST) */}
      {notification.show && (
        <div className="fixed top-24 right-4 z-[300] animate-slide-up">
          <div className={`bg-black text-white border-4 ${notification.type === 'SUCCESS' ? 'border-emerald-400' : 'border-red-500'} p-4 rounded-2xl shadow-[8px_8px_0px_rgba(0,0,0,1)] flex items-center gap-3 max-w-xs md:max-w-sm`}>
            <span className="text-xl">{notification.type === 'SUCCESS' ? '💾' : '⚠️'}</span>
            <p className="text-[10px] md:text-xs font-black uppercase tracking-widest">{notification.message}</p>
          </div>
        </div>
      )}

      {/* Botón Standard IA */}
      <div className="fixed bottom-1 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-1">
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

      {/* Botón Dorado Master */}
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

      {/* Modales de Autenticación */}
      {showMasterSelection && (
         <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-md w-full text-center space-y-6">
            <h3 className="text-3xl font-black uppercase italic tracking-tighter">ASISTENTE TAEGEN</h3>
            <div className="grid grid-cols-2 gap-4">
              <button onClick={() => { setShowMasterSelection(false); setShowWrittenAuth(true); }} className="bg-slate-100 border-4 border-black p-6 rounded-3xl font-black uppercase text-xs">📝 ESCRITA</button>
              <button onClick={handleSelectOralAuth} className="bg-yellow-100 border-4 border-black p-6 rounded-3xl font-black uppercase text-xs">🎙️ ORAL</button>
            </div>
            <button onClick={() => setShowMasterSelection(false)} className="text-xs font-black uppercase underline text-slate-400">Cancelar</button>
          </div>
        </div>
      )}
      {showWrittenAuth && (
         <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-yellow-400 p-8 rounded-[30px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] max-w-sm w-full space-y-6">
             <input ref={passwordInputRef} type={showPasswordChars ? "text" : "password"} placeholder="CLAVE MASTER" className="w-full bg-white border-4 border-black p-4 rounded-2xl text-center font-black uppercase text-xl" value={masterPassword} onChange={e => setMasterPassword(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && handleVerifyWrittenPassword()} />
             <div className="flex gap-2"><button onClick={() => setShowWrittenAuth(false)} className="flex-1 bg-white border-4 border-black py-3 rounded-xl font-black text-xs">Cancelar</button><button onClick={handleVerifyWrittenPassword} className="flex-1 bg-black text-white border-4 border-black py-3 rounded-xl font-black text-xs">ENTRAR</button></div>
          </div>
        </div>
      )}

      {showVoice && (
        <VoiceAssistant
          onClose={() => setShowVoice(false)}
          systemInstruction={currentSystemInstruction}
          initialMode={voiceInitMode}
          onConfigUpdate={onConfigUpdate}
        />
      )}

      {/* --- VISTAS DEL DASHBOARD --- */}
      
      {/* MENÚ PRINCIPAL (3 VENTANAS) */}
      {view === 'MENU' && (
        <div className="max-w-6xl mx-auto space-y-10 animate-fade-in py-10">
          <div className="flex justify-start">
            <button
              onClick={onLogout}
              className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
            >
              <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
                 <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
              </div>
              <span className="font-black text-xs uppercase tracking-widest text-black">Volver atras</span>
            </button>
          </div>

          <div className="text-center space-y-4">
            <h2 className="text-5xl font-black text-black uppercase tracking-tighter leading-none italic">
              PANEL <span className="text-blue-600">DOCENTE</span>
            </h2>
            <p className="text-slate-500 font-bold uppercase text-xs tracking-widest">Gestión Integral de la Triada Educativa</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* VENTANA 1: CUESTIONARIOS Y ENTREVISTAS */}
            <button
              onClick={() => setView('INTERVIEWS')}
              className="bg-emerald-100 border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] hover:bg-emerald-200 transition-all group active:translate-y-1 active:shadow-none"
            >
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform origin-left">🗣️</div>
              <h3 className="text-xl font-black uppercase mb-2 leading-tight">Cuestionarios y Entrevistas</h3>
              <p className="text-slate-600 text-xs font-bold">Ver resultados de perfiles, intereses y estilos de aprendizaje.</p>
            </button>

            {/* VENTANA 2: COMISIONES */}
            <button
              onClick={() => setView('ROSTER')}
              className="bg-white border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] hover:bg-yellow-50 transition-all group active:translate-y-1 active:shadow-none"
            >
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform origin-left">📋</div>
              <h3 className="text-xl font-black uppercase mb-2">Comisiones</h3>
              <p className="text-slate-600 text-xs font-bold">Alta de cursos, gestión de alumnos y claves.</p>
            </button>

            {/* VENTANA 3: CLASES */}
            <button
              onClick={() => setView('CLASSES')}
              className="bg-white border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] hover:bg-blue-50 transition-all group active:translate-y-1 active:shadow-none"
            >
              <div className="text-4xl mb-4 group-hover:scale-110 transition-transform origin-left">🏫</div>
              <h3 className="text-xl font-black uppercase mb-2">Clases</h3>
              <p className="text-slate-600 text-xs font-bold">Planificación de temas y generación de misiones con IA.</p>
            </button>
          </div>
        </div>
      )}

      {/* VISTAS INTERNAS (HEADER COMÚN) */}
      {view !== 'MENU' && (
        <>
          <div className="flex items-center gap-4 mb-8 sticky top-[72px] bg-white/90 backdrop-blur-md py-4 z-40 border-b-4 border-slate-900">
            <BackButton onClick={handleGoBackToMenu} />

            <div className="flex-1 text-center">
              <h2 className="font-black uppercase text-xl tracking-tighter">
                {view === 'INTERVIEWS' ? 'Cuestionarios y Entrevistas' : view === 'ROSTER' ? 'Gestión de Comisiones' : 'Planificación de Clases'}
              </h2>
            </div>
          </div>

          {/* VISTA 1: INTERVIEWS (PERFILES DE DOCENTES) */}
          {view === 'INTERVIEWS' && (
             <div className="space-y-8 animate-fade-in">
                
                {/* ETAPA 1: SELECCIÓN DE TIEMPO (PRE/POST) */}
                {!interviewStage && (
                  <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8">
                     <button 
                       onClick={() => setInterviewStage('PRE')}
                       className="bg-yellow-400 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 hover:translate-y-2 hover:shadow-none transition-all group flex flex-col items-center justify-center gap-6"
                     >
                       <span className="text-7xl block group-hover:scale-125 transition-transform">🌱</span>
                       <h3 className="text-4xl font-black uppercase italic leading-none text-center">Antes de la Aplicación</h3>
                     </button>

                     <button 
                       onClick={() => setInterviewStage('POST')}
                       className="bg-emerald-500 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 hover:translate-y-2 hover:shadow-none transition-all group text-white flex flex-col items-center justify-center gap-6"
                     >
                       <span className="text-7xl block group-hover:scale-125 transition-transform">📈</span>
                       <h3 className="text-4xl font-black uppercase italic leading-none text-center">Después de la Aplicación</h3>
                     </button>
                  </div>
                )}

                {/* ETAPA 2: SELECCIÓN DE INSTRUMENTO (CUESTIONARIO/FORMULARIO) - NUEVO */}
                {interviewStage && !instrumentType && (
                   <div className="space-y-6 animate-slide-up">
                      <div className="flex items-center gap-4 max-w-2xl mx-auto">
                        <BackButton onClick={handleBackInInterviews} />
                        <h3 className="text-xl font-black uppercase italic bg-black text-white px-4 py-2 rounded-lg inline-block">
                           {interviewStage === 'PRE' ? 'ETAPA: ANTES DE LA APLICACIÓN' : 'ETAPA: DESPUÉS DE LA APLICACIÓN'}
                        </h3>
                      </div>

                      <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-8">
                         <button 
                           onClick={() => setInstrumentType('QUESTIONNAIRE')}
                           className="bg-blue-100 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 hover:translate-y-2 hover:shadow-none transition-all group flex flex-col items-center justify-center gap-6"
                         >
                           <span className="text-7xl block group-hover:scale-125 transition-transform">📝</span>
                           <h3 className="text-4xl font-black uppercase italic leading-none text-center">CUESTIONARIO</h3>
                         </button>

                         <button 
                           onClick={() => setInstrumentType('FORM')}
                           className="bg-purple-100 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 hover:translate-y-2 hover:shadow-none transition-all group flex flex-col items-center justify-center gap-6"
                         >
                           <span className="text-7xl block group-hover:scale-125 transition-transform">📋</span>
                           <h3 className="text-4xl font-black uppercase italic leading-none text-center">FORMULARIO</h3>
                         </button>
                      </div>
                   </div>
                )}

                {/* ETAPA 3: CONTENIDO ESPECIFICO (DATOS) */}
                {interviewStage && instrumentType && (
                  <div className="animate-slide-up space-y-6">
                      <div className="flex items-center gap-4 max-w-3xl mx-auto flex-wrap">
                        <BackButton onClick={handleBackInInterviews} />
                        <div className="flex gap-2">
                           <span className="text-xs font-black uppercase bg-slate-100 px-3 py-1 rounded border border-black">{interviewStage === 'PRE' ? 'ANTES' : 'DESPUÉS'}</span>
                           <span className="text-xs font-black uppercase bg-slate-100 px-3 py-1 rounded border border-black">{instrumentType === 'QUESTIONNAIRE' ? 'CUESTIONARIO' : 'FORMULARIO'}</span>
                        </div>
                      </div>

                      {/* SELECTOR DE CURSO */}
                      <div className="bg-slate-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] text-center max-w-2xl mx-auto">
                        <select 
                            className="w-full bg-white border-4 border-black p-4 rounded-2xl font-bold text-center text-lg outline-none focus:ring-4 focus:ring-slate-200"
                            onChange={e => setSelectedCourse(courses.find(c => c.id === e.target.value) || null)}
                            value={selectedCourse?.id || ''}
                        >
                            <option value="">-- Selecciona una Comisión --</option>
                            {courses.map(c => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                      </div>

                      {selectedCourse && (
                          <>
                             {/* VISTA PRE (DIAGNÓSTICO - Lógica Original) */}
                             {interviewStage === 'PRE' && (
                                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                                  {selectedCourse.studentCodes.length === 0 ? (
                                      <div className="col-span-full text-center p-12 bg-slate-50 border-4 border-dashed border-slate-300 rounded-3xl">
                                          <p className="font-black text-slate-400 uppercase">No hay alumnos registrados en este curso aún.</p>
                                      </div>
                                  ) : (
                                      selectedCourse.studentCodes.map(code => {
                                          const profile = allStudentProfiles.find(p => p.anonymousCode === code);
                                          const mapping = selectedCourse.studentMappings?.find(m => m.code === code);
                                          
                                          return (
                                              <div key={code} className="bg-white border-4 border-black rounded-[30px] p-6 shadow-[6px_6px_0px_rgba(0,0,0,1)] flex flex-col h-full hover:-translate-y-1 transition-transform">
                                                  <div className="flex justify-between items-start mb-4 border-b-2 border-slate-100 pb-2">
                                                      <div>
                                                          <h4 className="font-black uppercase text-lg leading-none">{mapping?.name || 'Anónimo'}</h4>
                                                          <span className="text-[10px] font-bold bg-yellow-400 px-2 py-0.5 rounded border border-black inline-block mt-1">{code}</span>
                                                      </div>
                                                      <div className={`w-3 h-3 rounded-full border border-black ${profile?.isProfileComplete ? 'bg-emerald-500' : 'bg-red-500 animate-pulse'}`}></div>
                                                  </div>

                                                  {!profile || !profile.isProfileComplete ? (
                                                      <div className="flex-1 flex items-center justify-center text-center p-4 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-300">
                                                          <p className="text-[10px] font-black uppercase text-slate-400">Perfil incompleto</p>
                                                      </div>
                                                  ) : (
                                                      <div className="space-y-4 text-xs">
                                                          {instrumentType === 'FORM' && (
                                                              <div>
                                                                  <p className="font-black uppercase text-blue-600 mb-1">Intereses (Formulario):</p>
                                                                  <ul className="list-disc pl-4 space-y-1 text-slate-600 font-medium">
                                                                      {profile.interviewResponses.slice(0, 3).map((resp, idx) => (
                                                                          <li key={idx} className="line-clamp-2 italic">"{resp.answer}"</li>
                                                                      ))}
                                                                  </ul>
                                                              </div>
                                                          )}
                                                          {instrumentType === 'QUESTIONNAIRE' && (
                                                              <div>
                                                                  <p className="font-black uppercase text-purple-600 mb-1">Estilo (Cuestionario Likert):</p>
                                                                  <div className="flex flex-wrap gap-1">
                                                                      {Object.entries(profile.likertScores)
                                                                          .sort((a, b) => (b[1] as number) - (a[1] as number))
                                                                          .slice(0, 3)
                                                                          .map(([key, score]) => (
                                                                              <span key={key} className="bg-purple-100 border border-purple-200 px-2 py-1 rounded text-[9px] font-bold text-purple-800">
                                                                                  {getLikertLabel(key)} ({score}/5)
                                                                              </span>
                                                                          ))
                                                                      }
                                                                  </div>
                                                              </div>
                                                          )}
                                                          
                                                          {/* Fallback si se eligió un tipo pero queremos mostrar algo por defecto si no hay datos específicos de ese tipo implementados aparte */}
                                                          {instrumentType !== 'FORM' && instrumentType !== 'QUESTIONNAIRE' && (
                                                              <p className="text-center text-slate-400 italic">Selecciona un instrumento válido.</p>
                                                          )}
                                                      </div>
                                                  )}
                                              </div>
                                          );
                                      })
                                  )}
                                </div>
                             )}

                             {/* VISTA POST (IMPACTO - Nueva Lógica Simplificada) */}
                             {interviewStage === 'POST' && (
                                <div className="space-y-6">
                                   <div className="bg-emerald-50 border-4 border-emerald-200 p-6 rounded-3xl text-center">
                                      <p className="text-emerald-800 font-bold text-sm uppercase">Datos del instrumento {instrumentType === 'QUESTIONNAIRE' ? 'CUESTIONARIO' : 'FORMULARIO'} (Post-Intervención).</p>
                                   </div>
                                   
                                   {/* Placeholder funcional usando datos de actividades existentes */}
                                   <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                                      {/* Métricas simples simuladas */}
                                      <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[4px_4px_0px_rgba(0,0,0,1)] text-center">
                                         <h4 className="text-4xl font-black text-blue-600">{selectedCourse.studentCodes.length}</h4>
                                         <p className="text-[10px] font-black uppercase text-slate-400">Total Alumnos</p>
                                      </div>
                                      <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[4px_4px_0px_rgba(0,0,0,1)] text-center">
                                         <h4 className="text-4xl font-black text-purple-600">
                                            {allStudentProfiles.filter(p => selectedCourse.studentCodes.includes(p.anonymousCode) && p.isProfileComplete).length}
                                         </h4>
                                         <p className="text-[10px] font-black uppercase text-slate-400">Perfiles Completados</p>
                                      </div>
                                      <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[4px_4px_0px_rgba(0,0,0,1)] text-center">
                                          <h4 className="text-4xl font-black text-emerald-500">Soon</h4>
                                          <p className="text-[10px] font-black uppercase text-slate-400">Satisfacción</p>
                                      </div>
                                      <div className="bg-white border-4 border-black p-6 rounded-3xl shadow-[4px_4px_0px_rgba(0,0,0,1)] text-center">
                                          <h4 className="text-4xl font-black text-orange-500">Soon</h4>
                                          <p className="text-[10px] font-black uppercase text-slate-400">Rendimiento</p>
                                      </div>
                                   </div>
                                </div>
                             )}
                          </>
                      )}

                      {!selectedCourse && (
                         <div className="text-center mt-12 opacity-50">
                            <p className="font-black uppercase text-slate-400">Selecciona un curso arriba para ver los datos</p>
                         </div>
                      )}
                  </div>
                )}
             </div>
          )}

          {/* VISTA 2: ROSTER (COMISIONES) */}
          {view === 'ROSTER' && (
            <div className="space-y-6 animate-fade-in">
              <div className="bg-yellow-50 p-6 rounded-[32px] border-4 border-slate-900 shadow-[8px_8px_0px_rgba(0,0,0,1)]">
                <h3 className="text-xl font-black text-black uppercase tracking-tighter mb-6">Nueva Comisión</h3>
                <div className="grid md:grid-cols-4 gap-4 items-end">
                  <input
                    type="text"
                    placeholder="Año"
                    className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold"
                    value={newCourseData.year}
                    onChange={e => setNewCourseData({ ...newCourseData, year: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="División"
                    className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold"
                    value={newCourseData.division}
                    onChange={e => setNewCourseData({ ...newCourseData, division: e.target.value })}
                  />
                  <select
                    className="w-full bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold"
                    value={newCourseData.shift}
                    onChange={e => setNewCourseData({ ...newCourseData, shift: e.target.value })}
                  >
                    <option value="">Turno...</option>
                    <option value="Mañana">Mañana</option>
                    <option value="Tarde">Tarde</option>
                    <option value="Noche">Noche</option>
                  </select>
                  <button
                    disabled={isCreatingCourse}
                    onClick={handleCreateCourse}
                    className="bg-blue-900 text-white font-black py-3 rounded-xl border-b-4 border-black uppercase text-xs disabled:opacity-50"
                  >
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
                    {courses.length === 0 ? (
                      <p className="text-xs font-bold text-slate-400 italic">No hay comisiones creadas.</p>
                    ) : (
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
                    )}
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white p-6 rounded-[32px] border-4 border-slate-900 shadow-[8px_8px_0px_rgba(0,0,0,1)] min-h-[500px]">
                  {selectedCourse ? (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <h4 className="font-black uppercase text-xl">{selectedCourse.name}</h4>
                        <div className="flex gap-2">
                           {onSave && (
                               <button 
                                 onClick={handleManualSave} 
                                 className="bg-black text-white px-4 py-2 rounded-xl font-black text-[10px] uppercase border-2 border-slate-900 hover:bg-emerald-500 shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none"
                               >
                                 {isSaving ? "GUARDANDO..." : "GUARDAR COMISIÓN"}
                               </button>
                           )}
                           <button
                             onClick={() => handleCopy(selectedCourse.accessKey)}
                             className="group flex items-center gap-2 bg-yellow-400 hover:bg-yellow-500 border-2 border-slate-900 px-3 py-1 rounded-xl shadow-[2px_2px_0px_rgba(0,0,0,1)] transition-all cursor-pointer active:scale-95"
                           >
                             <span className="text-[10px] font-mono font-black italic select-all">CLAVE IA: {selectedCourse.accessKey}</span>
                             <span className="text-[10px]">📋</span>
                           </button>
                        </div>
                      </div>

                      <div className="flex gap-2 mb-6">
                        <input
                          type="text"
                          placeholder="Nombre y apellido del alumno..."
                          className="flex-1 bg-yellow-50 text-black border-2 border-slate-900 rounded-xl px-4 py-3 font-bold placeholder:text-slate-400"
                          value={studentNameInput}
                          onChange={e => setStudentNameInput(e.target.value)}
                        />
                        <button onClick={handleAddStudent} className="bg-emerald-500 font-black px-6 py-3 rounded-xl border-b-4 border-black uppercase text-xs">
                          Agregar
                        </button>
                      </div>

                      <div className="overflow-y-auto max-h-[400px] border-2 border-slate-100 rounded-2xl no-scrollbar">
                        <table className="w-full text-left">
                          <thead className="bg-slate-900 text-white sticky top-0">
                            <tr>
                              <th className="p-4 text-[9px] uppercase">Estudiante</th>
                              <th className="p-4 text-[9px] uppercase">Código TAEGEN</th>
                              <th className="p-4"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y-2">
                            {selectedCourse.studentMappings?.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="p-8 text-center text-xs font-bold text-slate-400">
                                  Sin alumnos cargados.
                                </td>
                              </tr>
                            ) : (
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
                                  <td className="p-4 text-right">
                                    <button onClick={() => removeStudent(m.code)} className="text-red-500 hover:scale-110 transition-transform">
                                      🗑️
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 space-y-4">
                        <span className="text-6xl">👈</span>
                        <p className="font-black uppercase text-sm">Selecciona una comisión para gestionar</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VISTA 3: CLASSES (PLANIFICACIÓN) */}
          {view === 'CLASSES' && (
            <div className="space-y-6 animate-fade-in">
              {!selectedCourse ? (
                <div className="bg-blue-50 p-12 rounded-[40px] border-4 border-slate-900 text-center space-y-6 shadow-[8px_8px_0px_rgba(0,0,0,1)]">
                   <h3 className="text-2xl font-black uppercase">Selecciona una Comisión para Planificar</h3>
                   <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                      {courses.map(c => (
                         <button key={c.id} onClick={() => setSelectedCourse(c)} className="bg-white border-4 border-black p-4 rounded-2xl font-black uppercase hover:bg-yellow-400 hover:-translate-y-1 transition-all shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                            {c.name}
                         </button>
                      ))}
                   </div>
                </div>
              ) : (
                <div className="space-y-8">
                   <div className="flex items-center justify-between bg-slate-900 text-white p-6 rounded-3xl border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)]">
                      <div>
                         <h3 className="font-black uppercase text-xl">Planificando para: {selectedCourse.name}</h3>
                         <p className="text-[10px] font-mono text-slate-400">{selectedCourse.studentCodes.length} Estudiantes</p>
                      </div>
                      <button onClick={() => setSelectedCourse(null)} className="bg-white text-black px-4 py-2 rounded-xl font-black text-xs border-2 border-black hover:bg-red-400">CAMBIAR</button>
                   </div>

                   {tempActivities.length > 0 ? (
                      <div className="space-y-6 animate-slide-up">
                         <div className="bg-emerald-100 p-6 rounded-3xl border-4 border-emerald-600 text-center">
                            <span className="text-4xl">✨</span>
                            <h3 className="text-xl font-black uppercase text-emerald-800 mt-2">¡Misiones Generadas!</h3>
                            <p className="text-xs font-bold text-emerald-700">La IA ha creado {tempActivities.length} actividades personalizadas basadas en los intereses de tus alumnos.</p>
                         </div>
                         
                         <div className="grid md:grid-cols-2 gap-4">
                            {tempActivities.map((act, idx) => {
                               const content = JSON.parse(act.content);
                               return (
                                 <div key={idx} className="bg-white p-6 rounded-3xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                                    <div className="mb-2">
                                       <span className="bg-yellow-400 text-[10px] font-black uppercase px-2 py-1 rounded border border-black">Para: {courses.find(c => c.id === act.courseId)?.studentMappings?.find(m => m.code === act.studentCode)?.name || act.studentCode}</span>
                                    </div>
                                    <h4 className="font-black uppercase text-lg leading-tight mb-2">{content.title}</h4>
                                    <p className="text-xs text-slate-500 line-clamp-3">{content.description}</p>
                                 </div>
                               );
                            })}
                         </div>

                         <div className="flex gap-4">
                            <button onClick={() => setTempActivities([])} className="flex-1 bg-red-100 text-red-600 py-4 rounded-2xl font-black uppercase border-4 border-red-200 hover:bg-red-200">Descartar</button>
                            <button onClick={approveAll} className="flex-[2] bg-emerald-500 text-white py-4 rounded-2xl font-black uppercase border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all">PUBLICAR MISIONES 🚀</button>
                         </div>
                      </div>
                   ) : (
                      <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-6">
                         <div className="grid md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase ml-2">Tema de la Clase</label>
                               <input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold" placeholder="Ej: Revolución Francesa" value={input.topic} onChange={e => setInput({...input, topic: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase ml-2">Objetivo General</label>
                               <input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold" placeholder="Que el alumno comprenda..." value={input.generalObjective} onChange={e => setInput({...input, generalObjective: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase ml-2">Fecha de Entrega</label>
                               <input type="date" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold" value={input.dueDate} onChange={e => setInput({...input, dueDate: e.target.value})} />
                            </div>
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase ml-2">Hora Límite</label>
                               <input type="time" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold" value={input.dueTime} onChange={e => setInput({...input, dueTime: e.target.value})} />
                            </div>
                         </div>
                         
                         <button 
                            onClick={handleGenerate} 
                            disabled={isGenerating}
                            className="w-full bg-blue-600 text-white py-6 rounded-3xl font-black text-2xl uppercase border-b-8 border-slate-900 active:border-b-0 active:translate-y-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-500"
                         >
                            {isGenerating ? "DISEÑANDO EXPERIENCIAS..." : "GENERAR CON IA 🧠"}
                         </button>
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
