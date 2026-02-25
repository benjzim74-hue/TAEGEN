
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { StudentProfile, Activity, ActivityStatus, Course, ActivityFormat, SystemConfig } from '../types';
import { LIKERT_ITEMS, IMPACT_SURVEY_ITEMS } from '../constants';
import { geminiService, TAEGEN_KNOWLEDGE_BASE } from './services/geminiService';
import VoiceAssistant from './VoiceAssistant';

const BackButton = React.memo(({ onClick }: { onClick: () => void }) => (
  <button 
    onClick={onClick} 
    className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
  >
    <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
       <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
    </div>
    <span className="font-black text-xs uppercase tracking-widest text-black">Volver atras</span>
  </button>
));

interface StudentDashboardProps {
  profile: StudentProfile;
  activities: Activity[];
  course?: Course;
  onProfileUpdate: (profile: StudentProfile) => void;
  onActivityComplete: (activityId: string, submissionData?: Partial<Activity>) => void;
  onLogout: () => void;
  onSave?: () => Promise<boolean>;
  systemConfig?: SystemConfig;
}

const StudentDashboard: React.FC<StudentDashboardProps> = ({ profile, activities, course, onProfileUpdate, onActivityComplete, onLogout, onSave, systemConfig }) => {
  // Se amplía el tipo de 'step' para incluir la selección de encuestas y los formularios
  const [step, setStep] = useState<'WELCOME' | 'INTERVIEW' | 'LIKERT' | 'DASHBOARD' | 'SURVEY_SELECTION' | 'SURVEY_PRE' | 'SURVEY_POST'>(
    profile.isProfileComplete ? 'DASHBOARD' : 'WELCOME'
  );
  
  const [currentInterviewIndex, setCurrentInterviewIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState("¿Qué es lo que más te gusta hacer en tu tiempo libre?");
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [interviewHistory, setInterviewHistory] = useState<{question: string, answer: string}[]>([]);
  const [likertScores, setLikertScores] = useState<Record<string, number>>({});
  
  // Estado para la encuesta de impacto (Pre/Post)
  const [impactScores, setImpactScores] = useState<Record<string, number>>({});

  const [isAiThinking, setIsAiThinking] = useState(false);

  const [viewMode, setViewMode] = useState<'LIST' | 'READ' | 'SOLVE'>('LIST');
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [editorContent, setEditorContent] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);
  const [submissionType, setSubmissionType] = useState<'TEXT' | 'FILE' | 'MEDIA' | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{ text: string; sources: { title: string; uri: string }[] } | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Estados para Asistente y Seguridad Master
  const [showVoice, setShowVoice] = useState(false);
  const [voiceInitMode, setVoiceInitMode] = useState<'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED'>('STANDARD');
  
  // Modal de Selección de Método de Ingreso Master
  const [showMasterSelection, setShowMasterSelection] = useState(false);
  const [showWrittenAuth, setShowWrittenAuth] = useState(false);
  const [masterPassword, setMasterPassword] = useState('');
  const [showPasswordChars, setShowPasswordChars] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const currentSystemInstruction = useMemo(() => {
    if (step === 'WELCOME') return "Eres un asistente amigable que da la bienvenida al estudiante y le explica que su identidad está protegida.";
    if (step === 'INTERVIEW') return "Eres un entrevistador curioso y empático. Tu objetivo es conocer los intereses del estudiante para personalizar su aprendizaje.";
    if (step === 'LIKERT') return "Ayuda al estudiante a entender las preguntas sobre su estilo de aprendizaje. Sé claro y paciente.";
    if (step === 'DASHBOARD') return "Eres un asistente de estudio. Ayuda al estudiante a encontrar información, resolver dudas sobre sus tareas y motivarlo.";
    return "Eres un asistente útil.";
  }, [step]);

  const handleOpenActivity = useCallback((act: Activity) => {
      setSelectedActivity(act);
      setViewMode('READ');
  }, []);

  const handleStartSolving = useCallback(() => {
      setViewMode('SOLVE');
      setEditorContent('');
  }, []);

  const handleInsertImage = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file && editorRef.current) {
          const reader = new FileReader();
          reader.onload = (event) => {
              if (event.target?.result) {
                  const img = document.createElement('img');
                  img.src = event.target.result as string;
                  img.style.maxWidth = '100%';
                  img.style.borderRadius = '8px';
                  img.style.margin = '10px 0';
                  editorRef.current?.appendChild(img);
                  // Move cursor to end
                  const range = document.createRange();
                  range.selectNodeContents(editorRef.current!);
                  range.collapse(false);
                  const sel = window.getSelection();
                  sel?.removeAllRanges();
                  sel?.addRange(range);
              }
          };
          reader.readAsDataURL(file);
      }
  }, []);



  const handleFinalSubmit = useCallback(async () => {
    if (!selectedActivity) return;
    
    let finalContent = editorRef.current?.innerHTML || '';
    
    // Si hay archivo adjunto (foto separada)
    if (submissionType === 'FILE' || submissionType === 'MEDIA') {
        finalContent += `\n[ARCHIVO ADJUNTO: ${submissionType}]`;
    }

    onActivityComplete(selectedActivity.id, {
        submissionType: 'TEXT', // Siempre guardamos como HTML/Texto enriquecido
        submissionContent: finalContent,
        submissionTimestamp: new Date().toISOString(),
        status: ActivityStatus.COMPLETED
    });

    if (onSave) await onSave();

    setViewMode('LIST');
    setSelectedActivity(null);
    setSubmissionType(null);
  }, [selectedActivity, submissionType, onActivityComplete, onSave]);

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const results = await geminiService.searchInfo(searchQuery);
      setSearchResults(results);
    } catch (err) {
      alert("Error en la búsqueda.");
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery]);

  // --- LÓGICA DE AUTENTICACIÓN MASTER ---
  
  // Lógica de expiración de perfil
  const isExpired = useMemo(() => {
      if (!systemConfig?.studentProfileDeadline) return false;
      return new Date() > new Date(systemConfig.studentProfileDeadline);
  }, [systemConfig?.studentProfileDeadline]);

  const handleRequestReset = useCallback(() => {
      alert("Solicitud enviada al docente.");
  }, []);

  const handleVerifyWrittenPassword = useCallback(() => {
    const validCodes = ['TDBDZ26', 'ETPF26'];
    if (validCodes.includes(masterPassword.trim().toUpperCase())) {
      setShowWrittenAuth(false);
      setMasterPassword('');
      setVoiceInitMode('GOLDEN');
      setShowVoice(true);
    } else {
      alert("CLAVE ESCRITA INCORRECTA.");
    }
  }, [masterPassword]);

  const handleSelectOralAuth = useCallback(() => {
    setShowMasterSelection(false);
    setVoiceInitMode('AUTH_REQUIRED'); // Activa modo "Escuchar clave verbal"
    setShowVoice(true);
  }, []);

  const nextInterviewQuestion = useCallback(async () => {
    if (!currentAnswer.trim()) return;

    const newHistory = [...interviewHistory, { question: currentQuestion, answer: currentAnswer }];
    setInterviewHistory(newHistory);
    setCurrentAnswer("");
    setIsAiThinking(true);

    // Update profile with new response
    const updatedProfile = { 
        ...profile, 
        interviewResponses: [...profile.interviewResponses, { question: currentQuestion, answer: currentAnswer }] 
    };
    onProfileUpdate(updatedProfile);

    if (currentInterviewIndex < 4) {
      try {
        const nextQ = await geminiService.generateInterviewQuestion(newHistory, profile.interests);
        setCurrentQuestion(nextQ);
        setCurrentInterviewIndex(prev => prev + 1);
      } catch (error) {
        console.error("Error generating question:", error);
        setCurrentQuestion("Cuéntame más sobre eso.");
      } finally {
        setIsAiThinking(false);
      }
    } else {
      setIsAiThinking(false);
      setStep('LIKERT');
    }
  }, [currentAnswer, interviewHistory, currentQuestion, profile, onProfileUpdate, currentInterviewIndex]);

  const handleLikertChange = useCallback((id: string, value: number) => {
    setLikertScores(prev => ({ ...prev, [id]: value }));
  }, []);

  const submitLikert = useCallback(() => {
    const updatedProfile = { ...profile, likertScores, isProfileComplete: true };
    onProfileUpdate(updatedProfile);
    setStep('DASHBOARD');
  }, [profile, likertScores, onProfileUpdate]);

  const handleImpactChange = useCallback((code: string, value: number) => {
      setImpactScores(prev => ({ ...prev, [code]: value }));
  }, []);

  const submitImpactSurvey = useCallback(() => {
      // Aquí se guardaría la encuesta de impacto (Pre o Post)
      // Por ahora solo volvemos al menú
      alert("¡Gracias! Tus respuestas han sido registradas.");
      setStep('SURVEY_SELECTION');
  }, []);

  const handleStart = useCallback(() => {
    setStep('INTERVIEW');
  }, []);

  const handleStandardVoiceClick = useCallback(async () => {
      await geminiService.ensureGoogleKey();
      setVoiceInitMode('STANDARD');
      setShowVoice(true);
  }, []);

  const handleMasterVoiceClick = useCallback(async () => {
      await geminiService.ensureGoogleKey();
      setShowMasterSelection(true);
  }, []);

  const handleVoiceClose = useCallback(() => {
      setShowVoice(false);
  }, []);

  return (
    <div className="min-h-screen relative pb-32">
      
      {/* Botones Flotantes de Asistencia IA */}
      
      {/* Botón Standard (CENTRADO - ESMERALDA) Y ABAJO */}
      <div className="fixed bottom-4 left-4 z-[100] flex flex-col items-center gap-1 md:left-1/2 md:-translate-x-1/2 md:bottom-1">
        <button
          onClick={handleStandardVoiceClick}
          className="bg-emerald-600 text-white p-4 md:p-5 rounded-full border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] md:shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:scale-110 hover:-translate-y-1 hover:shadow-[6px_6px_0px_rgba(0,0,0,1)] md:hover:shadow-[8px_8px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all group relative"
          aria-label="Asistente de Orientación IA"
        >
          <span className="text-2xl md:text-3xl block group-hover:rotate-12 transition-transform">🤖</span>
        </button>
        <div className="hidden md:block bg-white border-2 border-black px-3 py-1 rounded-xl shadow-[3px_3px_0px_rgba(0,0,0,1)]">
            <span className="text-[10px] font-black uppercase tracking-tight">¿En qué puedo ayudarte?</span>
        </div>
      </div>

      {/* Botón Dorado Master (DERECHA - 50% MÁS PEQUEÑO) */}
      <div className="fixed bottom-4 right-4 z-[100]">
        <button
          onClick={handleMasterVoiceClick}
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
           <div className="bg-white p-6 md:p-8 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[20px_20px_0px_rgba(0,0,0,1)] max-w-md w-full text-center space-y-6">
              <div className="flex justify-center mb-2">
                 <div className="w-16 h-16 md:w-20 md:h-20 bg-[#D4AF37] rounded-full border-4 border-black flex items-center justify-center text-3xl md:text-4xl shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                    🤖
                 </div>
              </div>
              <div>
                <h3 className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter">ASISTENTE TAEGEN</h3>
                <p className="text-xs md:text-sm font-bold text-slate-500 uppercase mt-2">¿Cómo deseas ingresar al Modo Master?</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
          onClose={handleVoiceClose} 
          systemInstruction={currentSystemInstruction}
          initialMode={voiceInitMode}
        />
      )}

      {/* --- PANTALLA DE BIENVENIDA --- */}
      {step === 'WELCOME' && (
        <div className="max-w-2xl mx-auto space-y-6 md:space-y-8 animate-slide-up pt-4 md:pt-10 px-4">
          <BackButton onClick={onLogout} />
          <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[8px_8px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] text-center space-y-6">
            <h2 className="text-3xl md:text-5xl font-black uppercase italic tracking-tighter">
              HOLA, <br/><span className="text-emerald-500 break-all">{profile.anonymousCode}</span>
            </h2>
            <div className="bg-yellow-50 p-4 md:p-6 rounded-2xl border-4 border-black inline-block transform -rotate-1">
               <p className="text-[10px] md:text-xs font-black uppercase tracking-widest text-slate-600">
                  Tu identidad está protegida. Solo usaremos tus intereses para personalizar tus clases.
               </p>
            </div>
            
            <div className="py-4 md:py-6 space-y-4">
              {/* Botón Encuesta Actualizado */}
              <button 
                onClick={() => setStep('SURVEY_SELECTION')} 
                className="w-full bg-white text-black py-3 md:py-4 rounded-3xl font-black text-lg md:text-xl uppercase border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] md:shadow-[6px_6px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all hover:bg-yellow-400"
              >
                ENCUESTA 📋
              </button>

              {isExpired ? (
                  <div className="space-y-4">
                      <p className="text-red-500 font-black uppercase text-lg md:text-xl border-4 border-red-500 p-4 rounded-2xl">⏳ TIEMPO AGOTADO</p>
                      <button onClick={handleRequestReset} className="text-xs underline font-bold uppercase hover:text-blue-500">Solicitar reapertura al docente</button>
                  </div>
              ) : (
                  <button onClick={handleStart} className="w-full bg-black text-white py-4 md:py-6 rounded-3xl font-black text-xl md:text-2xl uppercase border-b-8 border-slate-700 active:translate-y-2 active:border-b-0 transition-all hover:bg-emerald-500 hover:border-emerald-700">
                    COMENZAR PERSONALIZACIÓN 🚀
                  </button>
              )}
            </div>
            <button onClick={onLogout} className="text-xs font-black uppercase text-slate-400 hover:text-black">Cerrar Sesión</button>
          </div>
        </div>
      )}

      {/* --- PANTALLA DE SELECCIÓN DE ENCUESTA (NUEVO) --- */}
      {step === 'SURVEY_SELECTION' && (
        <div className="max-w-3xl mx-auto space-y-6 md:space-y-8 animate-slide-up pt-4 px-4">
           <BackButton onClick={() => setStep('WELCOME')} />
           <div className="bg-white p-6 md:p-10 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] text-center space-y-6 md:space-y-8">
              <div className="space-y-2">
                 <h2 className="text-3xl md:text-4xl font-black uppercase italic tracking-tighter">ENCUESTA ESTUDIANTIL</h2>
                 <p className="text-xs font-bold text-slate-500 uppercase">Selecciona el momento de la evaluación</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                 {/* Cuadro 1: Antes de TAEGEN */}
                 <button 
                   onClick={() => {
                       if (systemConfig?.enablePreSurvey) {
                           setStep('SURVEY_PRE');
                       } else {
                           alert("Esta sección requiere autorización del Organizador.");
                       }
                   }}
                   className={`${systemConfig?.enablePreSurvey ? 'bg-yellow-400 hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-200 cursor-not-allowed grayscale'} border-4 border-black p-8 rounded-[30px] shadow-[8px_8px_0px_rgba(0,0,0,1)] transition-all group flex flex-col items-center gap-4 relative overflow-hidden`}
                 >
                    {!systemConfig?.enablePreSurvey && (
                        <div className="absolute inset-0 bg-black/10 flex items-center justify-center z-10">
                            <span className="text-6xl drop-shadow-md">🔒</span>
                        </div>
                    )}
                    <span className="text-6xl group-hover:scale-110 transition-transform">🌱</span>
                    <h3 className="text-2xl font-black uppercase italic leading-none">Antes de TAEGEN</h3>
                    <p className="text-[10px] font-bold uppercase tracking-widest bg-white/50 px-2 py-1 rounded">Diagnóstico Inicial</p>
                    {!systemConfig?.enablePreSurvey && <p className="text-[9px] font-black uppercase text-red-600 bg-white px-2 py-1 rounded border border-red-600">Requiere Autorización</p>}
                 </button>

                 {/* Cuadro 2: Después de TAEGEN */}
                 <button 
                   onClick={() => {
                       if (systemConfig?.enablePostSurvey) {
                           setStep('SURVEY_POST');
                       } else {
                           alert("Esta sección requiere autorización del Organizador.");
                       }
                   }}
                   className={`${systemConfig?.enablePostSurvey ? 'bg-emerald-500 hover:translate-x-1 hover:translate-y-1 hover:shadow-none' : 'bg-slate-200 cursor-not-allowed grayscale'} text-white border-4 border-black p-8 rounded-[30px] shadow-[8px_8px_0px_rgba(0,0,0,1)] transition-all group flex flex-col items-center gap-4 relative overflow-hidden`}
                 >
                    {!systemConfig?.enablePostSurvey && (
                        <div className="absolute inset-0 bg-black/10 flex items-center justify-center z-10">
                            <span className="text-6xl drop-shadow-md">🔒</span>
                        </div>
                    )}
                    <span className="text-6xl group-hover:scale-110 transition-transform">🚀</span>
                    <h3 className="text-2xl font-black uppercase italic leading-none">Después de TAEGEN</h3>
                    <p className="text-[10px] font-bold uppercase tracking-widest bg-black/20 px-2 py-1 rounded text-emerald-100">Valoración Final</p>
                    {!systemConfig?.enablePostSurvey && <p className="text-[9px] font-black uppercase text-red-600 bg-white px-2 py-1 rounded border border-red-600">Requiere Autorización</p>}
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* --- FORMULARIO DE ENCUESTA LIKERT (IMPACTO) --- */}
      {(step === 'SURVEY_PRE' || step === 'SURVEY_POST') && (
        <div className="max-w-4xl mx-auto space-y-6 md:space-y-8 animate-fade-in pt-4 pb-20 px-4">
            <BackButton onClick={() => setStep('SURVEY_SELECTION')} />
            <div className="bg-white p-6 md:p-12 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-6 md:space-y-8">
                <div className="space-y-4 text-center">
                    <h2 className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter">
                        {step === 'SURVEY_PRE' ? 'ENCUESTA INICIAL (PRE)' : 'ENCUESTA FINAL (POST)'}
                    </h2>
                    <div className="bg-yellow-50 p-4 md:p-6 rounded-2xl border-4 border-black text-left space-y-2">
                        <p className="font-black uppercase text-sm underline">Instrucciones:</p>
                        <ul className="list-disc list-inside text-xs font-bold text-slate-600 space-y-1">
                            <li>Nadie sabrá tus respuestas; es totalmente anónimo ya que usas un código que solo vos conocés.</li>
                            <li>Por favor, respondé con seriedad.</li>
                            <li>No hay respuestas correctas o incorrectas; responde con sinceridad.</li>
                            <li>Lee cada afirmación con atención. Algunas están en sentido positivo y otras en sentido contrario; esto es normal.</li>
                            <li>Marca una sola opción por fila.</li>
                        </ul>
                        <p className="text-xs font-bold text-slate-600 pt-2 border-t-2 border-black/5 mt-2">
                           Ítem de práctica: “Me gusta tener amigos.” 1 ☐ 2 ☐ 3 ☐ 4 ☐ 5 ☐ 1: es nada y 5 mucho.
                        </p>
                    </div>
                </div>

                <div className="space-y-4">
                    {IMPACT_SURVEY_ITEMS.map((item) => (
                        <div key={item.code} className="bg-slate-50 p-4 rounded-2xl border-4 border-slate-200 flex flex-col md:flex-row gap-4 items-center justify-between hover:border-black transition-colors">
                            <div className="flex-1 w-full text-center md:text-left">
                                <span className="font-black text-xs bg-black text-white px-2 py-1 rounded mr-2 inline-block mb-1">{item.code}</span>
                                <span className="font-bold text-sm uppercase leading-tight block md:inline">{item.text}</span>
                            </div>
                            <div className="flex flex-wrap justify-center md:justify-end gap-2 shrink-0">
                                {[1, 2, 3, 4, 5].map(num => (
                                    <button
                                        key={num}
                                        onClick={() => handleImpactChange(item.code, num)}
                                        className={`w-10 h-10 rounded-lg border-4 border-black font-black transition-all text-sm ${impactScores[item.code] === num ? 'bg-emerald-500 text-white shadow-[2px_2px_0px_rgba(0,0,0,1)] -translate-y-1' : 'bg-white text-slate-400 hover:bg-slate-200'}`}
                                    >
                                        {num}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                <button 
                    onClick={submitImpactSurvey}
                    disabled={Object.keys(impactScores).length < IMPACT_SURVEY_ITEMS.length}
                    className="w-full bg-black text-white py-6 rounded-3xl font-black text-xl uppercase border-b-8 border-slate-700 active:translate-y-2 active:border-b-0 transition-all hover:bg-emerald-500 hover:border-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:border-slate-500"
                >
                    {Object.keys(impactScores).length < IMPACT_SURVEY_ITEMS.length 
                        ? `FALTAN ${IMPACT_SURVEY_ITEMS.length - Object.keys(impactScores).length} RESPUESTAS` 
                        : 'ENVIAR RESPUESTAS 📝'}
                </button>
            </div>
        </div>
      )}

      {step === 'INTERVIEW' && (
        <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pt-4 px-4">
            <BackButton onClick={() => setStep('WELCOME')} />
            <div className="bg-white p-6 md:p-8 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[12px_12px_0px_rgba(0,0,0,1)] min-h-[400px] md:min-h-[500px] flex flex-col">
                <div className="flex-1 space-y-6 mb-6 overflow-y-auto max-h-[400px] no-scrollbar p-2">
                    {interviewHistory.map((h, i) => (
                        <div key={i} className="space-y-2">
                            <div className="bg-slate-100 p-4 rounded-tr-3xl rounded-bl-3xl rounded-tl-3xl border-4 border-slate-200 self-start max-w-[90%]">
                                <p className="font-bold text-sm">{h.question}</p>
                            </div>
                            <div className="bg-emerald-100 p-4 rounded-tl-3xl rounded-br-3xl rounded-bl-3xl border-4 border-emerald-200 self-end ml-auto max-w-[90%]">
                                <p className="font-bold text-sm text-emerald-900 text-right">{h.answer}</p>
                            </div>
                        </div>
                    ))}
                    <div className="bg-black text-white p-6 rounded-tr-3xl rounded-bl-3xl rounded-tl-3xl border-4 border-emerald-400 shadow-[8px_8px_0px_rgba(16,185,129,1)] animate-slide-up">
                        <p className="font-black text-lg italic">{isAiThinking ? "Pensando..." : currentQuestion}</p>
                    </div>
                </div>

                <div className="mt-auto">
                    <div className="flex gap-2">
                        <input 
                            type="text" 
                            className="w-full bg-white border-4 border-black p-4 rounded-2xl font-bold outline-none focus:bg-yellow-50"
                            placeholder="Escribe tu respuesta aquí..."
                            value={currentAnswer}
                            onChange={e => setCurrentAnswer(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && nextInterviewQuestion()}
                            autoFocus
                        />
                        <button onClick={nextInterviewQuestion} className="bg-emerald-500 text-white p-4 rounded-2xl border-4 border-black font-black hover:bg-emerald-600 active:translate-y-1 transition-all">
                            SEND
                        </button>
                    </div>
                    <div className="mt-4 bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-300">
                        <div className="h-full bg-emerald-500 transition-all duration-500" style={{width: `${(currentInterviewIndex / 5) * 100}%`}}></div>
                    </div>
                    <p className="text-center text-[10px] font-black uppercase mt-2 text-slate-400">Progreso {currentInterviewIndex}/5</p>
                </div>
            </div>
        </div>
      )}

      {step === 'LIKERT' && (
        <div className="max-w-3xl mx-auto space-y-6 md:space-y-8 animate-fade-in pt-4 px-4">
             <BackButton onClick={() => setStep('INTERVIEW')} />
             <div className="bg-white p-6 md:p-12 rounded-[30px] md:rounded-[50px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-6 md:space-y-8">
                <div className="text-center space-y-2">
                    <h2 className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter">TU ESTILO DE APRENDIZAJE</h2>
                    <p className="text-xs font-bold text-slate-500 uppercase">Responde con sinceridad del 1 (Nada) al 5 (Mucho)</p>
                </div>
                
                <div className="space-y-6">
                    {LIKERT_ITEMS.map((item, idx) => (
                        <div key={item.id} className="bg-slate-50 p-6 rounded-3xl border-4 border-slate-200">
                            <p className="font-bold text-sm mb-4 uppercase">{idx + 1}. {item.text}</p>
                            <div className="flex justify-between gap-2">
                                {[1, 2, 3, 4, 5].map(num => (
                                    <button 
                                        key={num}
                                        onClick={() => handleLikertChange(item.id, num)}
                                        className={`flex-1 aspect-square rounded-xl border-4 border-black font-black text-xl transition-all ${likertScores[item.id] === num ? 'bg-emerald-500 text-white shadow-[4px_4px_0px_rgba(0,0,0,1)] -translate-y-1' : 'bg-white text-slate-400 hover:bg-slate-100'}`}
                                    >
                                        {num}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                <button 
                    onClick={submitLikert}
                    disabled={Object.keys(likertScores).length < LIKERT_ITEMS.length}
                    className="w-full bg-black text-white py-6 rounded-3xl font-black text-xl uppercase border-b-8 border-slate-700 active:translate-y-2 active:border-b-0 transition-all hover:bg-emerald-500 hover:border-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    FINALIZAR PERFIL 🏁
                </button>
             </div>
        </div>
      )}

      {step === 'DASHBOARD' && (
        <div className="max-w-5xl mx-auto space-y-12 animate-fade-in pt-8 px-4">
             {/* Header y Search */}
             <div className="flex flex-col md:flex-row justify-between items-end gap-6">
                 <div>
                     <h2 className="text-4xl md:text-6xl font-black uppercase italic tracking-tighter leading-[0.8]">
                         TU <span className="text-emerald-500">ESPACIO</span>
                     </h2>
                     <p className="text-[10px] md:text-xs font-black uppercase tracking-[0.5em] mt-2 pl-1">Código: {profile.anonymousCode}</p>
                 </div>
                 <div className="w-full md:w-auto flex items-center gap-4">
                     <button onClick={onLogout} className="bg-white border-4 border-black px-6 py-3 rounded-2xl font-black text-xs uppercase shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-red-100 w-full md:w-auto">Salir</button>
                 </div>
             </div>

             {/* Search Grounding Section */}
             <div className="bg-white p-6 md:p-8 rounded-[30px] md:rounded-[40px] border-4 md:border-8 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[12px_12px_0px_rgba(0,0,0,1)] space-y-6">
                 <div className="flex items-center gap-3">
                     <span className="text-2xl md:text-3xl">🧠</span>
                     <h3 className="text-xl md:text-2xl font-black uppercase italic tracking-tighter">INVESTIGAR CON IA</h3>
                 </div>
                 <div className="flex flex-col md:flex-row gap-4">
                     <input 
                        type="text" 
                        placeholder="Pregunta algo sobre tu tarea..." 
                        className="w-full bg-slate-50 border-4 border-black p-4 rounded-2xl font-bold text-sm md:text-base"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleSearch()}
                     />
                     <button onClick={handleSearch} disabled={isSearching} className="bg-blue-600 text-white px-8 py-4 md:py-0 rounded-2xl border-4 border-black font-black uppercase hover:bg-blue-700 disabled:opacity-50 w-full md:w-auto">
                        {isSearching ? "..." : "BUSCAR"}
                     </button>
                 </div>
                 {searchResults && (
                     <div className="bg-blue-50 p-6 rounded-3xl border-4 border-blue-200 animate-slide-up space-y-4">
                         <p className="font-medium text-sm leading-relaxed whitespace-pre-line">{searchResults.text}</p>
                         {searchResults.sources.length > 0 && (
                             <div className="pt-4 border-t-2 border-blue-200">
                                 <p className="text-[10px] font-black uppercase text-blue-400 mb-2">Fuentes Verificadas:</p>
                                 <div className="flex flex-wrap gap-2">
                                     {searchResults.sources.map((s, i) => (
                                         <a key={i} href={s.uri} target="_blank" rel="noreferrer" className="bg-white text-blue-600 px-3 py-1 rounded-full text-[10px] font-bold border border-blue-200 hover:bg-blue-600 hover:text-white transition-colors truncate max-w-[200px]">
                                             {s.title}
                                         </a>
                                     ))}
                                 </div>
                             </div>
                         )}
                     </div>
                 )}
             </div>

        {/* VISTA DE LISTA DE ACTIVIDADES */}
        {viewMode === 'LIST' && (
             <div className="space-y-6">
                 <h3 className="text-2xl md:text-3xl font-black uppercase italic tracking-tighter border-b-4 border-black pb-2 inline-block">MISIONES ASIGNADAS</h3>
                 {activities.length === 0 ? (
                     <div className="text-center py-20 bg-slate-50 rounded-[40px] border-4 border-dashed border-slate-300">
                         <p className="font-black text-slate-400 uppercase text-lg">No tienes misiones activas por ahora.</p>
                     </div>
                 ) : (
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
                         {activities.map(act => {
                             const content = JSON.parse(act.content);
                             return (
                                 <div key={act.id} className="bg-white border-4 border-black p-6 md:p-8 rounded-[30px] md:rounded-[40px] shadow-[8px_8px_0px_rgba(0,0,0,1)] md:shadow-[10px_10px_0px_rgba(0,0,0,1)] hover:-translate-y-2 hover:shadow-[12px_12px_0px_rgba(0,0,0,1)] md:hover:shadow-[15px_15px_0px_rgba(0,0,0,1)] transition-all flex flex-col">
                                     <div className="mb-4 flex flex-wrap gap-2 justify-between items-start">
                                         <span className={`px-3 py-1 md:px-4 md:py-2 rounded-full border-2 border-black text-[10px] font-black uppercase ${act.status === ActivityStatus.COMPLETED ? 'bg-emerald-400' : 'bg-yellow-400'}`}>
                                             {act.status === ActivityStatus.COMPLETED ? 'COMPLETADA' : 'PENDIENTE'}
                                         </span>
                                         {act.deadline && (
                                            <span className={`px-2 py-1 rounded border border-black text-[10px] font-black uppercase ${new Date() > new Date(act.deadline) ? 'bg-red-500 text-white' : 'bg-slate-200'}`}>
                                                {new Date() > new Date(act.deadline) ? 'VENCIDA' : `LÍMITE: ${new Date(act.deadline).toLocaleString()}`}
                                            </span>
                                         )}
                                     </div>
                                     <h4 className="text-xl md:text-2xl font-black uppercase leading-none mb-3">{content.title}</h4>
                                     <p className="text-xs font-bold text-slate-500 mb-6 line-clamp-3">{content.description}</p>
                                     
                                     <div className="mt-auto pt-6 border-t-4 border-slate-100">
                                         <button 
                                            onClick={() => handleOpenActivity(act)}
                                            className="w-full bg-black text-white py-3 md:py-4 rounded-2xl font-black text-xs md:text-sm uppercase hover:bg-slate-800 transition-colors shadow-[4px_4px_0px_rgba(0,0,0,0.2)] active:shadow-none active:translate-y-1"
                                         >
                                             VER ACTIVIDAD COMPLETA
                                         </button>
                                     </div>
                                 </div>
                             );
                         })}
                     </div>
                 )}
             </div>
        )}

        {/* VISTA DE LECTURA DE ACTIVIDAD (MODAL O PANTALLA COMPLETA) */}
        {viewMode === 'READ' && selectedActivity && (
            <div className="bg-white border-4 border-black rounded-[30px] md:rounded-[40px] p-6 md:p-12 shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] animate-slide-up">
                <button onClick={() => setViewMode('LIST')} className="mb-6 text-xs font-black uppercase hover:underline">← Volver al tablero</button>
                
                <div className="max-w-3xl mx-auto space-y-6 md:space-y-8">
                    <div className="text-center space-y-4 border-b-4 border-black pb-6 md:pb-8">
                        <span className="bg-yellow-400 px-4 py-1 rounded-full border-2 border-black text-[10px] font-black uppercase">DOCUMENTO DE MISIÓN</span>
                        <h1 className="text-3xl md:text-6xl font-black uppercase italic leading-none">{JSON.parse(selectedActivity.content).title}</h1>
                        <p className="text-sm md:text-lg font-medium text-slate-600">{JSON.parse(selectedActivity.content).description}</p>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-4 md:space-y-6">
                            {(JSON.parse(selectedActivity.content).activityPoints || []).map((point: string, i: number) => (
                                <div key={i} className="bg-white border-4 border-black p-4 md:p-6 rounded-3xl shadow-[4px_4px_0px_rgba(0,0,0,1)] md:shadow-[6px_6px_0px_rgba(0,0,0,1)] transform hover:-translate-y-1 transition-transform">
                                    <div className="bg-black text-white inline-block px-4 py-1 rounded-full font-black text-xs md:text-sm uppercase mb-3 tracking-wider">
                                        ACTIVIDAD {i + 1}
                                    </div>
                                    <p className="font-bold text-base md:text-lg text-slate-800 leading-relaxed">{point}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="pt-6 md:pt-8 border-t-4 border-black flex justify-center">
                        {selectedActivity.status !== ActivityStatus.COMPLETED ? (
                             <button 
                                onClick={handleStartSolving}
                                disabled={selectedActivity.deadline ? new Date() > new Date(selectedActivity.deadline) : false}
                                className={`w-full md:w-auto px-8 md:px-12 py-4 md:py-6 rounded-full font-black text-lg md:text-xl uppercase border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] md:shadow-[8px_8px_0px_rgba(0,0,0,1)] transition-all active:translate-y-2 active:shadow-none ${selectedActivity.deadline && new Date() > new Date(selectedActivity.deadline) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-emerald-400 text-black hover:bg-emerald-300 hover:-translate-y-1 hover:shadow-[10px_10px_0px_rgba(0,0,0,1)] md:hover:shadow-[12px_12px_0px_rgba(0,0,0,1)]'}`}
                            >
                                {selectedActivity.deadline && new Date() > new Date(selectedActivity.deadline) ? 'PLAZO VENCIDO' : 'COMENZAR A RESOLVER ✍️'}
                            </button>
                        ) : (
                            <div className="bg-emerald-100 text-emerald-800 px-8 py-4 rounded-2xl font-black uppercase border-2 border-emerald-600">
                                ✅ ACTIVIDAD COMPLETADA
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

        {/* VISTA DE RESOLUCIÓN (EDITOR TIPO WORD) */}
        {viewMode === 'SOLVE' && selectedActivity && (
            <div className="bg-white border-4 border-black rounded-[30px] md:rounded-[40px] p-4 md:p-8 shadow-[10px_10px_0px_rgba(0,0,0,1)] md:shadow-[15px_15px_0px_rgba(0,0,0,1)] animate-slide-up min-h-[85vh] flex flex-col">
                <div className="flex justify-between items-center mb-4 border-b-2 border-slate-100 pb-4">
                    <button onClick={() => setViewMode('READ')} className="text-xs font-black uppercase hover:underline">← Volver a leer</button>
                    <h3 className="font-black uppercase text-base md:text-lg">HOJA DE RESPUESTA</h3>
                    <div className="w-10 md:w-20"></div> {/* Spacer */}
                </div>

                {/* BARRA DE HERRAMIENTAS */}
                <div className="flex gap-2 mb-4 bg-slate-100 p-2 rounded-xl border-2 border-slate-200 overflow-x-auto no-scrollbar">
                    <button onClick={() => document.execCommand('bold')} className="w-10 h-10 bg-white rounded-lg border-2 border-slate-300 font-black hover:bg-slate-50 shrink-0">B</button>
                    <button onClick={() => document.execCommand('italic')} className="w-10 h-10 bg-white rounded-lg border-2 border-slate-300 italic font-serif hover:bg-slate-50 shrink-0">I</button>
                    <button onClick={() => document.execCommand('underline')} className="w-10 h-10 bg-white rounded-lg border-2 border-slate-300 underline hover:bg-slate-50 shrink-0">U</button>
                    <div className="w-px bg-slate-300 mx-2 shrink-0"></div>
                    <label className="cursor-pointer flex items-center gap-2 bg-white px-4 rounded-lg border-2 border-slate-300 hover:bg-slate-50 font-bold text-xs uppercase shrink-0 whitespace-nowrap">
                        <span>📷 INSERTAR IMAGEN</span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
                    </label>
                </div>

                {/* ÁREA DE EDICIÓN */}
                <div 
                    ref={editorRef}
                    contentEditable
                    className="flex-1 bg-white border-2 border-slate-200 rounded-xl p-4 md:p-8 overflow-y-auto outline-none focus:border-black focus:ring-4 focus:ring-black/5 text-base md:text-lg leading-relaxed font-serif"
                    style={{ minHeight: '300px' }}
                    onInput={(e) => setEditorContent(e.currentTarget.innerHTML)}
                >
                </div>

                {/* PIE DE PÁGINA DE ENVÍO */}
                <div className="mt-4 pt-4 border-t-2 border-slate-100 flex flex-col md:flex-row justify-between items-center gap-4">
                    <div className="flex items-center gap-4 w-full md:w-auto">
                        <label className="cursor-pointer flex items-center gap-2 bg-slate-100 px-4 py-3 md:py-2 rounded-xl border-2 border-slate-300 hover:bg-slate-200 font-bold text-xs uppercase text-slate-600 w-full md:w-auto justify-center">
                            <span>📎 SUBIR FOTO ADJUNTA (OPCIONAL)</span>
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                                if (e.target.files?.[0]) setSubmissionType('FILE');
                            }} />
                        </label>
                        {submissionType === 'FILE' && <span className="text-xs font-bold text-emerald-600">Foto adjunta lista</span>}
                    </div>

                    <button 
                        onClick={handleFinalSubmit}
                        className="w-full md:w-auto bg-black text-white px-8 py-4 rounded-2xl font-black uppercase border-4 border-slate-800 shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-emerald-500 hover:border-emerald-700 active:translate-y-1 active:shadow-none transition-all"
                    >
                        ENVIAR TRABAJO FINAL
                    </button>
                </div>
            </div>
        )}

        </div>
      )}
    </div>
  );
};

export default StudentDashboard;
