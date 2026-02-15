
import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

interface VoiceAssistantProps {
  onClose: () => void;
  systemInstruction?: string;
}

interface EphemeralMessage {
  id: string;
  user?: string;
  model?: string;
  timestamp: number;
}

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ onClose, systemInstruction }) => {
  const [isActive, setIsActive] = useState(false);
  const [ephemeralMessages, setEphemeralMessages] = useState<EphemeralMessage[]>([]);
  const [currentModelText, setCurrentModelText] = useState("");
  const [currentUserText, setCurrentUserText] = useState("");
  const [isClosing, setIsClosing] = useState(false);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const sessionRef = useRef<any>(null);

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

  const startSession = async () => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsActive(true);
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
                mimeType: 'audio/pcm;rate=16000',
              };
              sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(audioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.outputTranscription) {
              setCurrentModelText(prev => prev + message.serverContent!.outputTranscription!.text);
            } else if (message.serverContent?.inputTranscription) {
              setCurrentUserText(prev => prev + message.serverContent!.inputTranscription!.text);
            }

            if (message.serverContent?.turnComplete) {
              const modelMsg = currentModelText;
              const userMsg = currentUserText;
              
              setEphemeralMessages(prev => [
                ...prev, 
                { 
                  id: Math.random().toString(36).substr(2, 9), 
                  user: userMsg, 
                  model: modelMsg, 
                  timestamp: Date.now() 
                }
              ]);
              
              setCurrentUserText("");
              setCurrentModelText("");
            }

            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && outputAudioContextRef.current) {
              const ctx = outputAudioContextRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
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
          systemInstruction: systemInstruction || "Eres un asistente educativo de TAEGEN. Ayuda al estudiante o docente con calidez y claridad.",
          outputAudioTranscription: {},
          inputAudioTranscription: {}
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err) {
      console.error("Failed to start voice assistant:", err);
      alert("No se pudo iniciar el asistente de voz. Verifica los permisos de micrófono.");
    }
  };

  const stopSession = () => {
    if (sessionRef.current) {
      sessionRef.current.close();
    }
    if (audioContextRef.current) audioContextRef.current.close();
    if (outputAudioContextRef.current) outputAudioContextRef.current.close();
    setIsActive(false);
  };

  useEffect(() => {
    startSession();
    return () => stopSession();
  }, []);

  // Cleanup effect to remove old ephemeral messages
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
        // Solicitamos a la IA que se despida usando inyección de texto
        await (sessionRef.current as any).sendRealtimeInput({
          content: [{ role: 'user', parts: [{ text: "Despídete diciendo amablemente 'Hasta luego'." }] }]
        });
        
        // Esperamos 2.5 segundos para que llegue el audio de despedida y se reproduzca
        setTimeout(() => {
          onClose();
        }, 2500);
      } else {
        onClose();
      }
    } catch (e) {
      console.warn("No se pudo procesar la despedida:", e);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[300] bg-black/90 backdrop-blur-xl flex flex-col p-6 animate-slide-up overflow-hidden">
      <div className="flex justify-between items-center mb-10">
        <div className="flex items-center gap-4">
          <div className={`w-4 h-4 rounded-full ${isActive ? 'bg-red-500 animate-pulse' : 'bg-slate-600'}`}></div>
          <h2 className="text-white font-black uppercase italic tracking-tighter text-2xl">ASISTENTE DE VOZ IA</h2>
        </div>
        <button 
          onClick={handleExit} 
          disabled={isClosing}
          className="bg-white text-black font-black px-6 py-3 rounded-2xl border-4 border-black shadow-[4px_4px_0px_rgba(255,255,255,0.2)] active:translate-y-1 transition-all disabled:opacity-50 disabled:bg-slate-300"
        >
          {isClosing ? "CERRANDO..." : "SALIR DE LA IA"}
        </button>
      </div>

      <div className="flex-1 flex flex-col justify-center items-center text-center space-y-12 relative">
        <div className="relative z-10">
          <div className={`w-48 h-48 rounded-full border-8 border-white/20 flex items-center justify-center transition-all duration-500 ${isActive ? 'scale-110 border-blue-500 shadow-[0_0_80px_rgba(59,130,246,0.5)]' : ''}`}>
             <span className="text-7xl">🎙️</span>
          </div>
          {isActive && (
            <div className="absolute -inset-4 border-4 border-dashed border-blue-400 rounded-full animate-spin-slow opacity-30"></div>
          )}
        </div>

        {/* Zona de Transcripción Efímera */}
        <div className="absolute inset-x-0 top-1/2 mt-32 h-[40vh] flex flex-col items-center pointer-events-none overflow-hidden px-4">
           {ephemeralMessages.map((m) => (
             <div key={m.id} className="message-ephemeral mb-6 w-full max-w-xl">
                {m.user && (
                  <p className="text-blue-400 text-xs font-black uppercase text-right mb-1">Tú: {m.user}</p>
                )}
                {m.model && (
                  <p className="text-white text-xl font-bold italic border-l-4 border-blue-500 pl-4 text-left leading-tight">
                    {m.model}
                  </p>
                )}
             </div>
           ))}
           
           {/* Texto actual mientras se genera */}
           {(currentUserText || currentModelText) && (
             <div className="w-full max-w-xl mt-4">
                {currentUserText && (
                  <p className="text-blue-400 text-xs font-black uppercase text-right opacity-60">Escuchando: {currentUserText}...</p>
                )}
                {currentModelText && (
                  <p className="text-white text-xl font-bold italic border-l-4 border-blue-500 pl-4 text-left animate-pulse leading-tight">
                    {currentModelText}
                  </p>
                )}
             </div>
           )}
           
           {!isActive && <p className="text-white/40 font-black uppercase tracking-widest text-sm italic mt-8">Conectando con el cerebro IA...</p>}
           {isActive && ephemeralMessages.length === 0 && !currentModelText && !currentUserText && (
             <p className="text-white font-black uppercase tracking-widest text-xl italic animate-bounce mt-8">¡Hola! ¿En qué puedo ayudarte hoy?</p>
           )}
        </div>
      </div>

      <div className="py-10 text-center relative z-10">
        <p className="text-white/20 text-[10px] font-black uppercase tracking-[0.5em]">Tecnología Gemini 2.5 Native Audio</p>
      </div>
    </div>
  );
};

export default VoiceAssistant;
