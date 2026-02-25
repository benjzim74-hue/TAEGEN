
export enum UserRole {
  ADMIN = 'ADMIN',
  TEACHER = 'TEACHER',
  STUDENT = 'STUDENT'
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  email?: string;
  courseIds?: string[];
  isActive?: boolean;
  loginCode?: string;
  // Nuevos campos para Medición de Impacto Docente
  preSurveyScores?: Record<string, number>;
  postSurveyScores?: Record<string, number>;
}

export interface StudentMapping {
  name: string;
  code: string;
}

export interface StudentProfile {
  studentId: string;
  anonymousCode: string;
  interviewResponses: { question: string; answer: string }[];
  likertScores: Record<string, number>;
  // Nuevos campos para Medición de Impacto
  preSurveyScores?: Record<string, number>;
  postSurveyScores?: Record<string, number>;
  interests: string[];
  motivators: string[];
  isProfileComplete: boolean;
}

export interface Course {
  id: string;
  name: string;
  teacherId: string;
  studentCodes: string[];
  studentMappings?: StudentMapping[];
  year?: string;
  division?: string;
  shift?: string;
  accessKey: string;
  profileDeadlineDate?: string;
  profileDeadlineTime?: string;
}

export enum ActivityStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  APPROVED = 'APPROVED',
  SENT = 'SENT',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED'
}

export enum ActivityFormat {
  QUIZIZZ = 'QUIZIZZ',
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  PROJECT = 'PROJECT',
  GAMIFIED = 'GAMIFIED',
  ESSAY = 'ESSAY',
  CREATIVE = 'CREATIVE'
}

export interface Activity {
  id: string;
  courseId: string;
  studentCode: string;
  topic: string;
  objectives: string[];
  content: string;
  format: ActivityFormat;
  status: ActivityStatus;
  feedback?: string;
  teacherId: string;
  // Campos de Entrega
  submissionType?: 'TEXT' | 'FILE' | 'MEDIA';
  submissionContent?: string;
  submissionFileName?: string;
  submissionTimestamp?: string;
  // Nuevos campos solicitados
  deadline?: string; // ISO Date string
  initialQuestions?: string[]; // 5 puntos iniciales
}

export interface TeacherInput {
  curricularSpace: string;
  grade: string;
  topic: string;
  generalObjective: string;
  specificObjectives: string[];
  durationMinutes: string;
  dueDate: string;
  dueTime: string;
  resources: string;
  courseId: string;
}

// NUEVO: Configuración Global controlable por Voz (Organizador)
export interface SystemConfig {
  themeMode: 'DEFAULT' | 'HIGH_CONTRAST';
  maintenanceMode: boolean;
  globalAnnouncement: string;
  enablePreSurvey: boolean;
  enablePostSurvey: boolean;
}
