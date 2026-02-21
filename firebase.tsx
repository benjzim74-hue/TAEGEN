
import { GoogleGenAI } from "@google/genai";
import { getFirestoreDbOrThrow } from './components/services/firebase';
import { collection, doc, setDoc, getDocs } from 'firebase/firestore';

// Utilitario para generar claves aleatorias en el cliente (reemplaza a crypto de Node.js)
const generateCode = (prefix: string, length: number = 4) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return `${prefix}-${result}`;
};

export const TAEGEN_System = {

  // REGISTRA ESTUDIANTE: Guarda gustos y crea clave única en Firestore
  async registrarEstudiante(nombre: string, gustos: string[]) {
    // Usamos la instancia de Firestore inicializada en services/firebase.ts
    const db = getFirestoreDbOrThrow();
    
    const claveAcceso = generateCode('STU', 3); // Ejemplo: STU-X9Z
    // Crear referencia a un nuevo documento con ID automático
    const estudianteRef = doc(collection(db, 'estudiantes'));
    
    const datos = {
      id: estudianteRef.id,
      nombre,
      gustos,
      claveAcceso,
      rol: 'estudiante',
      fecha: new Date().toISOString()
    };

    await setDoc(estudianteRef, datos);
    return datos;
  },

  // REGISTRA DOCENTE: Guarda materia, comisiones y crea clave en Firestore
  async registrarDocente(nombre: string, materia: string, comisiones: string[]) {
    const db = getFirestoreDbOrThrow();
    
    const claveDocente = generateCode('DOC', 3); // Ejemplo: DOC-A1B
    const docenteRef = doc(collection(db, 'docentes'));

    const datos = {
      id: docenteRef.id,
      nombre,
      materia,
      comisiones,
      claveDocente,
      rol: 'docente',
      fecha: new Date().toISOString()
    };

    await setDoc(docenteRef, datos);
    return datos;
  },

  // GENERA ESTADÍSTICAS CON IA: Lee la base de datos y Gemini analiza
  async generarInformeEstadistico() {
    const db = getFirestoreDbOrThrow();
    
    // Recuperar datos de la nube (Cliente)
    const estSnap = await getDocs(collection(db, 'estudiantes'));
    const docSnap = await getDocs(collection(db, 'docentes'));
    
    const estudiantes = estSnap.docs.map(d => d.data());
    const docentes = docSnap.docs.map(d => d.data());

    // Configuración correcta de Gemini SDK (@google/genai)
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Pedirle a Gemini que analice
    const prompt = `Actúa como analista educativo de TAEGEN. 
    Analiza estos datos de estudiantes: ${JSON.stringify(estudiantes)} 
    Y estos datos de docentes: ${JSON.stringify(docentes)}.
    Crea un resumen de perfiles, gustos predominantes y eficiencia de comisiones.`;

    // FIX: Using gemini-3-pro-preview for complex data analysis
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: prompt
    });

    return response.text;
  }
};
