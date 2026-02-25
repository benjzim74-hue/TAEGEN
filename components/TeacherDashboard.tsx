
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Course,
  TeacherInput,
  Activity,
  ActivityFormat,
  ActivityStatus,
  StudentProfile,
  StudentMapping,
  SystemConfig,
  User
} from '../types';
import { geminiService } from './services/geminiService';
import VoiceAssistant from './VoiceAssistant';
import { LIKERT_ITEMS } from '../constants';

const BackButton = React.memo(({ onClick }: { onClick: () => void }) => (
  <button onClick={onClick} className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:translate-x-[4px] hover:translate-y-[4px] transition-all">
    <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
       <span className="text-white text-lg font-black pb-1 group-hover:text-black">←</span>
    </div>
    <span className="font-black text-xs uppercase text-black">Volver atras</span>
  </button>
));

const RadioGroup = React.memo(({ label, options, current, onChange }: { label: string, options: string[], current: string, onChange: (val: string) => void }) => (
   <div className="mb-4">
      <p className="font-bold text-xs uppercase mb-2">{label}</p>
      <div className="flex gap-2 flex-wrap">
          {options.map(opt => (
              <button key={opt} onClick={() => onChange(opt)} className={`flex-1 min-w-[100px] py-2 px-3 rounded-lg border-2 border-black font-black text-[10px] uppercase transition-all ${current === opt ? 'bg-black text-white' : 'bg-white hover:bg-slate-100'}`}>{opt}</button>
          ))}
      </div>
   </div>
));

const CheckboxGroup = React.memo(({ label, options, current, onToggle }: { label: string, options: string[], current: string[], onToggle: (val: string) => void }) => (
  <div className="mb-4">
     <p className="font-bold text-xs uppercase mb-2">{label}</p>
     <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
         {options.map(opt => (
             <button key={opt} onClick={() => onToggle(opt)} className={`py-2 px-3 text-left rounded-lg border-2 border-black font-bold text-[10px] uppercase transition-all flex items-start gap-2 ${current.includes(opt) ? 'bg-emerald-100' : 'bg-white hover:bg-slate-50'}`}>
                 <div className={`mt-0.5 w-4 h-4 border-2 border-black rounded-sm flex items-center justify-center shrink-0 ${current.includes(opt) ? 'bg-black' : 'bg-white'}`}>
                     {current.includes(opt) && <span className="text-white text-[10px]">✓</span>}
                 </div>
                 <span>{opt}</span>
             </button>
         ))}
     </div>
  </div>
));

interface TeacherDashboardProps {
  courses: Course[];
  onActivitiesGenerated: (activities: Activity[]) => void;
  allStudentProfiles: StudentProfile[];
  onUpdateCourse: (course: Course) => void;
  teacher: User;
  onLogout: () => void;
  onConfigUpdate?: (newConfig: SystemConfig) => void;
  onSave?: () => Promise<boolean>;
  systemConfig?: SystemConfig;
  onUpdateTeacher?: (teacher: User) => void;
}

