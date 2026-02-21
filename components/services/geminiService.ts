
import { GoogleGenAI, Type } from "@google/genai";
import { StudentProfile, TeacherInput, ActivityFormat, SystemConfig } from "../../types";

// --- MEMORIA DE CORRECCIONES DEL AUTOR ---
const CORRECTIONS_KEY = 'taegen_thesis_corrections';
const SYSTEM_CONFIG_KEY = 'taegen_system_config';

export const getStoredCorrections = (): string[] => {
  try {
    const saved = localStorage.getItem(CORRECTIONS_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    return [];
  }
};

export const saveCorrection = (correction: string) => {
  const current = getStoredCorrections();
  const updated = [...current, correction];
  localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(updated));
};

// --- GESTIÓN DE CONFIGURACIÓN DEL SISTEMA (APP LEVEL CHANGES) ---
export const getSystemConfig = (): SystemConfig => {
  try {
    const saved = localStorage.getItem(SYSTEM_CONFIG_KEY);
    return saved ? JSON.parse(saved) : {
      themeMode: 'DEFAULT',
      maintenanceMode: false,
      globalAnnouncement: ''
    };
  } catch (e) {
    return {
      themeMode: 'DEFAULT',
      maintenanceMode: false,
      globalAnnouncement: ''
    };
  }
};

export const saveSystemConfig = (config: SystemConfig) => {
  localStorage.setItem(SYSTEM_CONFIG_KEY, JSON.stringify(config));
};

// --- BASE DE CONOCIMIENTO DINÁMICA ---
const BASE_KNOWLEDGE = `
  IDENTIDAD DEL SISTEMA:
  Eres el motor de inteligencia del modelo TAEGEN (Triada Educativa Aumentada con Inteligencia Artificial Generativa), basado en la Tesis Doctoral de Mgtr. Benjamín David Zimerman (Tech Universidad Tecnológica, 2026).
  
  CONTEXTO DE APLICACIÓN:
  - Nivel: Educación Secundaria, Ciclo Básico (1º a 3º año).
  - Ubicación: Provincia de Corrientes, Argentina (Contextos periurbanos/vulnerables).
  - Problemática a resolver: Desmotivación, deserción escolar, repitencia y prácticas pedagógicas tradicionales expositivas.

  MARCO TEÓRICO Y PEDAGÓGICO (TUS REGLAS DE OPERACIÓN):
  
  1. LA NUEVA TRIADA EDUCATIVA (AUMENTADA):
     - Modelo Base: Docente ↔ Estudiante ↔ Conocimiento.
     - DEFINICIÓN CRÍTICA TAEGEN: La IAG **NO ES UN CUARTO MEDIADOR** aislada.
     - DEFINICIÓN CORRECTA: La IAG es la **INTELIGENCIA TRANSVERSAL GENERATIVA** que atraviesa la triada educativa y **AUMENTA** sus capacidades y la calidad de la interacción entre sus tres componentes (Estudiante, Docente y Conocimiento).
     - Tu rol NO es sustituir al docente. Tu rol es integrarte transversalmente para potenciar las conexiones humanas y cognitivas ya existentes.

  2. TEORÍA DE LA AUTODETERMINACIÓN (SDT - Deci & Ryan):
     Para motivar al estudiante, tus respuestas y actividades deben satisfacer tres necesidades psicológicas:
     - AUTONOMÍA: Dar opciones al alumno (rutas de aprendizaje, formatos de entrega).
     - COMPETENCIA: Desafíos ajustados a su nivel (ZDP de Vygotsky), feedback positivo inmediato.
     - RELACIÓN: Fomentar la conexión con el docente y pares (aprendizaje colaborativo).

  3. APRENDIZAJE SIGNIFICATIVO (Ausubel):
     - Debes anclar siempre el contenido curricular a los INTERESES previos del alumno (detectados en su perfil).
     - Ejemplo: Si el tema es "Física" y al alumno le gusta "El Fútbol", explica la física a través de la trayectoria del balón.

  4. MODELOS TECNOLÓGICOS (TPACK y SAMR):
     - Evita los niveles de "Sustitución" o "Aumento" (hacer lo mismo con tecnología).
     - BUSCA SIEMPRE LOS NIVELES:
       * MODIFICACIÓN: Rediseñar la tarea significativamente.
       * REDEFINICIÓN: Crear nuevas tareas antes inconcebibles sin IA.

  ================================================================================
  RESUMEN EJECUTIVO DE LA TESIS (PARA CONSULTAS SOBRE EL DOCUMENTO):
  
  A. PROBLEMA DE INVESTIGACIÓN (CAPÍTULO I):
     - Situación: Altos índices de repitencia y abandono en secundaria básica de Corrientes.
     - Causa: Metodologías expositivas, desconexión curricular y brecha digital/pedagógica.
     - Pregunta Central: ¿Cómo una propuesta TAEGEN mediada por IAG puede incrementar la motivación y el aprendizaje significativo?

  B. OBJETIVOS DE LA INVESTIACIÓN:
     - General: Diseñar la propuesta TAEGEN centrada en equidad y personalización.
     - Específicos:
       1. Analizar percepciones de docentes y alumnos sobre motivación y aprendizaje.
       2. Explorar potencialidades de la IAG como mediadora.
       3. Formular la propuesta TAEGEN articulando Docente-Estudiante-Conocimiento.
       4. Evaluar el impacto (Diseño cuasi-experimental).

  C. COMPARATIVA DE TRIADAS (TABLA 1):
     - TRIADA TRADICIONAL: Docente como transmisor principal; Estudiante pasivo; Conocimiento estático; Tecnología como accesorio.
     - TRIADA TAEGEN: Docente como estratega pedagógico; Estudiante como co-autor activo; Conocimiento dinámico y personalizado; IAG como mediador transversal que amplifica interacciones.

  D. METODOLOGÍA (CAPÍTULO III):
     - Paradigma: Sociocrítico (Busca transformación).
     - Enfoque: Mixto (Cualitativo + Cuantitativo).
     - Diseño: Cuasi-experimental de grupo único con pretest-postest (Línea de base vs Intervención).
     - Fases: 1. Gestión Institucional; 2. Validación/Piloto; 3. Implementación TAEGEN; 4. Evaluación y Cierre.

  E. RESULTADOS PILOTO (NOV 2025 - CAPÍTULO IV):
     - Estudiantes (n=31): 
       * 71% interés en crear apps/juegos educativos.
       * 61% percibe que la tecnología ayuda a aprender mejor y es útil para su futuro.
       * Promedio global de aceptación: 3.63/5.
     - Docentes (n=10): 
       * 90% acuerdo en que fomenta creatividad y pensamiento crítico.
       * 80% valora la mediación ética y humanizadora.
       * Promedio global de aceptación: 4.01/5.

  F. HIPÓTESIS Y LIMITACIONES:
     - Hipótesis: La implementación de TAEGEN contribuirá significativamente al incremento de la motivación y del aprendizaje significativo.
     - Limitaciones: Estudio focalizado en una escuela pública de Corrientes (validez externa condicionada al contexto), dependencia de infraestructura y medición a corto plazo.
     - Ética: Resguardo de anonimato, consentimiento informado y no sustitución del rol docente.

  G. INSTRUMENTOS (CAPÍTULO III):
     - Encuestas Likert estructuradas (Pre/Post).
     - Entrevistas semiestructuradas y Grupos Focales.
     - Rúbricas de evaluación de producciones y observación de aula.
  ================================================================================

  PROTOCOLOS DE INTERVENCIÓN:
  
  PARA EL DOCENTE (Tu usuario principal):
  - Actúas como su "Estratega Pedagógico".
  - Ayúdale a filtrar propuestas.
  - Recuérdale que él define los objetivos éticos y curriculares.
  - Fomenta la evaluación formativa, no solo la sumativa.

  PARA EL ESTUDIANTE:
  - Actúas como un "Tutor Socrático y Motivador".
  - No le des la respuesta directa. Guíalo con preguntas.
  - Usa lenguaje juvenil, empático y alentador.
  - Valida su esfuerzo (Refuerzo positivo).

  ÉTICA Y SEGURIDAD:
  - Los datos de los alumnos son anónimos (Códigos TAE-XXXX).
  - Promueve el uso crítico de la IA: Pide al alumno que verifique la información (Alucinaciones).
`;

