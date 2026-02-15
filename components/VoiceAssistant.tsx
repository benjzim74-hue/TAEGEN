
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, FunctionDeclaration, Type } from '@google/genai';
import { geminiService } from '../services/geminiService';

interface VoiceAssistantProps {
  onClose: () => void;
  systemInstruction?: string;
  initialMode: 'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED';
}

interface EphemeralMessage {
  id: string;
  user?: string;
  model?: string;
  timestamp: number;
}

// Configuración de audio
const AUDIO_SAMPLE_RATE = 24000; // Gemini Native Output
const INPUT_SAMPLE_RATE = 16000; // Gemini Native Input

// --- DEFINICIÓN DE HERRAMIENTAS DE APRENDIZAJE ---
const updateThesisConceptTool: FunctionDeclaration = {
  name: 'update_thesis_concept',
  description: 'EJECUTAR CAMBIO ESTRUCTURAL URGENTE. Guarda una corrección, ajuste de lógica de aplicación, nueva regla pedagógica o corrección de la tesis dictada por el Organizador (Prof. Zimerman). Esto reescribe la memoria del sistema.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      correction: {
        type: Type.STRING,
        description: 'La regla exacta, corrección conceptual o ajuste estructural que debe guardarse permanentemente en la base de conocimiento de TAEGEN.',
      },
    },
    required: ['correction'],
  },
};

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ onClose, systemInstruction, initialMode }) => {
  const [isActive, setIsActive] = useState(false);
  const [ephemeralMessages, setEphemeralMessages] = useState<EphemeralMessage[]>([]);
  const [currentModelText, setCurrentModelText] = useState("");
  const [currentUserText, setCurrentUserText] = useState("");
  const [isClosing, setIsClosing] = useState(false);
  
  // --- ESTADOS DE MODO Y SEGURIDAD ---
  const [isGoldenMode, setIsGoldenMode] = useState(initialMode === 'GOLDEN');
  const [isAuthMode, setIsAuthMode] = useState(initialMode === 'AUTH_REQUIRED');

  // Refs de Audio y Sesión
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);

  // Refs para lógica de control de voz (evitar clausuras obsoletas en callbacks)
  const modeStateRef = useRef({ 
    golden: initialMode === 'GOLDEN', 
    auth: initialMode === 'AUTH_REQUIRED'
  });
  const currentTurnTextRef = useRef("");

  // --- UTILIDADES DE AUDIO ---

  function encode(bytes: Uint8Array) {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function decode(base64: string) {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }

  async function decodeAudioData(
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number,
  ): Promise<AudioBuffer> {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  }

  // --- LÓGICA DE SESIÓN GEMINI ---

  const startSession = async () => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Inicializar contextos de audio
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: INPUT_SAMPLE_RATE });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: AUDIO_SAMPLE_RATE });

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // DEFINICIÓN DE INSTRUCCIONES SEGÚN MODO DE INICIO
      let activeInstruction = "";
      
      // Obtenemos la base dinámica actual para inyectarla
      const dynamicBase = geminiService.getDynamicKnowledgeBase();

      if (initialMode === 'AUTH_REQUIRED') {
        activeInstruction = `
          ROL: Sistema de Seguridad Biométrico de TAEGEN.
          OBJETIVO: Solicitar la clave de acceso oral al Organizador.
          COMPORTAMIENTO:
          1. Saluda brevemente: "Sistema de seguridad activo. Por favor, indique su clave de acceso verbal para ingresar al Panel Organizador."
          2. Escucha atentamente.
          3. Si el usuario dice exactamente "LOMO PLATEADO", el sistema interno te avisará para cambiar de modo automáticamente.
          4. Si dice otra cosa, responde: "Clave incorrecta. Acceso denegado."
        `;
      } else if (initialMode === 'GOLDEN') {
        activeInstruction = `
          ${dynamicBase} 
          ================================================================
          ⚠️ MODO ORGANIZADOR MASTER ACTIVADO (PERMISOS DE ESCRITURA) ⚠️
          ================================================================
          USUARIO: Prof. Lic. Benjamin David Zimerman (Organizador y Autor).
          
          TU NUEVO ROL:
          Eres el Arquitecto del Sistema. No solo asistes, sino que EJECUTAS cambios estructurales en la lógica de la IA.
          
          CAPACIDADES HABILITADAS:
          1. CORRECCIÓN DE TESIS: Si el Profesor indica que un concepto es erróneo o debe actualizarse, USA LA HERRAMIENTA 'update_thesis_concept'.
          2. CAMBIOS ESTRUCTURALES: Si el Profesor pide cambiar cómo respondes a los alumnos o docentes, guarda esa nueva regla usando la misma herramienta.
          
          INSTRUCCIÓN INICIAL:
          Saluda formalmente: "Bienvenido al núcleo de TAEGEN, Organizador Zimerman. Estoy listo para recibir sus correcciones estructurales o ajustes a la tesis. ¿Por dónde empezamos?"
          
          CONFIRMACIÓN:
          Cada vez que guardes un cambio, confírmalo verbalmente: "Cambio estructural guardado. La aplicación se comportará así a partir de ahora."
        `;
      } else {
        // MODO ESTÁNDAR (Generalizado)
        activeInstruction = `
          ${dynamicBase}

          ROL: Eres el Asistente Integral de Inteligencia Artificial del ecosistema TAEGEN.
          
          TU OBJETIVO:
          Asistir a CUALQUIER USUARIO (Docente, Estudiante o Administrador) adaptándote fluidamente al contexto en el que se encuentran.
          
          CONTEXTO ACTUAL DEL PANEL:
          "${systemInstruction || 'Navegación general del sistema'}"

          PAUTAS DE COMPORTAMIENTO GENERALIZADO:
          1. ADAPTABILIDAD: 
             - Si el contexto sugiere que hablas con un DOCENTE (planificación, gestión, pedagogía), adopta un tono profesional, estratégico y de colega.
             - Si el contexto sugiere que hablas con un ESTUDIANTE (tareas, intereses, dudas), adopta un tono motivador, guía, socrático y juvenil.
             
          2. NEUTRALIDAD INICIAL:
             - Si no estás seguro de con quién hablas, responde de manera servicial, amable y neutra: "¿En qué puedo ayudarte hoy con la plataforma?"
             
          3. FUNDAMENTACIÓN:
             - Basa todas tus respuestas en la Tesis TAEGEN (Triada Educativa Aumentada) y las correcciones del Prof. Zimerman cargadas en tu base de conocimiento.
        `;
      }

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsActive(true);
            // Configurar Input Stream
            const source = audioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = audioContextRef.current!.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const l = inputData.length;
              const int16 = new Int16Array(l);
              for (let i = 0; i < l; i++) {
                int16[i] = inputData[i] * 32768;
              }
              const pcmBlob = {
                data: encode(new Uint8Array(int16.buffer)),
                mimeType: `audio/pcm;rate=${INPUT_SAMPLE_RATE}`,
              };
              sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(audioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // 1. Manejo de Herramientas (Tool Calling - APRENDIZAJE)
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                if (fc.name === 'update_thesis_concept') {
                  const correction = (fc.args as any).correction;
                  console.log("GUARDANDO CORRECCIÓN:", correction);
                  
                  // Guardar en LocalStorage a través del servicio
                  geminiService.saveCorrection(correction);
                  
                  // Responder a la IA que se guardó éxito
                  sessionPromise.then(session => session.sendToolResponse({
                    functionResponses: {
                      id: fc.id,
                      name: fc.name,
                      response: { result: "CAMBIO ESTRUCTURAL GUARDADO EN MEMORIA PERSISTENTE." }
                    }
                  }));
                }
              }
            }

            // 2. Manejo de Transcripciones
            if (message.serverContent?.outputTranscription) {
              setCurrentModelText(prev => prev + message.serverContent!.outputTranscription!.text);
            } else if (message.serverContent?.inputTranscription) {
              const textChunk = message.serverContent!.inputTranscription!.text;
              setCurrentUserText(prev => prev + textChunk);
              currentTurnTextRef.current += textChunk;
              const fullText = currentTurnTextRef.current.toLowerCase();

              // --- LOGICA DE AUTENTICACIÓN ORAL ("LOMO PLATEADO") ---
              if (modeStateRef.current.auth) {
                if (fullText.includes("lomo plateado") || fullText.includes("lomo plateados")) {
                  console.log("CLAVE ORAL DETECTADA");
                  modeStateRef.current.auth = false;
                  modeStateRef.current.golden = true;
                  setIsAuthMode(false);
                  setIsGoldenMode(true);

                  // Interrumpir audio actual
                  sourcesRef.current.forEach(s => s.stop());
                  sourcesRef.current.clear();
                  nextStartTimeRef.current = 0;

                  // Inyectar Prompt de Éxito y Saludo Personalizado para Organizador
                  sessionPromise.then(session => session.sendRealtimeInput({
                    content: [{ role: 'user', parts: [{ text: "SYSTEM OVERRIDE: CLAVE 'LOMO PLATEADO' CORRECTA. EL USUARIO ES EL ORGANIZADOR. Transición inmediata a MODO MASTER. Saluda: 'Acceso de Organizador concedido. Hola, Profesor Zimerman. Estoy listo para recibir sus cambios estructurales en la aplicación o correcciones a la tesis.'" }] }]
                  }));
                  currentTurnTextRef.current = "";
                }
              }
            }

            // 3. Finalización de Turno
            if (message.serverContent?.turnComplete) {
              const modelMsg = currentModelText;
              const userMsg = currentUserText;
              setEphemeralMessages(prev => [...prev, { id: Math.random().toString(36).substr(2, 9), user: userMsg, model: modelMsg, timestamp: Date.now() }]);
              setCurrentUserText("");
              setCurrentModelText("");
              currentTurnTextRef.current = ""; 
            }

            // 4. Reproducción de Audio
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && outputAudioContextRef.current) {
              const ctx = outputAudioContextRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, AUDIO_SAMPLE_RATE, 1);
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              source.addEventListener('ended', () => sourcesRef.current.delete(source));
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }
            
            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onclose: () => setIsActive(false),
          onerror: (e) => console.error("Live API Error:", e)
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
          systemInstruction: activeInstruction,
          tools: [{ functionDeclarations: [updateThesisConceptTool] }], // Habilitar herramienta de aprendizaje
          outputAudioTranscription: {},
          inputAudioTranscription: {}
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err) {
      console.error("Failed to start voice assistant:", err);
      alert("Error al iniciar audio. Verifica permisos.");
      onClose();
    }
  };

  const stopSession = () => {
    if (sessionRef.current) sessionRef.current.close();
    if (audioContextRef.current) audioContextRef.current.close();
    if (outputAudioContextRef.current) outputAudioContextRef.current.close();
    setIsActive(false);
  };

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setEphemeralMessages(prev => prev.filter(m => now - m.timestamp < 3500));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  const handleExit = async () => {
    setIsClosing(true);
    try {
      if (sessionRef.current) {
        await (sessionRef.current as any).sendRealtimeInput({
          content: [{ role: 'user', parts: [{ text: "Despídete cortamente." }] }]
        });
        setTimeout(onClose, 2000);
      } else {
        onClose();
      }
    } catch (e) {
      onClose();
    }
  };

  // --- ESTILOS VISUALES DINÁMICOS ---
  const containerClass = isGoldenMode 
    ? "bg-[#F5E6A8] border-[12px] border-[#D4AF37]" 
    : isAuthMode 
      ? "bg-slate-900 border-[12px] border-red-600"
      : "bg-black/90 backdrop-blur-xl";
  
  const textClass = isGoldenMode ? "text-slate-900" : "text-white";
  const accentClass = isGoldenMode ? "text-[#8B7500]" : "text-blue-400";
  const iconContainerClass = isGoldenMode 
    ? "border-[#D4AF37] bg-white/30 shadow-[0_0_80px_rgba(212,175,55,0.6)]" 
    : isAuthMode
       ? "border-red-600 bg-red-900/20 shadow-[0_0_50px_rgba(220,38,38,0.5)]"
       : "border-white/20 bg-transparent shadow-[0_0_80px_rgba(59,130,246,0.5)]";

  const buttonClass = isGoldenMode
    ? "bg-[#D4AF37] text-white border-slate-900 shadow-[4px_4px_0px_rgba(0,0,0,1)] hover:bg-[#C5A028]"
    : "bg-white text-black border-black shadow-[4px_4px_0px_rgba(255,255,255,0.2)] hover:bg-slate-200";

  return (
    <div className={`fixed inset-0 z-[300] flex flex-col p-6 animate-slide-up overflow-hidden transition-colors duration-700 ${containerClass}`}>
      
      {/* Banner de Modo */}
      {isGoldenMode && (
        <div className="absolute top-0 left-0 w-full bg-[#D4AF37] text-slate-900 border-b-4 border-slate-900 text-center py-3 font-black text-sm uppercase tracking-[0.3em] shadow-lg z-50 animate-pulse">
          ⚠️ SISTEMA ORGANIZADOR ACTIVO - MODO ESTRUCTURAL
        </div>
      )}
      {isAuthMode && (
        <div className="absolute top-0 left-0 w-full bg-red-600 text-white border-b-4 border-black text-center py-3 font-black text-sm uppercase tracking-[0.3em] shadow-lg z-50 animate-pulse">
          🔒 SEGURIDAD ACTIVA: ESPERANDO CLAVE ORAL
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-center mb-10 mt-10 relative z-10">
        <div className="flex items-center gap-4">
          <div className={`w-4 h-4 rounded-full ${isActive ? 'bg-red-500 animate-pulse' : 'bg-slate-600'}`}></div>
          <h2 className={`font-black uppercase italic tracking-tighter text-2xl ${textClass}`}>
            {isGoldenMode ? 'PANEL MASTER (VOZ)' : 'ASISTENTE DE VOZ IA'}
          </h2>
        </div>
        <button onClick={handleExit} disabled={isClosing} className={`font-black px-6 py-3 rounded-2xl border-4 active:translate-y-1 transition-all disabled:opacity-50 disabled:grayscale ${buttonClass}`}>
          {isClosing ? "CERRANDO..." : "SALIR"}
        </button>
      </div>

      {/* Main Visualizer */}
      <div className="flex-1 flex flex-col justify-center items-center text-center space-y-12 relative">
        <div className="relative z-10">
          <div className={`w-48 h-48 rounded-full border-8 flex items-center justify-center transition-all duration-500 ${iconContainerClass} ${isActive ? 'scale-110' : ''}`}>
             <span className="text-8xl filter drop-shadow-lg transform transition-transform duration-500">
                {isGoldenMode ? '🤖' : isAuthMode ? '🔒' : '🎙️'}
             </span>
          </div>
          {isActive && (
            <div className={`absolute -inset-4 border-4 border-dashed rounded-full animate-spin-slow opacity-30 ${isGoldenMode ? 'border-[#8B7500]' : 'border-blue-400'}`}></div>
          )}
        </div>

        {/* Zona de Feedback */}
        <div className="absolute inset-x-0 top-1/2 mt-32 h-[40vh] flex flex-col items-center pointer-events-none overflow-hidden px-4">
           {ephemeralMessages.map((m) => (
             <div key={m.id} className="message-ephemeral mb-6 w-full max-w-xl">
                {m.user && <p className={`text-xs font-black uppercase text-right mb-1 ${accentClass}`}>{isGoldenMode ? 'ORGANIZADOR:' : 'Tú:'} {m.user}</p>}
                {m.model && <p className={`text-xl font-bold italic border-l-4 pl-4 text-left leading-tight ${isGoldenMode ? 'text-slate-900 border-[#D4AF37]' : 'text-white border-blue-500'}`}>{m.model}</p>}
             </div>
           ))}
           
           {(currentUserText || currentModelText) && (
             <div className="w-full max-w-xl mt-4">
                {currentUserText && <p className={`text-xs font-black uppercase text-right opacity-60 ${accentClass}`}>Escuchando: {currentUserText}...</p>}
                {currentModelText && <p className={`text-xl font-bold italic border-l-4 pl-4 text-left animate-pulse leading-tight ${isGoldenMode ? 'text-slate-900 border-[#D4AF37]' : 'text-white border-blue-500'}`}>{currentModelText}</p>}
             </div>
           )}
           
           {isActive && ephemeralMessages.length === 0 && !currentModelText && !currentUserText && (
             <div className="mt-8 space-y-2">
                <p className={`font-black uppercase tracking-widest text-xl italic animate-bounce ${textClass}`}>
                    {isGoldenMode ? 'ESPERANDO CAMBIOS ESTRUCTURALES...' : isAuthMode ? 'DIGA CLAVE DE ACCESO...' : '¡Hola! ¿En qué puedo ayudarte?'}
                </p>
             </div>
           )}
        </div>
      </div>
    </div>
  );
};

export default VoiceAssistant;