const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  courses,
  onActivitiesGenerated,
  allStudentProfiles,
  onUpdateCourse,
  teacher,
  onLogout,
  onConfigUpdate,
  onSave,
  systemConfig,
  onUpdateTeacher
}) => {
  const [view, setView] = useState<'MENU' | 'ROSTER' | 'CLASSES' | 'INTERVIEWS'>('MENU');
  const [interviewStage, setInterviewStage] = useState<'PRE' | 'POST' | null>(null);
  const [instrumentType, setInstrumentType] = useState<'QUESTIONNAIRE' | 'FORM' | null>(null);
  
  const [formSubView, setFormSubView] = useState<'DATA' | 'STUDENTS'>('DATA');

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [newCourseData, setNewCourseData] = useState({ year: '', division: '', shift: '' });
  const [isCreatingCourse, setIsCreatingCourse] = useState(false);
  const [studentNameInput, setStudentNameInput] = useState('');
  const [createdCourseInfo, setCreatedCourseInfo] = useState<{ name: string; key: string } | null>(null);

  // ESTADO INTEGRADO DE LA GUÍA 1 (PDF) - 7 Secciones
  const [teacherForm, setTeacherForm] = useState({
    contexto: { motivacion: '', participacion: '', accesoTech: '', notas: '' },
    aprendizaje: { promovia: [] as string[], clave: [] as string[], notas: '' },
    tic: { uso: '', notas: '' },
    iag: { ventajas: [] as string[], riesgos: [] as string[], notas: '' },
    cambios: { aumentaron: [] as string[], caso: '' },
    etica: { pautas: '', accesibilidad: '', notas: '' },
    sostenibilidad: { factores: [] as string[], prioridad: '' },
    // Campos previos
    priorizacion: { sostenibilidad: 0, etica: 0, cambios: 0 },
    observacion: {
      motivacion: { presencia: false, notas: '' },
      participacion: { presencia: false, notas: '' },
      autonomia: { presencia: false, notas: '' },
      competencia: { presencia: false, notas: '' },
      integracion: { presencia: false, notas: '' },
      aprendizaje: { presencia: false, notas: '' },
      clima: { presencia: false, notas: '' }
    },
    cuestionarioLikert: {
      m1: 0, c1: 0, e1: 0, i1: 0, a1: 0
    }
  });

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

  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('');
  const [pointsCount, setPointsCount] = useState<3 | 4 | 5>(3);

  const [isGenerating, setIsGenerating] = useState(false);
  const [tempActivities, setTempActivities] = useState<Activity[]>([]);

  // ESTADO PARA INFORMACIÓN ADICIONAL DEL DOCENTE (MODAL)
  const [showTeacherInfoModal, setShowTeacherInfoModal] = useState(false);
  const [showUploadMenu, setShowUploadMenu] = useState(false);
  const [showCloudInput, setShowCloudInput] = useState(false);
  const [cloudUrl, setCloudUrl] = useState('');
  const [teacherLinks, setTeacherLinks] = useState<string[]>([]);
  const [teacherAdditionalInfo, setTeacherAdditionalInfo] = useState('');
  const [teacherAttachments, setTeacherAttachments] = useState<{ name: string; type: string; data: string }[]>([]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setTeacherAttachments(prev => [...prev, {
            name: file.name,
            type: file.type,
            data: event.target!.result as string
          }]);
        }
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const handleAddCloudLink = useCallback(() => {
    if (cloudUrl.trim()) {
        setTeacherLinks(prev => [...prev, cloudUrl.trim()]);
        setCloudUrl('');
        setShowCloudInput(false);
        setShowUploadMenu(false);
    }
  }, [cloudUrl]);

  const handleRemoveAttachment = useCallback((index: number) => {
    setTeacherAttachments(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleRemoveLink = useCallback((index: number) => {
    setTeacherLinks(prev => prev.filter((_, i) => i !== index));
  }, []);

  const [showVoice, setShowVoice] = useState(false);
  const [voiceInitMode, setVoiceInitMode] = useState<'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED'>('STANDARD');

  const [showMasterSelection, setShowMasterSelection] = useState(false);
  const [showWrittenAuth, setShowWrittenAuth] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const passwordInputRef = useRef<HTMLInputElement>(null);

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

  const currentSystemInstruction = useMemo(() => {
    return geminiService.getDynamicKnowledgeBase() + `\nROL: Eres el Asistente Pedagógico Experto del modelo TAEGEN para DOCENTES.`;
  }, []);

  const handleGoBackToMenu = useCallback(() => {
    setView('MENU');
    setInterviewStage(null);
    setInstrumentType(null);
    setSelectedCourse(null);
    setTempActivities([]);
  }, []);

  const updateFormText = useCallback((category: string, field: string, value: string) => {
    setTeacherForm(prev => ({ ...prev, [category]: { ...(prev as any)[category], [field]: value } }));
  }, []);

  const toggleArraySelection = useCallback((category: string, field: string, value: string) => {
    setTeacherForm(prev => {
      const currentArray = (prev as any)[category][field] as string[];
      const newArray = currentArray.includes(value) 
        ? currentArray.filter(i => i !== value) 
        : [...currentArray, value];
      return { ...prev, [category]: { ...(prev as any)[category], [field]: newArray } };
    });
  }, []);

  const handleSaveTeacherForm = useCallback(async () => {
      if (onUpdateTeacher && interviewStage) {
          const mapLevel = (val: string) => val === 'Alta' || val === 'Suficiente' || val === 'Transformador (Modificación o Redefinición)' || val === 'Sí' || val === 'Suficientes' ? 5 : val === 'Media' || val === 'Intermitente' || val === 'Sistemático (Sustitución o Aumento)' || val === 'Parciales' ? 3 : 1;
          
          const scores = {
            motivacion: mapLevel(teacherForm.contexto.motivacion),
            participacion: mapLevel(teacherForm.contexto.participacion),
            autonomia: teacherForm.cambios.aumentaron.includes('Autonomía') ? 5 : 3,
            competencia: teacherForm.cambios.aumentaron.includes('Comprensión de conceptos') ? 5 : 3,
            integracion_tec: mapLevel(teacherForm.tic.uso),
            iag: Math.min(5, (teacherForm.iag.ventajas.length + 1)),
            aprendizaje_sig: Math.min(5, (teacherForm.aprendizaje.clave.length + 1))
          };

          const updatedTeacher = {
              ...teacher,
              [interviewStage === 'PRE' ? 'preSurveyScores' : 'postSurveyScores']: scores
          };
          onUpdateTeacher(updatedTeacher);
      }
      showNotification("Datos guardados correctamente.", 'SUCCESS');
      if (onSave) await onSave();
  }, [onUpdateTeacher, interviewStage, teacherForm, teacher, onSave]);

  const handleCreateCourse = useCallback(async () => {
    if (!newCourseData.year || !newCourseData.division) return;
    setIsCreatingCourse(true);
    try {
      const generatedKey = await geminiService.generateAccessKey();
      const newCourse: Course = {
        id: `course-${Date.now()}`,
        name: `${newCourseData.year}° "${newCourseData.division}"`,
        teacherId: teacher.id,
        studentCodes: [],
        studentMappings: [],
        year: newCourseData.year,
        division: newCourseData.division,
        shift: newCourseData.shift,
        accessKey: generatedKey
      };
      onUpdateCourse(newCourse);
      setCreatedCourseInfo({ name: newCourse.name, key: generatedKey });
      setNewCourseData({ year: '', division: '', shift: '' });
      if (onSave) onSave();
    } finally {
      setIsCreatingCourse(false);
    }
  }, [newCourseData, teacher.id, onUpdateCourse, onSave]);

  const handleAddStudent = useCallback(() => {
    if (!selectedCourse || !studentNameInput.trim()) return;
    const name = studentNameInput.trim();
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let newCode = 'TAE-';
    for (let i = 4; i > 0; i--) newCode += chars.charAt(Math.floor(Math.random() * chars.length));
    
    const newMapping: StudentMapping = { name, code: newCode };
    const updated: Course = {
      ...selectedCourse,
      studentMappings: [...(selectedCourse.studentMappings || []), newMapping],
      studentCodes: [...selectedCourse.studentCodes, newCode]
    };
    onUpdateCourse(updated);
    setSelectedCourse(updated);
    setStudentNameInput('');
  }, [selectedCourse, studentNameInput, onUpdateCourse]);

  const handleGenerate = useCallback(async () => {
    if (!selectedCourse || selectedCourse.studentCodes.length === 0) return;
    setIsGenerating(true);
    const newActivities: Activity[] = [];
    for (const code of selectedCourse.studentCodes) {
      const profile = allStudentProfiles.find(p => p.anonymousCode === code) || {
          studentId: `std-${code}`, anonymousCode: code, interviewResponses: [], likertScores: {}, interests: [], motivators: [], isProfileComplete: false
        };
      try {
        const fullTeacherText = teacherAdditionalInfo + (teacherLinks.length > 0 ? `\n\nRECURSOS EN LA NUBE:\n${teacherLinks.join('\n')}` : '');
        const aiResponse = await geminiService.generatePersonalizedActivity(
            profile, 
            { ...input, grade: selectedCourse.name },
            { 
                text: fullTeacherText, 
                attachments: teacherAttachments.map(att => ({ mimeType: att.type, data: att.data })) 
            },
            pointsCount
        );
        newActivities.push({
          id: `act-${Date.now()}-${code}`, courseId: selectedCourse.id, studentCode: code, topic: input.topic, objectives: [input.generalObjective],
          content: JSON.stringify(aiResponse), format: (aiResponse.format as ActivityFormat) || ActivityFormat.PROJECT,
          status: ActivityStatus.PENDING_REVIEW, teacherId: teacher.id,
          deadline: (deadlineDate && deadlineTime) ? `${deadlineDate}T${deadlineTime}` : undefined,
          initialQuestions: aiResponse.activityPoints || []
        });
      } catch (e) {}
    }
    setTempActivities(newActivities);
    setIsGenerating(false);
  }, [selectedCourse, allStudentProfiles, teacherAdditionalInfo, teacherLinks, input, teacherAttachments, pointsCount, teacher.id, deadlineDate, deadlineTime]);

  const approveAll = useCallback(async () => {
    onActivitiesGenerated(tempActivities.map(a => ({ ...a, status: ActivityStatus.SENT })));
    setTempActivities([]);
    setView('MENU');
    if (onSave) await onSave();
  }, [tempActivities, onActivitiesGenerated, onSave]);

  const handleVerifyWrittenPassword = useCallback(() => {
    if (['TDBDZ26', 'ETPF26'].includes(masterPassword.trim().toUpperCase())) {
      setShowWrittenAuth(false);
      setMasterPassword('');
      setVoiceInitMode('GOLDEN');
      setShowVoice(true);
    } else alert("CLAVE INCORRECTA.");
  }, [masterPassword]);

  return (
    <div className="space-y-6 animate-fade-in bg-white max-w-7xl mx-auto pb-20 px-4 min-h-screen relative">
      {notification.show && (
        <div className="fixed top-24 right-4 z-[300] animate-slide-up">
          <div className={`bg-black text-white border-4 ${notification.type === 'SUCCESS' ? 'border-emerald-400' : 'border-red-500'} p-4 rounded-2xl shadow-[8px_8px_0px_rgba(0,0,0,1)] flex items-center gap-3`}>
            <p className="text-xs font-black uppercase">{notification.message}</p>
          </div>
        </div>
      )}

      <div className="fixed bottom-1 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-1">
        <button onClick={async () => { await geminiService.ensureGoogleKey(); setVoiceInitMode('STANDARD'); setShowVoice(true); }} className="bg-indigo-600 text-white p-5 rounded-full border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:scale-110 active:translate-y-1 transition-all group">
          <span className="text-3xl block group-hover:rotate-12 transition-transform">🤖</span>
        </button>
      </div>

      {showMasterSelection && (
         <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-md w-full text-center space-y-6">
            <h3 className="text-3xl font-black uppercase italic tracking-tighter">ASISTENTE TAEGEN</h3>
            <div className="grid grid-cols-2 gap-4">
              <button onClick={() => { setShowMasterSelection(false); setShowWrittenAuth(true); }} className="bg-slate-100 border-4 border-black p-6 rounded-3xl font-black uppercase text-xs">📝 ESCRITA</button>
              <button onClick={() => { setShowMasterSelection(false); setVoiceInitMode('AUTH_REQUIRED'); setShowVoice(true); }} className="bg-yellow-100 border-4 border-black p-6 rounded-3xl font-black uppercase text-xs">🎙️ ORAL</button>
            </div>
            <button onClick={() => setShowMasterSelection(false)} className="text-xs font-black uppercase underline text-slate-400">Cancelar</button>
          </div>
        </div>
      )}

      {showWrittenAuth && (
        <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-yellow-400 p-8 rounded-[30px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] max-w-sm w-full space-y-6">
             <input ref={passwordInputRef} type="password" placeholder="CLAVE MASTER" className="w-full bg-white border-4 border-black p-4 rounded-2xl text-center font-black uppercase text-xl" value={masterPassword} onChange={e => setMasterPassword(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && handleVerifyWrittenPassword()} />
             <div className="flex gap-2"><button onClick={() => setShowWrittenAuth(false)} className="flex-1 bg-white border-4 border-black py-3 rounded-xl font-black text-xs">Cancelar</button><button onClick={handleVerifyWrittenPassword} className="flex-1 bg-black text-white border-4 border-black py-3 rounded-xl font-black text-xs">ENTRAR</button></div>
          </div>
        </div>
      )}

      {showVoice && (
        <VoiceAssistant onClose={() => setShowVoice(false)} systemInstruction={currentSystemInstruction} initialMode={voiceInitMode} onConfigUpdate={onConfigUpdate} />
      )}

      {view === 'MENU' && (
        <div className="max-w-6xl mx-auto space-y-10 animate-fade-in py-10 px-4 md:px-0">
          <div className="flex justify-start">
            <button onClick={onLogout} className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400">
              <span className="font-black text-xs uppercase text-black">← Volver atras</span>
            </button>
          </div>
          <div className="text-center space-y-4">
            <h2 className="text-3xl md:text-5xl font-black text-black uppercase italic leading-none">PANEL <span className="text-blue-600">DOCENTE</span></h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <button onClick={() => setView('INTERVIEWS')} className="bg-emerald-100 border-4 border-black rounded-[32px] p-6 md:p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">🗣️</div>
              <h3 className="text-lg md:text-xl font-black uppercase mb-2">Cuestionarios y Entrevistas</h3>
              <p className="text-slate-600 text-xs font-bold">Diagnóstico y mediciones de impacto.</p>
            </button>
            <button onClick={() => setView('ROSTER')} className="bg-white border-4 border-black rounded-[32px] p-6 md:p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">📋</div>
              <h3 className="text-lg md:text-xl font-black uppercase mb-2">Comisiones</h3>
              <p className="text-slate-600 text-xs font-bold">Gestión de alumnos y claves.</p>
            </button>
            <button onClick={() => setView('CLASSES')} className="bg-white border-4 border-black rounded-[32px] p-6 md:p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">🏫</div>
              <h3 className="text-lg md:text-xl font-black uppercase mb-2">Clases</h3>
              <p className="text-slate-600 text-xs font-bold">Planificación con IA.</p>
            </button>
          </div>
        </div>
      )}

      {view !== 'MENU' && (
        <>
          <div className="flex items-center gap-4 mb-8 sticky top-[72px] bg-white/90 backdrop-blur-md py-4 z-40 border-b-4 border-slate-900">
            <BackButton onClick={handleGoBackToMenu} />
            <div className="flex-1 text-center">
              <h2 className="font-black uppercase text-xl">{view === 'INTERVIEWS' ? 'Cuestionarios y Entrevistas' : view === 'ROSTER' ? 'Gestión de Comisiones' : 'Clases'}</h2>
            </div>
          </div>

          {view === 'INTERVIEWS' && (
             <div className="space-y-8 animate-fade-in pb-20 px-4 md:px-0">
                {!instrumentType && (
                   <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-8">
                         <button onClick={() => setInstrumentType('QUESTIONNAIRE')} className="bg-blue-100 border-8 border-black p-6 md:p-12 rounded-[40px] md:rounded-[50px] shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 transition-all flex flex-col items-center gap-6">
                           <span className="text-5xl md:text-7xl">📝</span>
                           <h3 className="text-2xl md:text-4xl font-black uppercase italic leading-none">ENCUESTA DOCENTE</h3>
                         </button>
                         <button onClick={() => setInstrumentType('FORM')} className="bg-purple-100 border-8 border-black p-6 md:p-12 rounded-[40px] md:rounded-[50px] shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 transition-all flex flex-col items-center gap-6">
                           <span className="text-5xl md:text-7xl">📋</span>
                           <h3 className="text-2xl md:text-4xl font-black uppercase italic leading-none">FORMULARIO DOCENTE</h3>
                         </button>
                   </div>
                )}

                {instrumentType && !interviewStage && (
                  <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-4 animate-slide-up">
                       <button 
                         onClick={() => {
                             if (systemConfig?.enablePreSurvey) {
                                 setInterviewStage('PRE');
                             } else {
                                 alert("Esta sección requiere autorización del Organizador.");
                             }
                         }}
                         className={`${systemConfig?.enablePreSurvey ? 'bg-yellow-400 hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-200 cursor-not-allowed grayscale'} border-8 border-black p-6 md:p-12 rounded-[40px] md:rounded-[50px] shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] flex flex-col items-center gap-6 relative overflow-hidden`}
                       >
                         {!systemConfig?.enablePreSurvey && (
                             <div className="absolute inset-0 bg-black/10 flex items-center justify-center z-10">
                                 <span className="text-6xl drop-shadow-md">🔒</span>
                             </div>
                         )}
                         <span className="text-5xl md:text-7xl">🌱</span>
                         <h3 className="text-2xl md:text-4xl font-black uppercase italic leading-none">Diagnóstico Inicial</h3>
                         {!systemConfig?.enablePreSurvey && <p className="text-[10px] font-black uppercase text-red-600 bg-white px-2 py-1 rounded border border-red-600">Requiere Autorización</p>}
                       </button>

                       <button 
                         onClick={() => {
                             if (systemConfig?.enablePostSurvey) {
                                 setInterviewStage('POST');
                             } else {
                                 alert("Esta sección requiere autorización del Organizador.");
                             }
                         }}
                         className={`${systemConfig?.enablePostSurvey ? 'bg-emerald-500 hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-200 cursor-not-allowed grayscale'} border-8 border-black p-6 md:p-12 rounded-[40px] md:rounded-[50px] shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] text-white flex flex-col items-center gap-6 relative overflow-hidden`}
                       >
                         {!systemConfig?.enablePostSurvey && (
                             <div className="absolute inset-0 bg-black/10 flex items-center justify-center z-10">
                                 <span className="text-6xl drop-shadow-md">🔒</span>
                             </div>
                         )}
                         <span className="text-5xl md:text-7xl">📈</span>
                         <h3 className="text-2xl md:text-4xl font-black uppercase italic leading-none text-white">Evaluación Final</h3>
                         {!systemConfig?.enablePostSurvey && <p className="text-[10px] font-black uppercase text-red-600 bg-white px-2 py-1 rounded border border-red-600">Requiere Autorización</p>}
                       </button>
                  </div>
                )}
                
                {/* VISTA ENCUESTA DOCENTE ACTUALIZADA (7 SECCIONES DEL PDF) */}
                {instrumentType === 'QUESTIONNAIRE' && interviewStage && (
                   <div className="animate-slide-up space-y-8 max-w-6xl mx-auto pb-20">
                      <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-12">
                         <div className="text-center space-y-2 border-b-4 border-black pb-6">
                            <h3 className="text-4xl font-black uppercase italic">{interviewStage === 'PRE' ? 'Diagnóstico Inicial' : 'Evaluación Final'} - Guía 1</h3>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Recolección de datos y percepciones</p>
                         </div>

                         {/* 1) CONTEXTO DEL GRUPO */}
                         <div className="bg-amber-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-amber-400 px-4 py-2 inline-block rounded-lg transform -rotate-1 border-2 border-black">1) Contexto del grupo</h4>
                            <RadioGroup label="Motivación general del estudiantado:" options={['Alta', 'Media', 'Baja']} current={teacherForm.contexto.motivacion} onChange={v => updateFormText('contexto', 'motivacion', v)} />
                            <RadioGroup label="Nivel de participación observado:" options={['Alta', 'Media', 'Baja']} current={teacherForm.contexto.participacion} onChange={v => updateFormText('contexto', 'participacion', v)} />
                            <RadioGroup label="Acceso a tecnología del grupo:" options={['Suficiente', 'Intermitente', 'Insuficiente']} current={teacherForm.contexto.accesoTech} onChange={v => updateFormText('contexto', 'accesoTech', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Nota breve:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.contexto.notas} onChange={e => updateFormText('contexto', 'notas', e.target.value)} />
                            </div>
                         </div>

                         {/* 2) MOTIVACIÓN Y APRENDIZAJE SIGNIFICATIVO */}
                         <div className="bg-blue-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-blue-400 text-white px-4 py-2 inline-block rounded-lg transform rotate-1 border-2 border-black">2) Motivación y aprendizaje significativo</h4>
                            <CheckboxGroup label="Antes de la intervención usted promovía principalmente:" options={['Proyectos', 'Problemas auténticos', 'Prácticas guiadas', 'Otro']} current={teacherForm.aprendizaje.promovia} onToggle={v => toggleArraySelection('aprendizaje', 'promovia', v)} />
                            <CheckboxGroup label="Considera clave para el aprendizaje significativo:" options={['Conexión con el contexto', 'Transferencia de conocimientos', 'Desarrollo de la metacognición']} current={teacherForm.aprendizaje.clave} onToggle={v => toggleArraySelection('aprendizaje', 'clave', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Nota breve:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.aprendizaje.notas} onChange={e => updateFormText('aprendizaje', 'notas', e.target.value)} />
                            </div>
                         </div>

                         {/* 3) INTEGRACIÓN TECNOLÓGICA PREVIA */}
                         <div className="bg-emerald-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-emerald-400 px-4 py-2 inline-block rounded-lg transform -rotate-1 border-2 border-black">3) Integración tecnológica previa</h4>
                            <RadioGroup label="¿Cómo describiría el uso previo de TIC en su aula?:" options={['Esporádico', 'Sistemático (Sustitución o Aumento)', 'Transformador (Modificación o Redefinición)']} current={teacherForm.tic.uso} onChange={v => updateFormText('tic', 'uso', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Nota breve:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.tic.notas} onChange={e => updateFormText('tic', 'notas', e.target.value)} />
                            </div>
                         </div>

                         {/* 4) USO DE IAG EN LA ENSEÑANZA */}
                         <div className="bg-purple-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-purple-400 text-white px-4 py-2 inline-block rounded-lg transform rotate-1 border-2 border-black">4) Uso de IAG en la enseñanza</h4>
                            <CheckboxGroup label="Ventajas percibidas con la IAG:" options={['Personalización del aprendizaje', 'Retroalimentación inmediata', 'Mayor motivación estudiantil', 'Mejora en la accesibilidad']} current={teacherForm.iag.ventajas} onToggle={v => toggleArraySelection('iag', 'ventajas', v)} />
                            <CheckboxGroup label="Riesgos identificados:" options={['Reproducción de sesgos', 'Dependencia tecnológica', 'Riesgos de privacidad de datos', 'Superficialidad en el aprendizaje']} current={teacherForm.iag.riesgos} onToggle={v => toggleArraySelection('iag', 'riesgos', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Nota breve:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.iag.notas} onChange={e => updateFormText('iag', 'notas', e.target.value)} />
                            </div>
                         </div>

                         {/* 5) CAMBIOS OBSERVADOS (TAEGEN) */}
                         <div className="bg-pink-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-pink-400 text-white px-4 py-2 inline-block rounded-lg transform -rotate-1 border-2 border-black">{interviewStage === 'PRE' ? '5) ANTES DE TAEGEN' : '5) Cambios observados tras aplicar TAEGEN'}</h4>
                            <CheckboxGroup label={interviewStage === 'PRE' ? 'Aspectos observados actualmente:' : '¿Qué aspectos aumentaron notablemente?:'} options={['Motivación', 'Participación', 'Autonomía', 'Comprensión de conceptos', 'Transferencia a otros contextos']} current={teacherForm.cambios.aumentaron} onToggle={v => toggleArraySelection('cambios', 'aumentaron', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Caso concreto observado:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.cambios.caso} onChange={e => updateFormText('cambios', 'caso', e.target.value)} />
                            </div>
                         </div>

                         {/* 6) EQUIDAD Y ÉTICA */}
                         <div className="bg-slate-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-slate-900 text-white px-4 py-2 inline-block rounded-lg transform rotate-1 border-2 border-black">6) Equidad y ética en el uso de IAG</h4>
                            <RadioGroup label="¿Se explicitaron pautas éticas de uso y citación?:" options={['Sí', 'No']} current={teacherForm.etica.pautas} onChange={v => updateFormText('etica', 'pautas', v)} />
                            {/* FIX: Property 'accessibility' does not exist on type '{ pautas: string; accesibilidad: string; notas: string; }'. Changed accessibility to accesibilidad. */}
                            <RadioGroup label="¿La accesibilidad y los apoyos para todos/as fueron?:" options={['Suficientes', 'Parciales', 'Insuficientes']} current={teacherForm.etica.accesibilidad} onChange={v => updateFormText('etica', 'accesibilidad', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Ejemplo / Nota breve:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} value={teacherForm.etica.notas} onChange={e => updateFormText('etica', 'notas', e.target.value)} />
                            </div>
                         </div>

                         {/* 7) SOSTENIBILIDAD */}
                         <div className="bg-orange-50 p-6 rounded-[30px] border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-orange-400 px-4 py-2 inline-block rounded-lg transform -rotate-1 border-2 border-black">7) Sostenibilidad de la propuesta</h4>
                            <CheckboxGroup label="¿Qué factores considera clave para sostener TAEGEN a largo plazo?:" options={['Tiempo para planificar', 'Conectividad estable', 'Formación docente continua', 'Acompañamiento institucional/directivo']} current={teacherForm.sostenibilidad.factores} onToggle={v => toggleArraySelection('sostenibilidad', 'factores', v)} />
                            <div className="space-y-2">
                               <label className="text-xs font-black uppercase">Priorice en orden de 1 a 3 según importancia:</label>
                               <textarea className="w-full bg-white border-2 border-black rounded-xl p-3 font-bold text-xs" rows={2} placeholder="Escriba el orden de prioridad aquí..." value={teacherForm.sostenibilidad.prioridad} onChange={e => updateFormText('sostenibilidad', 'prioridad', e.target.value)} />
                            </div>
                         </div>

                         <div className="pt-10">
                            <button onClick={handleSaveTeacherForm} className="w-full bg-black text-white py-6 rounded-[30px] font-black text-2xl uppercase border-b-8 border-slate-700 shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-emerald-600 transition-all active:translate-y-2">GUARDAR ENCUESTA DOCENTE 💾</button>
                         </div>
                      </div>
                   </div>
                )}

                {/* VISTA FORMULARIO INTEGRADO */}
                {instrumentType === 'FORM' && interviewStage && (
                  <div className="animate-slide-up space-y-8 max-w-6xl mx-auto">
                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                       <button onClick={() => setFormSubView('DATA')} className={`flex-1 max-w-xs py-4 rounded-2xl border-4 border-black font-black uppercase text-sm shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all ${formSubView === 'DATA' ? 'bg-black text-white' : 'bg-white text-black'}`}>Cargar Datos Docente</button>
                       <button onClick={() => setFormSubView('STUDENTS')} className={`flex-1 max-w-xs py-4 rounded-2xl border-4 border-black font-black uppercase text-sm shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all ${formSubView === 'STUDENTS' ? 'bg-black text-white' : 'bg-white text-black'}`}>Ver Perfiles Alumnos</button>
                    </div>

                    {formSubView === 'DATA' ? (
                      <div className="bg-white p-6 md:p-8 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-12">
                         <div className="text-center space-y-2 border-b-4 border-black pb-6">
                            <h3 className="text-4xl font-black uppercase italic">{interviewStage === 'PRE' ? 'Diagnóstico Inicial' : 'Evaluación Final'} - Formulario Docente</h3>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Recolección de datos y percepciones</p>
                         </div>
                         <div className="bg-white p-6 rounded-[30px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] space-y-6">
                            <h4 className="text-xl font-black uppercase bg-black text-white px-4 py-2 inline-block rounded-lg transform -rotate-1">1) Contexto del Grupo</h4>
                            <RadioGroup label="Motivación general:" options={['Alta', 'Media', 'Baja']} current={teacherForm.contexto.motivacion} onChange={(val) => updateFormText('contexto', 'motivacion', val)} />
                            <RadioGroup label="Participación observada:" options={['Alta', 'Media', 'Baja']} current={teacherForm.contexto.participacion} onChange={(val) => updateFormText('contexto', 'participacion', val)} />
                            <RadioGroup label="Acceso a tecnología:" options={['Suficiente', 'Intermitente', 'Insuficiente']} current={teacherForm.contexto.accesoTech} onChange={(val) => updateFormText('contexto', 'accesoTech', val)} />
                         </div>
                         <div className="pt-10">
                            <button onClick={handleSaveTeacherForm} className="w-full bg-black text-white py-6 rounded-[30px] font-black text-2xl uppercase border-b-8 border-slate-700 shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:bg-emerald-600 transition-all active:translate-y-2">GUARDAR FORMULARIO 💾</button>
                         </div>
                      </div>
                    ) : (
                      <div className="animate-slide-up space-y-6">
                        {!selectedCourse ? (
                           <div className="max-w-4xl mx-auto grid md:grid-cols-3 gap-4">
                              {courses.map(c => <button key={c.id} onClick={() => setSelectedCourse(c)} className="bg-white border-4 border-black p-6 rounded-[20px] shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 transition-all font-black uppercase">{c.name}</button>)}
                           </div>
                        ) : (
                           <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                             {selectedCourse.studentCodes.map(code => {
                                 const profile = allStudentProfiles.find(p => p.anonymousCode === code);
                                 const mapping = selectedCourse.studentMappings?.find(m => m.code === code);
                                 return (
                                     <div key={code} className="bg-white border-4 border-black rounded-[30px] p-6 shadow-[6px_6px_0px_rgba(0,0,0,1)]">
                                         <h4 className="font-black uppercase text-lg leading-none">{mapping?.name || 'Anónimo'}</h4>
                                         <span className="text-[10px] font-bold bg-yellow-400 px-2 py-0.5 rounded border border-black mt-1 inline-block">{code}</span>
                                         <div className={`mt-2 w-3 h-3 rounded-full ${profile?.isProfileComplete ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                     </div>
                                 );
                             })}
                           </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
             </div>
          )}

          {view === 'ROSTER' && (
            <div className="space-y-6 animate-fade-in max-w-6xl mx-auto px-4 md:px-0">
              <div className="bg-yellow-50 p-6 md:p-10 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] md:shadow-[12px_12px_0px_rgba(0,0,0,1)]">
                <h3 className="text-2xl md:text-3xl font-black uppercase mb-6">Nueva Comisión</h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                  <div className="space-y-2 w-full">
                    <label className="text-xs font-black uppercase ml-1">AÑO</label>
                    <input type="text" placeholder="Ej: 5to" className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.year} onChange={e => setNewCourseData({ ...newCourseData, year: e.target.value })} />
                  </div>
                  <div className="space-y-2 w-full">
                    <label className="text-xs font-black uppercase ml-1">DIVISIÓN</label>
                    <input type="text" placeholder="Ej: A" className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.division} onChange={e => setNewCourseData({ ...newCourseData, division: e.target.value })} />
                  </div>
                  <div className="space-y-2 w-full">
                    <label className="text-xs font-black uppercase ml-1">TURNO</label>
                    <select className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.shift} onChange={e => setNewCourseData({ ...newCourseData, shift: e.target.value })}>
                      <option value="">Seleccionar...</option><option value="Mañana">Mañana</option><option value="Tarde">Tarde</option><option value="Noche">Noche</option>
                    </select>
                  </div>
                  <button onClick={handleCreateCourse} className="bg-blue-600 text-white font-black py-4 md:py-5 rounded-2xl border-4 border-black uppercase text-sm h-auto md:h-[60px] shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all">Crear</button>
                </div>
              </div>

              {createdCourseInfo && (
                <div className="fixed inset-0 z-[500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-md w-full text-center space-y-6">
                        <div className="text-6xl animate-bounce">🎉</div>
                        <h3 className="text-3xl font-black uppercase italic tracking-tighter">¡COMISIÓN CREADA!</h3>
                        
                        <div className="bg-yellow-100 p-6 rounded-3xl border-4 border-black space-y-2">
                            <p className="text-xs font-bold uppercase text-slate-500">COMISIÓN</p>
                            <p className="text-4xl font-black uppercase">{createdCourseInfo.name}</p>
                        </div>

                        <div className="bg-black p-6 rounded-3xl border-4 border-slate-800 space-y-2 relative overflow-hidden group">
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                            <p className="text-xs font-bold uppercase text-slate-400">CLAVE DE ACCESO (IA)</p>
                            <p className="text-4xl font-mono font-black text-emerald-400 tracking-widest">{createdCourseInfo.key}</p>
                            <p className="text-[10px] text-slate-500 font-bold uppercase mt-2">Comparte esta clave con tus alumnos</p>
                        </div>

                        <button onClick={() => setCreatedCourseInfo(null)} className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black uppercase text-sm border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all hover:bg-blue-500">
                            ENTENDIDO
                        </button>
                    </div>
                </div>
              )}

              <div className="bg-white p-10 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)]">
                 <div className="flex justify-between items-center mb-10">
                    <h3 className="text-3xl font-black uppercase">Mis Comisiones y Alumnos</h3>
                    {selectedCourse && <button onClick={() => setSelectedCourse(null)} className="bg-red-500 text-white px-6 py-3 rounded-xl border-4 border-black font-black uppercase text-xs">Cerrar</button>}
                 </div>
                 {!selectedCourse ? (
                    <div className="grid md:grid-cols-3 gap-6">
                       {courses.map(c => (
                         <button key={c.id} onClick={() => setSelectedCourse(c)} className="bg-blue-600 text-white p-6 rounded-[30px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] text-left hover:translate-y-1 transition-all flex flex-col gap-3 group relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                                <span className="text-6xl">👥</span>
                            </div>
                            <div className="relative z-10 space-y-1">
                                <p className="text-[10px] font-black uppercase opacity-70">COMISIÓN</p>
                                <h4 className="text-4xl font-black uppercase leading-none">{c.year}° "{c.division}"</h4>
                                <div className="inline-block bg-black/20 px-3 py-1 rounded-lg border border-white/20 mt-2">
                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">CLAVE: {c.accessKey}</p>
                                </div>
                            </div>
                            <div className="relative z-10 pt-2 border-t-2 border-white/20">
                                <p className="text-[10px] font-bold uppercase flex justify-between">
                                    <span>TURNO: {c.shift || '-'}</span>
                                    <span>{c.studentCodes.length} ALUMNOS</span>
                                </p>
                            </div>
                         </button>
                       ))}
                    </div>
                 ) : (
                    <div className="space-y-10">
                       <div className="flex gap-4"><input type="text" placeholder="Nombre..." className="flex-1 bg-slate-50 border-4 border-black p-4 rounded-2xl" value={studentNameInput} onChange={e => setStudentNameInput(e.target.value)} /><button onClick={handleAddStudent} className="bg-black text-white px-10 rounded-2xl font-black uppercase">Agregar</button></div>
                       <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{selectedCourse.studentMappings?.map(m => (<div key={m.code} className="p-6 rounded-3xl border-4 border-black bg-slate-50 flex justify-between items-center"><div><p className="font-black uppercase text-lg">{m.name}</p><p className="font-mono text-xs text-blue-600 font-bold">{m.code}</p></div></div>))}</div>
                    </div>
                 )}
              </div>
            </div>
          )}

          {view === 'CLASSES' && (
            <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
               {!selectedCourse ? (
                <div className="bg-blue-50 p-12 rounded-[40px] border-4 border-slate-900 text-center space-y-6"><h3 className="text-2xl font-black uppercase">Selecciona una Comisión para Planificar</h3><div className="grid grid-cols-2 md:grid-cols-3 gap-4">{courses.map(c => <button key={c.id} onClick={() => setSelectedCourse(c)} className="bg-white border-4 border-black p-4 rounded-2xl font-black uppercase hover:bg-yellow-400">{c.name}</button>)}</div></div>
              ) : (
                <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-6">
                   {tempActivities.length > 0 ? (
                      <div className="space-y-6 animate-slide-up">
                        <div className="bg-yellow-100 p-6 rounded-3xl border-4 border-black text-center">
                          <h3 className="text-2xl font-black uppercase italic">Revisión de Misiones</h3>
                          <p className="text-xs font-bold uppercase text-slate-600">La IA ha diseñado estas actividades personalizadas. Revísalas antes de enviar.</p>
                        </div>
                        
                        <div className="grid gap-6 max-h-[60vh] overflow-y-auto pr-2">
                          {tempActivities.map((activity, index) => {
                            const studentName = selectedCourse?.studentMappings?.find(m => m.code === activity.studentCode)?.name || activity.studentCode;
                            let content: any = {};
                            try { content = JSON.parse(activity.content); } catch(e) { content = { title: 'Error', activityPoints: [] }; }
                            
                            return (
                              <div key={activity.id} className="bg-white p-6 rounded-3xl border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] relative group hover:border-blue-600 transition-colors">
                                 <div className="flex justify-between items-start mb-4">
                                    <div>
                                      <span className="bg-black text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">PARA: {studentName}</span>
                                      <h4 className="text-xl font-black uppercase mt-3 leading-tight">{content.title}</h4>
                                    </div>
                                    <button onClick={() => {
                                        setTempActivities(prev => prev.filter((_, i) => i !== index));
                                    }} className="text-red-500 font-bold text-[10px] uppercase hover:bg-red-50 p-2 rounded-lg border-2 border-transparent hover:border-red-100 transition-all">Descartar ✕</button>
                                 </div>
                                 
                                 {content.motivationHook && (
                                    <div className="bg-blue-50 p-3 rounded-xl border-l-4 border-blue-500 mb-4">
                                        <p className="text-xs font-bold text-blue-800 italic">"{content.motivationHook}"</p>
                                    </div>
                                 )}

                                 <div className="bg-slate-50 p-4 rounded-xl border-2 border-slate-200 space-y-2">
                                    <p className="text-[10px] font-black uppercase text-slate-400">Plan de Trabajo:</p>
                                    <ul className="space-y-2">
                                      {content.activityPoints?.map((point: string, i: number) => (
                                        <li key={i} className="text-xs font-bold flex gap-2">
                                            <span className="bg-black text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0">{i + 1}</span>
                                            <span>{point}</span>
                                        </li>
                                      ))}
                                    </ul>
                                 </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex gap-4 pt-4 border-t-4 border-slate-100">
                            <button onClick={() => setTempActivities([])} className="flex-1 bg-white text-red-500 border-4 border-red-100 py-4 rounded-2xl font-black uppercase text-xs hover:bg-red-50 transition-all">
                                CANCELAR TODO
                            </button>
                            <button onClick={approveAll} className="flex-[2] bg-emerald-500 text-white py-4 rounded-2xl font-black uppercase text-sm border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all flex items-center justify-center gap-2">
                                <span>APROBAR Y ENVIAR AHORA</span>
                                <span className="text-xl">🚀</span>
                            </button>
                        </div>
                      </div>
                   ) : (
                      <>
                       <div className="grid md:grid-cols-2 gap-6"><div className="space-y-2"><label className="text-xs font-black uppercase">Tema</label><input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl" placeholder="Ej: Energía" value={input.topic} onChange={e => setInput({...input, topic: e.target.value})} /></div><div className="space-y-2"><label className="text-xs font-black uppercase">Objetivo</label><input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl" value={input.generalObjective} onChange={e => setInput({...input, generalObjective: e.target.value})} /></div></div>
                       
                       <div className="grid md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <label className="text-xs font-black uppercase">Fecha Límite de Entrega</label>
                            <input type="date" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold uppercase" value={deadlineDate} onChange={e => setDeadlineDate(e.target.value)} />
                          </div>
                          <div className="space-y-2">
                            <label className="text-xs font-black uppercase">Hora Límite</label>
                            <input type="time" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold uppercase" value={deadlineTime} onChange={e => setDeadlineTime(e.target.value)} />
                          </div>
                       </div>
    
                       <div className="space-y-2">
                          <label className="text-xs font-black uppercase">Cantidad de Puntos/Consignas</label>
                          <div className="flex gap-4">
                              {[3, 4, 5].map(num => (
                                  <button 
                                    key={num} 
                                    onClick={() => setPointsCount(num as 3 | 4 | 5)}
                                    className={`flex-1 py-4 rounded-2xl border-4 border-black font-black text-xl transition-all ${pointsCount === num ? 'bg-black text-white' : 'bg-white hover:bg-slate-100'}`}
                                  >
                                      {num} PUNTOS
                                  </button>
                              ))}
                          </div>
                       </div>
    
                       <button onClick={() => setShowTeacherInfoModal(true)} className="w-full bg-purple-100 text-purple-900 py-4 rounded-2xl font-black uppercase border-4 border-purple-900 hover:bg-purple-200 transition-all flex items-center justify-center gap-2">
                           <span>AGREGAR INFORMACION DOCENTE</span>
                           <span className="text-2xl">+</span>
                           {teacherAdditionalInfo && <span className="ml-2 text-[10px] bg-purple-900 text-white px-2 py-0.5 rounded-full">INFO AGREGADA</span>}
                           {teacherAttachments.length > 0 && <span className="ml-1 text-[10px] bg-purple-900 text-white px-2 py-0.5 rounded-full">{teacherAttachments.length} ADJUNTOS</span>}
                       </button>
                       
                       <button onClick={handleGenerate} disabled={isGenerating} className="w-full bg-blue-600 text-white py-6 rounded-3xl font-black text-2xl uppercase border-b-8 border-slate-900 hover:bg-blue-500 active:translate-y-1 active:border-b-4 transition-all">
                           {isGenerating ? "DISEÑANDO..." : "GENERAR CON IA 🧠"}
                       </button>
                      </>
                   )}
                </div>
              )}
            </div>
          )}
       </>
      )}

      {/* MODAL DE INFORMACIÓN ADICIONAL DOCENTE */}
      {showTeacherInfoModal && (
        <div className="fixed inset-0 z-[500] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-white p-8 rounded-[40px] border-8 border-purple-900 shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-2xl w-full space-y-6 animate-slide-up max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center border-b-4 border-purple-100 pb-4">
                    <h3 className="text-2xl font-black uppercase italic text-purple-900">Información Docente Adicional</h3>
                    <button onClick={() => setShowTeacherInfoModal(false)} className="text-2xl bg-slate-100 w-10 h-10 rounded-full hover:bg-slate-200 font-bold">✕</button>
                </div>
                
                <div className="space-y-2">
                    <label className="text-xs font-black uppercase text-slate-500">Instrucciones o Contexto Extra para la IA:</label>
                    <textarea 
                        className="w-full bg-purple-50 border-4 border-purple-200 p-4 rounded-2xl font-medium focus:border-purple-900 outline-none min-h-[150px]"
                        placeholder="Escribe aquí cualquier detalle específico que quieras que la IA considere (ej: 'Enfocarse en energías renovables locales', 'Incluir una pregunta sobre el video visto en clase', etc.)"
                        value={teacherAdditionalInfo}
                        onChange={(e) => setTeacherAdditionalInfo(e.target.value)}
                    />
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-black uppercase text-slate-500">Adjuntar Material (PDF o Imágenes):</label>
                    <div className="flex items-center gap-4 relative">
                        <button 
                            onClick={() => setShowUploadMenu(!showUploadMenu)}
                            className="bg-purple-600 text-white px-6 py-3 rounded-xl font-black uppercase text-xs hover:bg-purple-700 transition-all shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none flex items-center gap-2"
                        >
                            📎 SUBIR ARCHIVO
                        </button>
                        
                        {showUploadMenu && (
                            <div className="absolute top-full left-0 mt-2 w-72 bg-white border-4 border-purple-900 rounded-xl shadow-xl z-50 overflow-hidden flex flex-col animate-fade-in">
                                {!showCloudInput ? (
                                    <>
                                        <label className="cursor-pointer hover:bg-purple-50 p-3 border-b-2 border-purple-100 flex items-center gap-2 transition-colors">
                                            <span className="text-xl">💻</span>
                                            <span className="text-xs font-bold uppercase text-purple-900">Desde el Dispositivo</span>
                                            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { handleFileChange(e); setShowUploadMenu(false); }} />
                                        </label>
                                        <button 
                                            onClick={() => setShowCloudInput(true)}
                                            className="text-left hover:bg-purple-50 p-3 flex items-center gap-2 transition-colors w-full"
                                        >
                                            <span className="text-xl">☁️</span>
                                            <span className="text-xs font-bold uppercase text-purple-900">Desde la Nube (Enlace)</span>
                                        </button>
                                    </>
                                ) : (
                                    <div className="p-3 bg-purple-50 space-y-2">
                                        <p className="text-[10px] font-bold uppercase text-purple-900">Pegar enlace de Drive/Web:</p>
                                        <input 
                                            type="text" 
                                            className="w-full text-xs border-2 border-purple-200 rounded-lg p-2 outline-none focus:border-purple-600"
                                            placeholder="https://..."
                                            value={cloudUrl}
                                            onChange={e => setCloudUrl(e.target.value)}
                                            autoFocus
                                            onKeyDown={e => e.key === 'Enter' && handleAddCloudLink()}
                                        />
                                        <div className="flex gap-2">
                                            <button 
                                                onClick={handleAddCloudLink}
                                                className="flex-1 bg-purple-600 text-white text-[10px] font-bold py-2 rounded-lg hover:bg-purple-700"
                                            >
                                                AÑADIR
                                            </button>
                                            <button 
                                                onClick={() => { setShowCloudInput(false); setCloudUrl(''); }}
                                                className="bg-slate-200 text-slate-500 text-[10px] font-bold px-3 rounded-lg hover:bg-slate-300"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        <span className="text-[10px] text-slate-400 font-bold uppercase">Máx 5MB por archivo</span>
                    </div>
                </div>

                {(teacherAttachments.length > 0 || teacherLinks.length > 0) && (
                    <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border-2 border-slate-200">
                        <p className="text-[10px] font-black uppercase text-slate-400 mb-2">Adjuntos y Enlaces:</p>
                        <div className="grid gap-2">
                            {teacherAttachments.map((file, idx) => (
                                <div key={`file-${idx}`} className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        <span className="text-2xl">{file.type.includes('pdf') ? '📄' : '🖼️'}</span>
                                        <span className="text-xs font-bold truncate max-w-[200px]">{file.name}</span>
                                    </div>
                                    <button onClick={() => handleRemoveAttachment(idx)} className="text-red-500 hover:bg-red-50 p-1 rounded-lg text-xs font-black uppercase">Eliminar</button>
                                </div>
                            ))}
                            {teacherLinks.map((link, idx) => (
                                <div key={`link-${idx}`} className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                                    <div className="flex items-center gap-3 overflow-hidden">
                                        <span className="text-2xl">🔗</span>
                                        <span className="text-xs font-bold truncate max-w-[200px] text-blue-600 underline">{link}</span>
                                    </div>
                                    <button onClick={() => handleRemoveLink(idx)} className="text-red-500 hover:bg-red-50 p-1 rounded-lg text-xs font-black uppercase">Eliminar</button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="pt-4 flex gap-4">
                    <button onClick={() => { setTeacherAdditionalInfo(''); setTeacherAttachments([]); setTeacherLinks([]); setShowTeacherInfoModal(false); }} className="flex-1 bg-white text-red-500 border-4 border-red-100 py-4 rounded-2xl font-black uppercase text-sm hover:bg-red-50">Borrar Todo</button>
                    <button onClick={() => setShowTeacherInfoModal(false)} className="flex-[2] bg-purple-900 text-white py-4 rounded-2xl font-black uppercase text-sm shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:translate-y-1 hover:shadow-none transition-all">Confirmar y Guardar ✅</button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;
