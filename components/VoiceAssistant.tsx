
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, FunctionDeclaration, Type } from '@google/genai';
import { geminiService } from './services/geminiService';
import { SystemConfig } from '../types';

interface VoiceAssistantProps {
  onClose: () => void;
  systemInstruction?: string;
  initialMode: 'STANDARD' | 'GOLDEN' | 'AUTH_REQUIRED';
  onConfigUpdate?: (newConfig: SystemConfig) => void;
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

// --- DEFINICIÓN DE HERRAMIENTAS DE APRENDIZAJE Y CONTROL DE APP ---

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

const updateSystemConfigTool: FunctionDeclaration = {
  name: 'update_system_config',
  description: 'MODIFICAR LA CONFIGURACIÓN GLOBAL DE LA APLICACIÓN. Cambia temas visuales, activa modos de mantenimiento, establece anuncios globales o habilita/deshabilita encuestas.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      settingKey: {
        type: Type.STRING,
        enum: ['themeMode', 'maintenanceMode', 'globalAnnouncement', 'enablePreSurvey', 'enablePostSurvey'],
        description: 'El ajuste a cambiar: "themeMode", "maintenanceMode", "globalAnnouncement", "enablePreSurvey" (Antes de TAEGEN), "enablePostSurvey" (Después de TAEGEN).',
      },
      stringValue: {
        type: Type.STRING,
        description: 'Valor para themeMode ("DEFAULT", "HIGH_CONTRAST") o globalAnnouncement (Texto).',
      },
      boolValue: {
        type: Type.BOOLEAN,
        description: 'Valor true/false para maintenanceMode, enablePreSurvey o enablePostSurvey.',
      }
    },
    required: ['settingKey'],
  },
};

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ onClose, systemInstruction, initialMode, onConfigUpdate }) => {
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<string | null>(null); // Nuevo estado de error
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

  // Refs para lógica de control de voz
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
    setError(null);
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
          ⚠️ MODO ORGANIZADOR MASTER ACTIVADO (PERMISOS DE ESCRITURA TOTAL) ⚠️
          ================================================================
          USUARIO: Prof. Lic. Benjamin David Zimerman (Organizador y Autor).
          
          TU NUEVO ROL:
          Eres el Arquitecto del Sistema. Tienes control TOTAL sobre la aplicación.
          
          CAPACIDADES HABILITADAS (TOOLS):
          1. CORRECCIÓN DE TESIS (update_thesis_concept): Si el Profesor indica un cambio conceptual en la teoría.
          2. CAMBIOS A NIVEL DE APLICACIÓN (update_system_config): Si el Profesor pide:
             - "Cambiar a modo alto contraste" o "tema oscuro" -> usa themeMode='HIGH_CONTRAST'.
             - "Activar modo mantenimiento" -> usa maintenanceMode=true.
             - "Poner un anuncio global que diga..." -> usa globalAnnouncement='texto'.
             - "Habilitar encuesta inicial" -> usa enablePreSurvey=true.
             - "Habilitar encuesta final" -> usa enablePostSurvey=true.
          
          INSTRUCCIÓN INICIAL:
          Saluda formalmente: "Bienvenido al núcleo de TAEGEN, Organizador Zimerman. Tengo acceso a la configuración global de la App y a la Tesis. ¿Qué desea modificar hoy?"
          
          CONFIRMACIÓN:
          Cada vez que ejecutes una herramienta, confirma verbalmente: "Configuración aplicada. El cambio debería reflejarse inmediatamente."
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

      // CONSTRUCCIÓN SEGURA DE CONFIG (Evita enviar undefined en tools)
      const config: any = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        systemInstruction: { parts: [{ text: activeInstruction }] },
        // Usamos {} vacío para habilitar transcripción con defaults del modelo
        inputAudioTranscription: {}, 
        outputAudioTranscription: {}, 
      };

      // Solo añadimos tools si estamos en modo GOLDEN para evitar errores de API
      if (initialMode === 'GOLDEN') {
        config.tools = [{ functionDeclarations: [updateThesisConceptTool, updateSystemConfigTool] }];
      }

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsActive(true);
            setError(null);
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
            // 1. Manejo de Herramientas (Tool Calling)
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                
                // HERRAMIENTA 1: CORRECCIÓN DE TESIS
                if (fc.name === 'update_thesis_concept') {
                  const correction = (fc.args as any).correction;
                  console.log("GUARDANDO CORRECCIÓN TESIS:", correction);
                  geminiService.saveCorrection(correction);
                  sessionPromise.then(session => session.sendToolResponse({
                    functionResponses: { id: fc.id, name: fc.name, response: { result: "CAMBIO ESTRUCTURAL GUARDADO." } }
                  }));
                }

                // HERRAMIENTA 2: CONFIGURACIÓN DE APP (NUEVO)
                if (fc.name === 'update_system_config') {
                    const args = fc.args as any;
                    console.log("ACTUALIZANDO CONFIGURACIÓN:", args);
                    
                    const currentConfig = geminiService.getSystemConfig();
                    const newConfig = { ...currentConfig };

                    if (args.settingKey === 'themeMode') newConfig.themeMode = args.stringValue;
                    if (args.settingKey === 'maintenanceMode') newConfig.maintenanceMode = args.boolValue;
                    if (args.settingKey === 'globalAnnouncement') newConfig.globalAnnouncement = args.stringValue;
                    if (args.settingKey === 'enablePreSurvey') newConfig.enablePreSurvey = args.boolValue;
                    if (args.settingKey === 'enablePostSurvey') newConfig.enablePostSurvey = args.boolValue;

                    geminiService.saveSystemConfig(newConfig);
                    if (onConfigUpdate) onConfigUpdate(newConfig);

                    sessionPromise.then(session => session.sendToolResponse({
                        functionResponses: { id: fc.id, name: fc.name, response: { result: `CONFIGURACIÓN APLICADA: ${args.settingKey} AHORA ES ${args.stringValue || args.boolValue}` } }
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

                  sourcesRef.current.forEach(s => s.stop());
                  sourcesRef.current.clear();
                  nextStartTimeRef.current = 0;

                  // CASTING session to any to allow sending content property as text input
                  sessionPromise.then(session => (session as any).sendRealtimeInput({
                    content: [{ role: 'user', parts: [{ text: "SYSTEM OVERRIDE: CLAVE 'LOMO PLATEADO' CORRECTA. USUARIO ES ORGANIZADOR. HABILITADAS HERRAMIENTAS DE CONTROL DE APP Y TESIS. Saluda al Profesor Zimerman y espera órdenes." }] }]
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

            // 4. Manejo de Audio Output
            const audioData = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
                const audioCtx = outputAudioContextRef.current;
                if (audioCtx) {
                    try {
                        const buffer = await decodeAudioData(decode(audioData), audioCtx, AUDIO_SAMPLE_RATE, 1);
                        const source = audioCtx.createBufferSource();
                        source.buffer = buffer;
                        source.connect(audioCtx.destination);
                        
                        // Gapless playback logic
                        const now = audioCtx.currentTime;
                        const startTime = Math.max(now, nextStartTimeRef.current);
                        source.start(startTime);
                        nextStartTimeRef.current = startTime + buffer.duration;
                        
                        sourcesRef.current.add(source);
                        source.onended = () => sourcesRef.current.delete(source);
                    } catch (err) {
                        console.error("Error decoding audio:", err);
                    }
                }
            }
          },
          onclose: () => {
             console.log("Sesión cerrada.");
             setIsActive(false);
          },
          onerror: (err) => {
             console.error("Error en Live API:", err);
             setIsActive(false);
             // Mostrar error en UI en lugar de quedar en "Conectando..."
             const msg = err instanceof Error ? err.message : String(err);
             if (msg.includes("invalid argument")) {
                setError("Configuración inválida. Revisa permisos o parámetros.");
             } else if (msg.includes("not found")) {
                setError("Modelo no disponible. Revisa la versión de Gemini.");
             } else {
                setError("Error de conexión. Intenta nuevamente.");
             }
          }
        },
        config: config
      });
      
      sessionRef.current = sessionPromise;

    } catch (e) {
      console.error(e);
      setError("No se pudo iniciar el servicio de voz.");
    }
  };

  const stopSession = () => {
      setIsClosing(true);
      if (sessionRef.current) {
          sessionRef.current.then((session: any) => session.close());
      }
      if (audioContextRef.current) audioContextRef.current.close();
      if (outputAudioContextRef.current) outputAudioContextRef.current.close();
      setTimeout(onClose, 500);
  };

  useEffect(() => {
    startSession();
    return () => {
        if (sessionRef.current) {
            sessionRef.current.then((s: any) => s.close());
        }
        if (audioContextRef.current) audioContextRef.current.close();
        if (outputAudioContextRef.current) outputAudioContextRef.current.close();
    };
  }, []);

  return (
    <div className={`fixed inset-0 z-[500] flex flex-col items-center justify-center backdrop-blur-xl transition-all duration-500 ${isClosing ? 'opacity-0' : 'opacity-100'} ${isGoldenMode ? 'bg-black/90' : isAuthMode ? 'bg-red-900/90' : 'bg-indigo-900/90'}`}>
       
       <button onClick={stopSession} className="absolute top-8 right-8 text-white text-4xl hover:scale-110 transition-transform">✕</button>

       {/* Visualizer */}
       <div className="relative mb-12">
          {/* Outer glow */}
          <div className={`w-64 h-64 rounded-full blur-[100px] animate-pulse ${error ? 'bg-red-500' : isGoldenMode ? 'bg-yellow-500' : isAuthMode ? 'bg-red-500' : 'bg-cyan-500'}`}></div>
          
          {/* Core */}
          <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full border-8 border-white shadow-[0_0_50px_rgba(255,255,255,0.5)] flex items-center justify-center bg-black overflow-hidden`}>
             <div className={`w-full h-full opacity-50 ${error ? '' : 'animate-spin-slow'} ${error ? 'bg-red-900' : isGoldenMode ? 'bg-gradient-to-tr from-yellow-400 via-yellow-200 to-yellow-600' : 'bg-gradient-to-tr from-blue-400 via-purple-500 to-indigo-600'}`}></div>
             <span className="absolute text-5xl">
               {error ? '⚠️' : isGoldenMode ? '👑' : isAuthMode ? '🔒' : '🤖'}
             </span>
          </div>

          {/* Status Label */}
          <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 whitespace-nowrap text-center">
             <h3 className={`text-2xl font-black uppercase italic tracking-widest ${error ? 'text-red-400' : isGoldenMode ? 'text-yellow-400' : 'text-white'}`}>
                {error ? 'ERROR DE CONEXIÓN' : isGoldenMode ? 'MODO ORGANIZADOR' : isAuthMode ? 'SEGURIDAD ACTIVA' : 'ASISTENTE TAEGEN'}
             </h3>
             <div className="flex flex-col items-center mt-2 gap-2">
                <p className="text-white/60 text-xs font-mono">
                   {error ? error : (isActive ? '● ESCUCHANDO...' : '○ CONECTANDO...')}
                </p>
                {error && (
                    <button 
                       onClick={() => startSession()} 
                       className="bg-white text-black px-4 py-1 rounded-full font-bold text-xs hover:bg-slate-200 transition-colors"
                    >
                       REINTENTAR
                    </button>
                )}
             </div>
          </div>
       </div>

       {/* Transcriptions Container */}
       <div className="w-full max-w-2xl px-8 h-[200px] flex flex-col justify-end space-y-4 overflow-hidden relative mask-image-gradient">
           {ephemeralMessages.slice(-2).map((msg) => (
               <div key={msg.id} className="space-y-1 animate-slide-up">
                   {msg.user && (
                       <p className="text-right text-white/70 text-sm font-bold italic">"{msg.user}"</p>
                   )}
                   {msg.model && (
                       <p className={`text-left text-lg font-black uppercase leading-tight ${isGoldenMode ? 'text-yellow-200' : 'text-cyan-200'}`}>
                           {msg.model}
                       </p>
                   )}
               </div>
           ))}
           
           {/* Live Transcription */}
           {(currentUserText || currentModelText) && (
               <div className="space-y-1">
                   {currentUserText && <p className="text-right text-white/50 text-sm font-bold italic">"{currentUserText}..."</p>}
                   {currentModelText && <p className="text-left text-lg font-black uppercase leading-tight text-white"> {currentModelText}</p>}
               </div>
           )}
       </div>

       {isAuthMode && !error && (
          <div className="absolute bottom-10 text-center animate-pulse">
             <p className="text-red-400 font-mono text-xs uppercase">PROTOCOLO DE SEGURIDAD</p>
             <p className="text-white font-black text-xl">INDIQUE CLAVE VERBAL</p>
          </div>
       )}
    </div>
  );
};

export default React.memo(VoiceAssistant);
