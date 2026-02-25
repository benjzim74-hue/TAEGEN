
import { User, UserRole } from './types';

export const LIKERT_ITEMS = [
  { id: 'tech_comfort', text: 'Me siento cómodo usando tecnología para aprender.' },
  { id: 'group_work', text: 'Prefiero trabajar en proyectos grupales que solo.' },
  { id: 'creativity', text: 'Disfruto de actividades que me permiten ser creativo.' },
  { id: 'challenge', text: 'Me motivan los retos que parecen difíciles al principio.' },
  { id: 'visual', text: 'Aprendo mejor viendo videos o imágenes que leyendo textos.' },
  { id: 'gaming', text: 'Me gustaría que mis clases se parecieran más a un videojuego.' },
  { id: 'practical', text: 'Prefiero hacer cosas prácticas antes que estudiar teoría.' },
  { id: 'autonomy', text: 'Me gusta investigar temas por mi cuenta sin que me guíen tanto.' },
  { id: 'recognition', text: 'Me importa que el profesor reconozca mi esfuerzo públicamente.' },
  { id: 'connectivity', text: 'Tengo buena conexión a internet en casa y en la escuela.' }
];

export const IMPACT_SURVEY_ITEMS = [
  { code: 'M1', text: 'Me interesa aprender los temas de esta materia.' },
  { code: 'M2', text: 'Me siento entusiasmado/a al empezar las actividades.' },
  { code: 'M3 (R)', text: 'Me cuesta encontrarle sentido a lo que vemos en clase.' },
  { code: 'M4', text: 'Disfruto cuando puedo relacionar los contenidos con mi vida cotidiana.' },
  { code: 'P1', text: 'Participo con preguntas o comentarios durante la clase.' },
  { code: 'P2', text: 'Colaboro con mis compañeros/as cuando trabajamos en equipo.' },
  { code: 'P3 (R)', text: 'Prefiero no intervenir, aunque tenga algo para aportar.' },
  { code: 'P4', text: 'Me mantengo concentrado/a durante la mayoría del tiempo de trabajo.' },
  { code: 'A1', text: 'Puedo elegir cómo realizar mis tareas (formatos, recursos, pasos).' },
  { code: 'A2', text: 'Tomo decisiones sobre qué estrategias usar para resolver las actividades.' },
  { code: 'A3 (R)', text: 'Dependo siempre de que el/la docente me diga exactamente qué hacer.' },
  { code: 'A4', text: 'Soy capaz de planificar mi trabajo y cumplir los plazos.' },
  { code: 'C1', text: 'Me siento capaz de resolver las actividades propuestas en esta materia.' },
  { code: 'C2', text: 'Si algo me sale mal, puedo mejorar con práctica y retroalimentación.' },
  { code: 'C3 (R)', text: 'Las tareas me superan y pienso que no puedo con ellas.' },
  { code: 'C4', text: 'Confío en que puedo alcanzar los objetivos de aprendizaje del curso.' },
  { code: 'T1', text: 'Las herramientas tecnológicas (incluida la IA) me ayudan a entender mejor.' },
  { code: 'T2', text: 'Recibir retroalimentación con tecnología/IA me resulta útil para mejorar.' },
  { code: 'T3 (R)', text: 'Usar tecnología/IA me distrae y empeora mi aprendizaje.' },
  { code: 'T4', text: 'En clase, el uso de tecnología/IA se hace de forma responsable y clara.' },
  { code: 'S1', text: 'Comprendo los conceptos clave que trabajamos.' },
  { code: 'S2', text: 'Puedo aplicar lo aprendido para resolver situaciones de la vida real.' },
  { code: 'S3 (R)', text: 'Aprendo de memoria sin entender realmente.' },
  { code: 'S4', text: 'Puedo explicar con mis palabras cómo llegué a una respuesta o decisión.' },
];

export const INITIAL_TEACHERS: any[] = [
  {
    id: 'tea_demo_1',
    name: 'Docente de Prueba',
    role: 'TEACHER',
    courseIds: [],
    isActive: true,
    loginCode: 'TCH-DEMO'
  },
  {
    id: 'tea_generated_1',
    name: 'Docente Generado',
    role: 'TEACHER',
    courseIds: [],
    isActive: true,
    loginCode: 'TCH-GT4A'
  }
];

export const INITIAL_COURSES = [];
