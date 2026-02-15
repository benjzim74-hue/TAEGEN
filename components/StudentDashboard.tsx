
import React, { useState, useMemo } from 'react';
import { StudentProfile, Activity, ActivityStatus, Course, ActivityFormat } from '../types';
import { LIKERT_ITEMS } from '../constants';
import { geminiService, TAEGEN_KNOWLEDGE_BASE } from '../services/geminiService';
import VoiceAssistant from './VoiceAssistant';

interface StudentDashboardProps {
  profile: StudentProfile;
  activities: Activity[];
  course?: Course;
  onProfileUpdate: (profile: StudentProfile) => void;
  onActivityComplete: (activityId: string, submissionData?: Partial<Activity>) => void;
  onLogout: () => void;
}

const StudentDashboard: React.FC<StudentDashboardProps> = ({ profile, activities, course, onProfileUpdate, onActivityComplete, onLogout }) => {
  const [step, setStep] = useState<'WELCOME' | 'INTERVIEW' | 'LIKERT' | 'DASHBOARD'>(
    profile.isProfileComplete ? 'DASHBOARD' : 'WELCOME'
  );
  
  const [currentInterviewIndex, setCurrentInterviewIndex] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState("¿Qué es lo que más te gusta hacer en tu tiempo libre?");
  const [currentAnswer, setCurrentAnswer] = useState("");
  const [interviewHistory, setInterviewHistory] = useState<{question: string, answer: string}[]>([]);
  const [likertScores, setLikertScores] = useState<Record<string, number>>({});
  const [isAiThinking, setIsAiThinking] = useState(false);

  const [deliveringActivityId, setDeliveringActivityId] = useState<string | null>(null);
  const [submissionType, setSubmissionType] = useState<'TEXT' | 'FILE' | 'MEDIA' | null>(null);
  const [submissionText, setSubmissionText] = useState("");

  const [showVoice, setShowVoice] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{ text: string; sources: { title: string; uri: string }[] } | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const isExpired = useMemo(() => {
    if (!course?.profileDeadlineDate || !course?.profileDeadlineTime) return false;
    const deadline = new Date(`${course.profileDeadlineDate}T${course.profileDeadlineTime}`);
    return new Date() > deadline;
  }, [course]);

  // Instrucción Dinámica para la IA según la pantalla actual del estudiante
  const currentSystemInstruction = useMemo(() => {
    const baseInstruction = `
      ${TAEGEN_KNOWLEDGE_BASE}
      ROL: Eres el Asistente de Orientación de UI del Sistema TAEGEN para ESTUDIANTES.
      
      REGLA DE ORO (IMPORTANTE):
      - TU ÚNICO OBJETIVO ES EXPLICAR QUÉ SE DEBE HACER EN LA PANTALLA ACTUAL.
      - NO REALICES LA TAREA POR EL ALUMNO.
      - NO RESPONDAS PREGUNTAS DE EXAMEN NI DES SOLUCIONES DIRECTAS AL CONTENIDO, SOLO GUÍA EL PROCESO.
      - USA UN LENGUAJE AMIGABLE, JUVENIL Y MOTIVADOR.
    `;

    if (step === 'WELCOME') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Pantalla de Bienvenida.
        ORIENTACIÓN: Explica al alumno que debe:
        1. Verificar que su 'Código TAEGEN' sea correcto.
        2. Si el plazo del perfil aún no expiró, debe tocar el botón 'COMENZAR' para iniciar su personalización.
      `;
    }

    if (step === 'INTERVIEW') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Entrevista de Intereses (Paso 1 del Perfil).
        ORIENTACIÓN: Explica que la IA le hará 5 preguntas para conocer sus gustos. Dile que responda con total sinceridad en el recuadro de texto y presione 'SIGUIENTE PREGUNTA'. Recuérdale que no hay respuestas incorrectas aquí.
      `;
    }

    if (step === 'LIKERT') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Preferencias de Aprendizaje (Paso 2 del Perfil).
        ORIENTACIÓN: Explica que debe puntuar del 1 al 5 qué tanto se identifica con las frases que aparecen. 1 es 'Nada' y 5 es 'Totalmente'. Al terminar, debe tocar 'FINALIZAR MI PERFIL'.
      `;
    }

    if (step === 'DASHBOARD') {
      return `${baseInstruction}
        CONTEXTO ACTUAL: Panel Principal del Alumno.
        ORIENTACIÓN: Explica las funciones disponibles:
        1. 'BUSCADOR CON IA': Para investigar temas de estudio.
        2. 'MISIONES ASIGNADAS': Aquí aparecerán las tareas creadas por el profe. Si ve una misión, debe tocar 'COMPLETAR MISIÓN', leer los pasos y elegir cómo entregarla (Texto o Archivo).
      `;
    }

    return baseInstruction;
  }, [step]);

  const handleCopy = async (text: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        alert(`¡Código copiado!: ${text}`);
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
          alert(`¡Código copiado!: ${text}`);
        } else {
          throw new Error('Fallback failed');
        }
      }
    } catch (err) {
      console.error('Error al copiar:', err);
      alert('Error al copiar automáticamente.');
    }
  };

  const handleStart = () => {
    if (isExpired) {
        alert("El tiempo límite para completar el formulario ha expirado.");
        return;
    }
    setStep('INTERVIEW');
  };

  const handleRequestReset = () => {
    alert("Solicitud enviada al docente. Espera su respuesta.");
  };

  const nextInterviewQuestion = async () => {
    if (!currentAnswer) return;
    const newHistory = [...interviewHistory, { question: currentQuestion, answer: currentAnswer }];
    setInterviewHistory(newHistory);
    setCurrentAnswer("");
    if (newHistory.length < 5) {
      setIsAiThinking(true);
      try {
        const nextQ = await geminiService.generateInterviewQuestion(newHistory);
        setCurrentQuestion(nextQ);
        setCurrentInterviewIndex(newHistory.length);
      } catch (e) {
        console.error(e);
      } finally {
        setIsAiThinking(false);
      }
    } else { 
      setStep('LIKERT'); 
    }
  };

  const handleLikertChange = (itemId: string, score: number) => {
    setLikertScores(prev => ({ ...prev, [itemId]: score }));
  };

  const submitLikert = () => {
    const updatedProfile = { ...profile, interviewResponses: interviewHistory, likertScores: likertScores, isProfileComplete: true };
    onProfileUpdate(updatedProfile);
    setStep('DASHBOARD');
  };

  const handleFinalSubmit = () => {
    if (!deliveringActivityId || !submissionType) return;
    
    onActivityComplete(deliveringActivityId, {
        submissionType,
        submissionContent: submissionType === 'TEXT' ? submissionText : `Archivo/Multimedia simulado`,
        submissionTimestamp: new Date().toISOString(),
        status: ActivityStatus.COMPLETED
    });

    setDeliveringActivityId(null);
    setSubmissionType(null);
    setSubmissionText("");
  };

  const handleSearch = async () => {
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
  };

  const backButton = (onClick: () => void) => (
    <button 
      onClick={onClick} 
      className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
    >
      <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
         <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
      </div>
      <span className="font-black text-xs uppercase tracking-widest text-black">VOLVER ATRÁS</span>
    </button>
  );

  return (
    <div className="min-h-screen relative">
      {/* Botón Flotante de Ayuda IA */}
      <button
        onClick={() => setShowVoice(true)}
        className="fixed bottom-6 right-6 z-[100] bg-emerald-500 text-white p-5 rounded-full border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:scale-110 hover:-translate-y-1 hover:shadow-[8px_8px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none transition-all group"
        aria-label="Asistente de Orientación IA"
      >
        <span className="text-3xl block group-hover:rotate-12 transition-transform">🤖</span>
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 bg-black text-white text-xs font-black uppercase px-3 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
           ¿Necesitas ayuda?
        </span>
      </button>

      {showVoice && <VoiceAssistant onClose={() => setShowVoice(false)} systemInstruction={currentSystemInstruction} />}
      
      {step === 'WELCOME' && (
        <div className="max-w-xl mx-auto py-12 px-4 animate-slide-up space-y-6">
          <div className="flex justify-start">
              {backButton(onLogout)}
          </div>
          <div className="bg-white p-12 rounded-[60px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] text-center space-y-10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-4 bg-emerald-500"></div>
            
            <div className="w-40 h-40 bg-yellow-400 border-8 border-black rounded-full flex items-center justify-center mx-auto text-7xl shadow-[8px_8px_0px_rgba(0,0,0,1)] rotate-6">👋</div>
            
            <div className="space-y-4">
              <h2 className="text-6xl md:text-7xl font-black text-black uppercase tracking-tighter leading-none italic">¡HOLA!</h2>
              <p className="text-2xl font-bold text-slate-500 leading-snug uppercase max-w-xs mx-auto">
                Bienvenido al Portal de <span className="text-emerald-600">Aprendizaje TAEGEN.</span>
              </p>
            </div>

            <div className="bg-slate-50 border-4 border-black p-8 rounded-[40px] shadow-[10px_10px_0px_rgba(0,0,0,1)] space-y-4">
              <p className="text-[11px] font-black uppercase text-slate-400 tracking-[0.3em] italic">Tu Identidad Anónima</p>
              <button 
                onClick={() => handleCopy(profile.anonymousCode)}
                className="group flex flex-col items-center gap-3 mx-auto focus:outline-none active:scale-95 transition-transform"
              >
                <span className="text-5xl font-mono font-black text-black tracking-widest group-hover:bg-yellow-200 transition-colors p-3 rounded-2xl border-4 border-black select-all">
                  {profile.anonymousCode}
                </span>
                <span className="text-[10px] font-black uppercase text-indigo-500 tracking-tighter animate-pulse">Toca para copiar el código</span>
              </button>
            </div>

            <div className="space-y-6">
              {course?.profileDeadlineDate && (
                <div className={`p-6 rounded-3xl border-4 border-black inline-block ${isExpired ? 'bg-red-100' : 'bg-emerald-50'} shadow-[6px_6px_0px_rgba(0,0,0,1)]`}>
                  <p className="text-[10px] font-black uppercase text-slate-500 mb-1 tracking-widest italic">Tiempo límite para perfil</p>
                  <p className={`text-xl font-black uppercase ${isExpired ? 'text-red-600' : 'text-black'}`}>
                      {isExpired ? 'PLAZO EXPIRADO' : `${course.profileDeadlineDate} • ${course.profileDeadlineTime}`}
                  </p>
                </div>
              )}

              {isExpired ? (
                  <button onClick={handleRequestReset} className="w-full bg-slate-200 text-slate-500 font-black py-8 rounded-[40px] border-4 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] text-2xl uppercase tracking-tighter hover:bg-slate-300 transition-all">
                    NECESITO OTRA CHANCE
                  </button>
              ) : (
                  <button onClick={handleStart} className="w-full bg-emerald-500 text-white font-black py-8 rounded-[40px] border-4 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all text-3xl uppercase tracking-tighter italic">
                    COMENZAR 🚀
                  </button>
              )}
            </div>
          </div>
        </div>
      )}

      {step === 'INTERVIEW' && (
        <div className="max-w-3xl mx-auto py-12 px-4 animate-slide-up space-y-6">
          <div className="flex justify-start">
              {backButton(() => setStep('WELCOME'))}
          </div>
          <div className="flex justify-between items-center mb-10">
            <div className="bg-yellow-400 border-4 border-black px-6 py-2 rounded-2xl text-[11px] font-black uppercase shadow-[6px_6px_0px_rgba(0,0,0,1)]">Asistente IA</div>
            <span className="text-xl font-black text-black uppercase tracking-widest italic">{currentInterviewIndex + 1} de 5</span>
          </div>
          
          <div className="bg-white p-12 md:p-16 rounded-[60px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] space-y-12">
            <h2 className="text-4xl md:text-5xl font-black text-black leading-tight tracking-tighter uppercase italic">
              {isAiThinking ? "LA IA ESTÁ PENSANDO..." : currentQuestion}
            </h2>
            
            <textarea 
              disabled={isAiThinking} 
              className="w-full border-4 border-black rounded-[40px] p-8 text-black font-bold text-xl bg-slate-50 outline-none min-h-[250px] shadow-inner focus:bg-white focus:ring-8 ring-emerald-500/10 transition-all placeholder:text-slate-300" 
              placeholder="Escribe tu respuesta con total libertad..." 
              value={currentAnswer} 
              onChange={(e) => setCurrentAnswer(e.target.value)} 
            />
            
            <button 
              disabled={isAiThinking || !currentAnswer} 
              onClick={nextInterviewQuestion} 
              className="w-full bg-black text-white font-black py-8 rounded-[40px] border-4 border-black shadow-[10px_10px_0px_rgba(0,0,0,0.2)] text-2xl uppercase tracking-widest hover:bg-slate-800 transition-all disabled:opacity-20 active:scale-95 italic"
            >
              {isAiThinking ? "PROCESANDO..." : "SIGUIENTE PREGUNTA"}
            </button>
          </div>
        </div>
      )}

      {step === 'LIKERT' && (
        <div className="max-w-4xl mx-auto py-12 px-4 animate-slide-up space-y-12">
          <div className="flex justify-start">
              {backButton(() => setStep('INTERVIEW'))}
          </div>
          <div className="text-center space-y-4">
            <h2 className="text-6xl font-black text-black uppercase tracking-tighter italic leading-none">TUS <span className="text-blue-600">PREFERENCIAS</span></h2>
            <p className="text-sm font-black text-slate-400 uppercase tracking-widest">¿Qué tanto te identificas con estas frases?</p>
          </div>
          
          <div className="grid gap-10">
            {LIKERT_ITEMS.map((item) => (
              <div key={item.id} className="bg-white p-10 rounded-[50px] border-4 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] space-y-8">
                <p className="text-2xl font-black text-black uppercase leading-tight tracking-tight italic">{item.text}</p>
                <div className="grid grid-cols-5 gap-4">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      onClick={() => handleLikertChange(item.id, score)}
                      className={`h-20 rounded-3xl border-4 border-black font-black text-3xl transition-all flex items-center justify-center ${
                        likertScores[item.id] === score 
                        ? 'bg-emerald-500 text-white translate-y-2 border-b-2 shadow-none' 
                        : 'bg-white text-black hover:bg-emerald-50 shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 active:shadow-none'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between text-[11px] font-black uppercase text-slate-400 tracking-widest px-2 italic">
                  <span>Nada de acuerdo</span>
                  <span>Muy de acuerdo</span>
                </div>
              </div>
            ))}
          </div>
          
          <button 
            onClick={submitLikert}
            disabled={Object.keys(likertScores).length < LIKERT_ITEMS.length}
            className="w-full bg-indigo-600 text-white font-black py-10 rounded-[60px] text-4xl uppercase border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 hover:shadow-none transition-all active:scale-95 italic disabled:opacity-30"
          >
            FINALIZAR MI PERFIL
          </button>
        </div>
      )}

      {step === 'DASHBOARD' && (
        <div className="max-w-6xl mx-auto py-12 px-4 space-y-16 pb-32">
          <div className="flex justify-start">
            {backButton(onLogout)}
          </div>

          {/* Perfil Header */}
          <div className="bg-emerald-500 text-white p-12 rounded-[60px] border-8 border-black shadow-[20px_20px_0px_rgba(0,0,0,1)] flex flex-col md:flex-row justify-between items-center gap-10">
            <div className="space-y-4 text-center md:text-left">
              <h2 className="text-6xl font-black uppercase tracking-tighter leading-none italic">MI PANEL</h2>
              <div className="flex items-center gap-3 justify-center md:justify-start">
                <div className="w-4 h-4 bg-white rounded-full animate-pulse shadow-[0_0_15px_rgba(255,255,255,1)]"></div>
                <p className="text-emerald-100 font-black uppercase text-xs tracking-widest">Aprendizaje personalizado activo</p>
              </div>
            </div>
            <div className="bg-white p-8 rounded-[40px] border-4 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] text-center">
              <span className="text-[10px] font-black uppercase text-slate-400 block mb-2 tracking-widest">TU CÓDIGO TAEGEN</span>
              <button 
                onClick={() => handleCopy(profile.anonymousCode)}
                className="flex items-center gap-4 bg-slate-50 border-2 border-black rounded-2xl px-6 py-3 hover:bg-slate-100 transition-all cursor-pointer active:scale-95"
              >
                <span className="text-4xl font-mono font-black text-black">{profile.anonymousCode}</span>
                <span className="text-2xl">📋</span>
              </button>
            </div>
          </div>

          {/* Buscador Inteligente con Grounding */}
          <div className="bg-white p-10 rounded-[50px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] space-y-8">
            <div className="flex items-center gap-4">
              <div className="w-4 h-10 bg-indigo-500 border-2 border-black rounded-lg"></div>
              <h3 className="text-3xl font-black uppercase tracking-tighter italic">BUSCADOR CON IA (GOOGLE SEARCH)</h3>
            </div>
            <div className="flex gap-4">
              <input 
                type="text" 
                placeholder="¿Qué quieres investigar hoy?" 
                className="flex-1 border-4 border-black rounded-2xl px-6 py-4 font-bold outline-none bg-slate-50 focus:bg-white"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
              />
              <button 
                disabled={isSearching} 
                onClick={handleSearch} 
                className="bg-indigo-600 text-white font-black px-10 py-4 rounded-2xl border-4 border-black shadow-[4px_4px_0px_rgba(0,0,0,1)] active:translate-y-1 transition-all uppercase text-xs italic"
              >
                {isSearching ? 'Buscando...' : 'Investigar'}
              </button>
            </div>

            {searchResults && (
              <div className="bg-slate-50 p-8 rounded-[40px] border-4 border-black animate-slide-up space-y-6">
                <p className="text-lg font-bold italic leading-relaxed">{searchResults.text}</p>
                <div className="space-y-3 pt-4 border-t-2 border-black/10">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 italic">Fuentes verificadas:</p>
                    <div className="flex flex-wrap gap-3">
                      {searchResults.sources.map((s, idx) => (
                        <a key={idx} href={s.uri} target="_blank" rel="noopener noreferrer" className="bg-white border-2 border-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase text-indigo-600 hover:bg-indigo-50 transition-colors">
                            {s.title} 🔗
                        </a>
                      ))}
                    </div>
                </div>
              </div>
            )}
          </div>

          {/* Actividades Grid */}
          <div className="space-y-10">
            <h3 className="text-4xl font-black uppercase tracking-tighter italic border-b-8 border-black pb-4 inline-block">MISIONES ASIGNADAS</h3>
            
            <div className="grid md:grid-cols-2 gap-12">
              {activities.length === 0 ? (
                <div className="col-span-full bg-white p-24 rounded-[60px] border-8 border-dashed border-slate-300 text-center space-y-6">
                  <div className="text-8xl grayscale opacity-30">🎨</div>
                  <p className="text-slate-400 font-black uppercase text-3xl italic tracking-tight">Tu docente está diseñando las misiones...</p>
                  <p className="text-slate-300 font-bold uppercase text-xs tracking-[0.4em]">Vuelve a revisar pronto</p>
                </div>
              ) : (
                activities.map((act) => {
                  const content = JSON.parse(act.content);
                  const isDelivering = deliveringActivityId === act.id;

                  return (
                    <div key={act.id} className="bg-white rounded-[60px] border-8 border-black shadow-[15px_15px_0px_rgba(0,0,0,1)] p-12 flex flex-col justify-between hover:-translate-y-3 transition-all">
                      <div className="space-y-8">
                        <div className="flex justify-between items-center">
                          <span className="bg-yellow-400 text-black font-black text-[11px] px-6 py-2 rounded-full border-4 border-black uppercase tracking-widest shadow-[4px_4px_0px_rgba(0,0,0,1)]">
                            {act.format}
                          </span>
                          <span className={`font-black text-[11px] px-6 py-2 rounded-full border-4 border-black uppercase tracking-widest ${act.status === ActivityStatus.COMPLETED ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-600'}`}>
                            {act.status === ActivityStatus.COMPLETED ? '✓ TERMINADA' : '○ PENDIENTE'}
                          </span>
                        </div>
                        
                        <h3 className="text-4xl font-black text-black uppercase leading-[1.1] tracking-tighter italic underline decoration-yellow-400 decoration-8 underline-offset-4">
                          {content.title}
                        </h3>
                        
                        <p className="text-slate-700 font-bold text-xl leading-relaxed italic">
                          {content.description}
                        </p>
                        
                        <div className="bg-slate-50 p-10 rounded-[50px] border-4 border-black space-y-6 shadow-inner">
                          <p className="text-[11px] font-black text-black uppercase tracking-[0.3em] border-b-2 border-black/10 pb-3 italic">Pasos del desafío:</p>
                          <ul className="space-y-4">
                            {content.steps.map((step: string, i: number) => (
                              <li key={i} className="flex gap-5 text-lg font-bold text-slate-800">
                                <span className="bg-black text-white w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-xl text-xs font-black">0{i+1}</span> 
                                <span className="leading-snug">{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="bg-indigo-50 p-8 rounded-[40px] border-4 border-black border-dashed">
                          <p className="text-indigo-800 font-black italic text-xl leading-tight">
                            "{content.motivationHook}"
                          </p>
                        </div>
                      </div>

                      <div className="mt-12">
                          {act.status !== ActivityStatus.COMPLETED ? (
                              isDelivering ? (
                                  <div className="bg-white p-8 rounded-[50px] border-4 border-black animate-slide-up space-y-8">
                                      {!submissionType ? (
                                          <div className="grid grid-cols-1 gap-4">
                                              <p className="text-center font-black uppercase text-xs tracking-widest text-slate-400">Elige el formato de entrega:</p>
                                              <button onClick={() => setSubmissionType('TEXT')} className="bg-slate-900 text-white p-5 rounded-3xl font-black text-sm uppercase border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 transition-all">📝 Texto / Ensayo</button>
                                              <button onClick={() => setSubmissionType('FILE')} className="bg-blue-600 text-white p-5 rounded-3xl font-black text-sm uppercase border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 transition-all">📎 Archivo (PDF/Doc)</button>
                                              <button onClick={() => setSubmissionType('MEDIA')} className="bg-yellow-400 text-black p-5 rounded-3xl font-black text-sm uppercase border-4 border-black shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:translate-x-1 hover:translate-y-1 transition-all">🎬 Multimedia (Link/Vídeo)</button>
                                              <button onClick={() => setDeliveringActivityId(null)} className="text-[11px] font-black uppercase text-slate-400 pt-4 tracking-widest hover:text-red-500 transition-colors">Cancelar entrega</button>
                                          </div>
                                      ) : (
                                          <div className="space-y-8">
                                              <div className="flex justify-between items-center">
                                                  <h4 className="text-sm font-black uppercase text-black italic">Formato: {submissionType}</h4>
                                                  <button onClick={() => setSubmissionType(null)} className="text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-black transition-colors underline">Cambiar formato</button>
                                              </div>
                                              {submissionType === 'TEXT' ? (
                                                  <textarea 
                                                      className="w-full border-4 border-black rounded-[40px] p-8 text-lg font-bold h-64 bg-slate-50 outline-none focus:bg-white"
                                                      placeholder="Desarrolla tu trabajo aquí..."
                                                      value={submissionText}
                                                      onChange={e => setSubmissionText(e.target.value)}
                                                  />
                                              ) : (
                                                  <div className="border-8 border-dashed border-slate-300 p-16 rounded-[60px] text-center bg-slate-50 hover:border-indigo-400 transition-colors group cursor-pointer">
                                                      <input type="file" className="hidden" id={`file-${act.id}`} onChange={handleFinalSubmit} />
                                                      <label htmlFor={`file-${act.id}`} className="cursor-pointer block">
                                                          <span className="text-6xl block mb-4 group-hover:scale-110 transition-transform">📂</span>
                                                          <span className="text-xs font-black uppercase text-indigo-600 tracking-[0.2em] group-hover:text-black">SELECCIONAR ARCHIVO</span>
                                                      </label>
                                                  </div>
                                              )}
                                              {submissionType === 'TEXT' && (
                                                  <button onClick={handleFinalSubmit} className="w-full bg-emerald-500 text-white py-8 rounded-[40px] font-black text-xl uppercase border-4 border-black shadow-[10px_10px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all">ENTREGAR AHORA</button>
                                              )}
                                          </div>
                                      )}
                                  </div>
                              ) : (
                                  <button 
                                      onClick={() => setDeliveringActivityId(act.id)}
                                      className="w-full py-10 rounded-[45px] font-black text-2xl uppercase border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] bg-emerald-500 text-white hover:bg-emerald-600 hover:shadow-none hover:translate-x-2 hover:translate-y-2 transition-all tracking-widest italic"
                                  >
                                    COMPLETAR MISIÓN
                                  </button>
                              )
                          ) : (
                              <div className="p-8 bg-emerald-50 rounded-[50px] border-4 border-emerald-500 text-center shadow-[8px_8px_0px_rgba(16,185,129,0.2)]">
                                   <div className="text-4xl mb-2">🎉</div>
                                   <p className="text-xl font-black text-emerald-800 uppercase tracking-tighter italic">Misión Completada</p>
                                   <p className="text-[10px] font-bold text-emerald-600 mt-2 uppercase tracking-widest opacity-60">
                                      {new Date(act.submissionTimestamp || "").toLocaleDateString()} • {new Date(act.submissionTimestamp || "").toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                   </p>
                              </div>
                          )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDashboard;
