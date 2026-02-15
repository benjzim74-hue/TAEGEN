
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

export const INITIAL_TEACHERS: any[] = [
  {
    id: 'tea_demo_1',
    name: 'Docente de Prueba',
    role: 'TEACHER',
    courseIds: [],
    isActive: true,
    loginCode: 'TCH-DEMO'
  }
];

export const INITIAL_COURSES = [];