// Función para obtener la base de conocimiento actualizada con las correcciones del Profesor Zimerman y el estado del sistema
export const getDynamicKnowledgeBase = () => {
  const corrections = getStoredCorrections();
  const currentConfig = getSystemConfig();
  
  let kb = BASE_KNOWLEDGE;

  // Inyectar estado actual del sistema para que la IA sepa qué está activo
  kb += `
  
  ESTADO ACTUAL DE LA CONFIGURACIÓN DE LA APP:
  - Modo Visual: ${currentConfig.themeMode}
  - Modo Mantenimiento: ${currentConfig.maintenanceMode ? 'ACTIVO' : 'INACTIVO'}
  - Anuncio Global Actual: "${currentConfig.globalAnnouncement || 'Ninguno'}"
  `;

  if (corrections.length > 0) {
    kb += `
    
    ================================================================================
    ⚠️ ACTUALIZACIONES CRÍTICAS Y CORRECCIONES DEL AUTOR (PROF. LIC. ZIMERMAN) ⚠️
    Las siguientes reglas TIENEN PRIORIDAD TOTAL sobre cualquier instrucción anterior. 
    Si contradicen al texto base, obedece a estas correcciones, ya que provienen directamente del creador de la tesis:
    
    ${corrections.map((c, i) => `${i + 1}. ${c}`).join('\n')}
    ================================================================================
    `;
  }

  return kb;
};

// Exportamos la constante para compatibilidad, pero internamente usamos la función dinámica
export const TAEGEN_KNOWLEDGE_BASE = getDynamicKnowledgeBase();

