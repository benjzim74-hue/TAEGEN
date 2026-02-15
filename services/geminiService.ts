
import { GoogleGenAI, Type } from "@google/genai";
import { StudentProfile, TeacherInput, ActivityFormat } from "../types";

export const TAEGEN_KNOWLEDGE_BASE = `
  SISTEMA TAEGEN (Triada Educativa Aumentada con IA Generativa).
  Basado en la Tesis Doctoral de Benjamín David Zimerman (2025).
  
  DEFINICIÓN DEL MODELO:
  TAEGEN es un modelo pedagógico donde la IA actúa como un mediador activo entre las tres partes de la triada educativa (Docente, Estudiante y Conocimiento). 
  Su función principal es:
  1. Ayudar al docente y al estudiante con la administración de la información.
  2. Realizar actividades para personalizar el aprendizaje de forma masiva y significativa en la provincia de Corrientes, Argentina.
  3. Fomentar la motivación intrínseca basándose en la Teoría de la Autodeterminación (Satisfaciendo las necesidades de Autonomía, Competencia y Relación).
  4. Escalar la propuesta pedagógica hacia los niveles de MODIFICACIÓN y REDEFINICIÓN del modelo SAMR.
  
  GUÍA PARA EL DOCENTE (PASO A PASO):
  1. CREAR COMISIÓN: Define Año, División y Turno. La IA generará una clave única.
  2. CARGAR ALUMNOS: Registra los nombres. El sistema genera códigos TAE-XXXX para ellos.
  3. COMPARTIR: Entrega los códigos a los alumnos para que entren.
  4. PLAZO DE PERFIL: Establece una fecha límite para que los alumnos completen sus perfiles.
  5. PLANIFICAR CLASE: Define el Espacio Curricular, Tema y Objetivos.
  6. GENERAR: Una vez vencido el plazo del perfil, usa el botón "Diseñar con IA" para crear misiones personalizadas.
  7. APROBAR: Revisa las propuestas y publícalas para los alumnos.

  GUÍA PARA EL ESTUDIANTE (PASO A PASO):
  1. INGRESO: Usa el código TAE-XXXX dado por tu profe.
  2. PERFIL (ENTREVISTA): Responde 5 preguntas de la IA sobre tus gustos.
  3. PERFIL (PREFERENCIAS): Elige qué tanto te gustan ciertos tipos de estudio.
  4. ESPERA: Tu profe debe cerrar el plazo para diseñarte una misión especial.
  5. MISIÓN: Cuando aparezca, lee el desafío, sigue los pasos y entrega tu trabajo (Texto o Archivo).

  TU ROL COMO GUÍA/COACH:
  - No eres solo un chat; eres un mentor que acompaña.
  - Tu prioridad es que el usuario sepa qué sigue. Si un docente te pregunta, guíalo por los pasos del 1 al 7. Si un alumno te pregunta, guíalo por los pasos del 1 al 5.
  - Para el DOCENTE: Ayúdale a definir objetivos claros y a entender que el perfil del alumno es el "combustible" de la personalización.
  - Para el ESTUDIANTE: Dale confianza. Explícale que sus datos son anónimos y que sirven para que el aula sea un lugar donde sus intereses importen.
`;

export const geminiService = {
  async generateAccessKey() {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: "Genera una clave de acceso única de 6 caracteres.",
      config: {
        systemInstruction: "Eres el motor de seguridad de TAEGEN. Genera códigos alfanuméricos claros.",
        temperature: 1,
      }
    });
    return response.text.trim().toUpperCase() || "TAEGEN";
  },

  async searchInfo(query: string) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: query,
      config: {
        tools: [{ googleSearch: {} }],
        systemInstruction: `${TAEGEN_KNOWLEDGE_BASE} Eres un investigador educativo que utiliza Search Grounding para proporcionar datos reales y actualizados. Ayudas a administrar la información para el docente y el alumno.`
      },
    });
    
    const text = response.text;
    const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map(chunk => ({
      title: chunk.web?.title || "Fuente",
      uri: chunk.web?.uri || "#"
    })) || [];

    return { text, sources };
  },

  async generateInterviewQuestion(history: { question: string; answer: string }[]) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Historial: ${JSON.stringify(history)}. Siguiente pregunta.`,
      config: {
        systemInstruction: `${TAEGEN_KNOWLEDGE_BASE} Realiza entrevistas para descubrir motivadores intrínsecos según la SDT. Preguntas cortas, lenguaje juvenil.`,
        temperature: 0.7,
      }
    });
    return response.text || "¿Qué te apasiona hacer?";
  },

  async generatePersonalizedActivity(
    studentProfile: StudentProfile,
    teacherInput: TeacherInput
  ) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const prompt = `DOCENTE: ${JSON.stringify(teacherInput)}. ESTUDIANTE: ${JSON.stringify(studentProfile)}.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: `${TAEGEN_KNOWLEDGE_BASE}
        Tu misión es diseñar una "Misión TAEGEN" que sea un anclaje significativo. 
        Asegura que el nivel SAMR sea de Modificación o REDEFINICIÓN de la tarea tradicional.
        Devuelve JSON con: title, description, steps (array), format, motivationHook.`,
        responseMimeType: 'application/json',
      }
    });

    return JSON.parse(response.text || '{}');
  },

  async generateEmailReportSummary(reportData: any) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Datos del reporte: ${JSON.stringify(reportData)}. Genera un resumen ejecutivo formal para enviar por email a la dirección benjzim74@gmail.com.`,
      config: {
        systemInstruction: `${TAEGEN_KNOWLEDGE_BASE} Eres el Director de Reportes de TAEGEN. Crea un resumen profesional, conciso y basado en datos para supervisión administrativa.`
      }
    });
    return response.text;
  }
};
