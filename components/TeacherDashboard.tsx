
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
                  <div className