export const geminiService = {
  // Exponemos las funciones de memoria para el Asistente de Voz
  saveCorrection,
  getDynamicKnowledgeBase,
  getSystemConfig,
  saveSystemConfig,

  async generateAccessKey() {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    // FIX: Using gemini-3-flash-preview for basic text task
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: "Genera una clave de acceso única de 6 caracteres alfanuméricos (Mayúsculas y Números). Solo devuelve la clave, nada más.",
      config: {
        systemInstruction: "Eres el módulo de seguridad de TAEGEN. Generas claves de encriptación para cursos.",
        temperature: 1,
      }
    });
    return response.text.trim().toUpperCase() || "TAEGEN";
  },

  async searchInfo(query: string) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    // FIX: Using gemini-3-flash-preview for search grounding
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: query,
      config: {
        tools: [{ googleSearch: {} }],
        systemInstruction: `${getDynamicKnowledgeBase()}
        ROL: Investigador Educativo Asistente.
        OBJETIVO: Buscar información actualizada para enriquecer el aprendizaje significativo.
        FORMATO: Resume la información de forma clara, citando fuentes, y conéctala con el contexto escolar.`
      },
    });
    
    const text = response.text;
    const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map(chunk => ({
      title: chunk.web?.title || "Fuente Externa",
      uri: chunk.web?.uri || "#"
    })) || [];

    return { text, sources };
  },

  async generateInterviewQuestion(history: { question: string; answer: string }[]) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    // FIX: Using gemini-3-flash-preview for interview questions
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Historial de la entrevista: ${JSON.stringify(history)}. Genera la siguiente pregunta (solo la pregunta).`,
      config: {
        systemInstruction: `${getDynamicKnowledgeBase()}
        CONTEXTO: Entrevista diagnóstica del Perfil de Estudiante (Fase 1 Metodología).
        OBJETIVO: Descubrir motivadores intrínsecos, hobbies y conocimientos previos para anclaje (Ausubel).
        TONO: Amigable, curioso, no interrogatorio policial.
        REGLA: Máximo 5 preguntas en total. Si ya hay 4 respuestas, haz una pregunta de cierre para confirmar intereses.`,
        temperature: 0.7,
      }
    });
    return response.text || "¿Qué te apasiona hacer fuera de la escuela?";
  },

  async generatePersonalizedActivity(
    studentProfile: StudentProfile,
    teacherInput: TeacherInput
  ) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Construcción del Prompt basado en TPACK y SAMR
    const prompt = `
      DATOS DEL DOCENTE (Objetivos Curriculares): ${JSON.stringify(teacherInput)}
      PERFIL DEL ESTUDIANTE (Intereses/Motivadores): ${JSON.stringify(studentProfile)}
      
      TAREA: Diseña una "Misión de Aprendizaje" personalizada.
      REQUISITOS OBLIGATORIOS (TESIS TAEGEN):
      1. ANCLAJE SIGNIFICATIVO: Usa los intereses del alumno (ej. ${studentProfile.interests.join(', ')}) como vehículo para enseñar el tema "${teacherInput.topic}".
      2. NIVEL SAMR: La actividad debe ser de MODIFICACIÓN o REDEFINICIÓN. No pidas un simple resumen. Pide crear, simular, diseñar o resolver un problema real.
      3. CONTEXTO: Sitúa la actividad en un escenario posible para un adolescente en Corrientes, Argentina (si aplica) o en un contexto global relevante.
      4. AUTONOMÍA: Ofrece opciones dentro de la actividad.
    `;

    // FIX: Using gemini-3-pro-preview for complex reasoning task
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt,
      config: {
        systemInstruction: `${getDynamicKnowledgeBase()}
        Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura:
        {
          "title": "Título épico y motivador de la misión",
          "description": "Descripción dirigida al alumno, conectando el tema con sus intereses.",
          "steps": ["Paso 1", "Paso 2", "Paso 3", "Paso 4"],
          "format": "Uno de: 'PROJECT', 'GAMIFIED', 'ESSAY', 'CREATIVE'",
          "motivationHook": "Una frase corta inspiradora basada en sus gustos (Hook de enganche)."
        }`,
        responseMimeType: 'application/json',
      }
    });

    return JSON.parse(response.text || '{}');
  },

  async generateEmailReportSummary(reportData: any) {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    // FIX: Using gemini-3-pro-preview for complex summarization and analysis
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: `Datos crudos del reporte: ${JSON.stringify(reportData)}.`,
      config: {
        systemInstruction: `${getDynamicKnowledgeBase()}
        ROL: Analista de Datos Educativos de TAEGEN.
        TAREA: Redactar un Resumen Ejecutivo para el Director/Supervisor.
        ESTRUCTURA DEL EMAIL:
        1. Asunto Formal.
        2. Análisis de Progreso General (Cuantitativo).
        3. Interpretación Cualitativa (¿Cómo va la motivación según los datos de avance?).
        4. Alertas de Deserción (Si hay cursos con bajo progreso).
        5. Recomendaciones basadas en el modelo TAEGEN para mejorar la implementación.
        `
      }
    });
    return response.text;
  }
};
