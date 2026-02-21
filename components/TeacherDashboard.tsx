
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
  const [view, setView] = useState<'MENU' | 'ROSTER' | 'CLASSES' | 'INTERVIEWS'>('MENU');
  const [interviewStage, setInterviewStage] = useState<'PRE' | 'POST' | null>(null);
  const [instrumentType, setInstrumentType] = useState<'QUESTIONNAIRE' | 'FORM' | null>(null);
  
  const [formSubView, setFormSubView] = useState<'DATA' | 'STUDENTS'>('DATA');

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [newCourseData, setNewCourseData] = useState({ year: '', division: '', shift: '' });
  const [isCreatingCourse, setIsCreatingCourse] = useState(false);
  const [studentNameInput, setStudentNameInput] = useState('');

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

  const [isGenerating, setIsGenerating] = useState(false);
  const [tempActivities, setTempActivities] = useState<Activity[]>([]);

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

  const handleGoBackToMenu = () => {
    setView('MENU');
    setInterviewStage(null);
    setInstrumentType(null);
    setSelectedCourse(null);
    setTempActivities([]);
  };

  const updateFormText = (category: string, field: string, value: string) => {
    setTeacherForm(prev => ({ ...prev, [category]: { ...(prev as any)[category], [field]: value } }));
  };

  const toggleArraySelection = (category: string, field: string, value: string) => {
    setTeacherForm(prev => {
      const currentArray = (prev as any)[category][field] as string[];
      const newArray = currentArray.includes(value) 
        ? currentArray.filter(i => i !== value) 
        : [...currentArray, value];
      return { ...prev, [category]: { ...(prev as any)[category], [field]: newArray } };
    });
  };

  const handleSaveTeacherForm = async () => {
      showNotification("Datos guardados correctamente.", 'SUCCESS');
      if (onSave) await onSave();
  };

  const handleCreateCourse = async () => {
    if (!newCourseData.year || !newCourseData.division) return;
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
      showNotification(`Comisión creada: ${generatedKey}`, 'SUCCESS');
      setNewCourseData({ year: '', division: '', shift: '' });
      if (onSave) onSave();
    } finally {
      setIsCreatingCourse(false);
    }
  };

  const handleAddStudent = () => {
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
  };

  const handleGenerate = async () => {
    if (!selectedCourse || selectedCourse.studentCodes.length === 0) return;
    setIsGenerating(true);
    const newActivities: Activity[] = [];
    for (const code of selectedCourse.studentCodes) {
      const profile = allStudentProfiles.find(p => p.anonymousCode === code) || {
          studentId: `std-${code}`, anonymousCode: code, interviewResponses: [], likertScores: {}, interests: [], motivators: [], isProfileComplete: false
        };
      try {
        const aiResponse = await geminiService.generatePersonalizedActivity(profile, { ...input, grade: selectedCourse.name });
        newActivities.push({
          id: `act-${Date.now()}-${code}`, courseId: selectedCourse.id, studentCode: code, topic: input.topic, objectives: [input.generalObjective],
          content: JSON.stringify(aiResponse), format: (aiResponse.format as ActivityFormat) || ActivityFormat.PROJECT,
          status: ActivityStatus.PENDING_REVIEW, teacherId: teacherId
        });
      } catch (e) {}
    }
    setTempActivities(newActivities);
    setIsGenerating(false);
  };

  const approveAll = async () => {
    onActivitiesGenerated(tempActivities.map(a => ({ ...a, status: ActivityStatus.APPROVED })));
    setTempActivities([]);
    setView('MENU');
    if (onSave) await onSave();
  };

  const handleVerifyWrittenPassword = () => {
    if (['TDBDZ26', 'ETPF26'].includes(masterPassword.trim().toUpperCase())) {
      setShowWrittenAuth(false);
      setMasterPassword('');
      setVoiceInitMode('GOLDEN');
      setShowVoice(true);
    } else alert("CLAVE INCORRECTA.");
  };

  const BackButton = ({ onClick }: { onClick: () => void }) => (
    <button onClick={onClick} className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:translate-x-[4px] hover:translate-y-[4px] transition-all">
      <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
         <span className="text-white text-lg font-black pb-1 group-hover:text-black">←</span>
      </div>
      <span className="font-black text-xs uppercase text-black">Volver atras</span>
    </button>
  );

  const RadioGroup = ({ label, options, current, onChange }: { label: string, options: string[], current: string, onChange: (val: string) => void }) => (
     <div className="mb-4">
        <p className="font-bold text-xs uppercase mb-2">{label}</p>
        <div className="flex gap-2 flex-wrap">
            {options.map(opt => (
                <button key={opt} onClick={() => onChange(opt)} className={`flex-1 min-w-[100px] py-2 px-3 rounded-lg border-2 border-black font-black text-[10px] uppercase transition-all ${current === opt ? 'bg-black text-white' : 'bg-white hover:bg-slate-100'}`}>{opt}</button>
            ))}
        </div>
     </div>
  );

  const CheckboxGroup = ({ label, options, current, onToggle }: { label: string, options: string[], current: string[], onToggle: (val: string) => void }) => (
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
  );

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
        <button onClick={() => { setVoiceInitMode('STANDARD'); setShowVoice(true); }} className="bg-indigo-600 text-white p-5 rounded-full border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:scale-110 active:translate-y-1 transition-all group">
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
        <div className="max-w-6xl mx-auto space-y-10 animate-fade-in py-10">
          <div className="flex justify-start">
            <button onClick={onLogout} className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400">
              <span className="font-black text-xs uppercase text-black">← Volver atras</span>
            </button>
          </div>
          <div className="text-center space-y-4">
            <h2 className="text-5xl font-black text-black uppercase italic leading-none">PANEL <span className="text-blue-600">DOCENTE</span></h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            <button onClick={() => setView('INTERVIEWS')} className="bg-emerald-100 border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">🗣️</div>
              <h3 className="text-xl font-black uppercase mb-2">Cuestionarios y Entrevistas</h3>
              <p className="text-slate-600 text-xs font-bold">Diagnóstico y mediciones de impacto.</p>
            </button>
            <button onClick={() => setView('ROSTER')} className="bg-white border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">📋</div>
              <h3 className="text-xl font-black uppercase mb-2">Comisiones</h3>
              <p className="text-slate-600 text-xs font-bold">Gestión de alumnos y claves.</p>
            </button>
            <button onClick={() => setView('CLASSES')} className="bg-white border-4 border-black rounded-[32px] p-8 text-left hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] transition-all">
              <div className="text-4xl mb-4">🏫</div>
              <h3 className="text-xl font-black uppercase mb-2">Clases</h3>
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
             <div className="space-y-8 animate-fade-in pb-20">
                {!instrumentType && (
                   <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-8">
                         <button onClick={() => setInstrumentType('QUESTIONNAIRE')} className="bg-blue-100 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 transition-all flex flex-col items-center gap-6">
                           <span className="text-7xl">📝</span>
                           <h3 className="text-4xl font-black uppercase italic leading-none">ENCUESTA DOCENTE</h3>
                         </button>
                         <button onClick={() => setInstrumentType('FORM')} className="bg-purple-100 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] hover:translate-x-2 transition-all flex flex-col items-center gap-6">
                           <span className="text-7xl">📋</span>
                           <h3 className="text-4xl font-black uppercase italic leading-none">FORMULARIO DOCENTE</h3>
                         </button>
                   </div>
                )}

                {instrumentType && !interviewStage && (
                  <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mt-4 animate-slide-up">
                       <button onClick={() => setInterviewStage('PRE')} className="bg-yellow-400 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] flex flex-col items-center gap-6">
                         <span className="text-7xl">🌱</span>
                         <h3 className="text-4xl font-black uppercase italic leading-none">Diagnóstico Inicial</h3>
                       </button>
                       <button onClick={() => setInterviewStage('POST')} className="bg-emerald-500 border-8 border-black p-12 rounded-[50px] shadow-[15px_15px_0px_rgba(0,0,0,1)] text-white flex flex-col items-center gap-6">
                         <span className="text-7xl">📈</span>
                         <h3 className="text-4xl font-black uppercase italic leading-none text-white">Evaluación Final</h3>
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
                            <h4 className="text-xl font-black uppercase bg-pink-400 text-white px-4 py-2 inline-block rounded-lg transform -rotate-1 border-2 border-black">5) Cambios observados tras aplicar TAEGEN</h4>
                            <CheckboxGroup label="¿Qué aspectos aumentaron notablemente?:" options={['Motivación', 'Participación', 'Autonomía', 'Comprensión de conceptos', 'Transferencia a otros contextos']} current={teacherForm.cambios.aumentaron} onToggle={v => toggleArraySelection('cambios', 'aumentaron', v)} />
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
                    <div className="flex gap-4 justify-center">
                       <button onClick={() => setFormSubView('DATA')} className={`flex-1 max-w-xs py-4 rounded-2xl border-4 border-black font-black uppercase text-sm shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all ${formSubView === 'DATA' ? 'bg-black text-white' : 'bg-white text-black'}`}>Cargar Datos Docente</button>
                       <button onClick={() => setFormSubView('STUDENTS')} className={`flex-1 max-w-xs py-4 rounded-2xl border-4 border-black font-black uppercase text-sm shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all ${formSubView === 'STUDENTS' ? 'bg-black text-white' : 'bg-white text-black'}`}>Ver Perfiles Alumnos</button>
                    </div>

                    {formSubView === 'DATA' ? (
                      <div className="bg-white p-8 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-12">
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
            <div className="space-y-6 animate-fade-in max-w-6xl mx-auto">
              <div className="bg-yellow-50 p-10 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)]">
                <h3 className="text-3xl font-black uppercase mb-6">Nueva Comisión</h3>
                <div className="grid md:grid-cols-4 gap-4 items-end">
                  <input type="text" placeholder="Año" className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.year} onChange={e => setNewCourseData({ ...newCourseData, year: e.target.value })} />
                  <input type="text" placeholder="División" className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.year} onChange={e => setNewCourseData({ ...newCourseData, division: e.target.value })} />
                  <select className="w-full bg-white border-4 border-black rounded-2xl px-4 py-4 font-bold" value={newCourseData.shift} onChange={e => setNewCourseData({ ...newCourseData, shift: e.target.value })}>
                    <option value="">Turno...</option><option value="Mañana">Mañana</option><option value="Tarde">Tarde</option><option value="Noche">Noche</option>
                  </select>
                  <button onClick={handleCreateCourse} className="bg-blue-600 text-white font-black py-5 rounded-2xl border-4 border-black uppercase text-sm">Crear</button>
                </div>
              </div>
              <div className="bg-white p-10 rounded-[40px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)]">
                 <div className="flex justify-between items-center mb-10">
                    <h3 className="text-3xl font-black uppercase">Gestionar Alumnos</h3>
                    {selectedCourse && <button onClick={() => setSelectedCourse(null)} className="bg-red-500 text-white px-6 py-3 rounded-xl border-4 border-black font-black uppercase text-xs">Cerrar</button>}
                 </div>
                 {!selectedCourse ? (
                    <div className="grid md:grid-cols-3 gap-6">
                       {courses.map(c => <button key={c.id} onClick={() => setSelectedCourse(c)} className="bg-blue-600 text-white p-8 rounded-[30px] border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] text-left hover:translate-y-1 transition-all"><h4 className="text-2xl font-black uppercase">{c.name}</h4></button>)}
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
                   <div className="grid md:grid-cols-2 gap-6"><div className="space-y-2"><label className="text-xs font-black uppercase">Tema</label><input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl" placeholder="Ej: Energía" value={input.topic} onChange={e => setInput({...input, topic: e.target.value})} /></div><div className="space-y-2"><label className="text-xs font-black uppercase">Objetivo</label><input type="text" className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl" value={input.generalObjective} onChange={e => setInput({...input, generalObjective: e.target.value})} /></div></div>
                   <button onClick={handleGenerate} disabled={isGenerating} className="w-full bg-blue-600 text-white py-6 rounded-3xl font-black text-2xl uppercase border-b-8 border-slate-900">{isGenerating ? "DISEÑANDO..." : "GENERAR CON IA 🧠"}</button>
                   {tempActivities.length > 0 && <button onClick={approveAll} className="w-full bg-emerald-500 text-white py-6 rounded-3xl font-black text-2xl uppercase border-4 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)]">PUBLICAR MISIONES 🚀</button>}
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
