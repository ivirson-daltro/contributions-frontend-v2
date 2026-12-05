export type PeriodStatus = 'PLANNED' | 'ACTIVE' | 'CLOSED';
export type LessonStatus = 'PLANNED' | 'HELD' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'JUSTIFIED';
export type EnrollmentStatus = 'ACTIVE' | 'TRANSFERRED' | 'WITHDRAWN' | 'COMPLETED';
export type NoteKind = 'GENERAL' | 'PASTORAL' | 'PEDAGOGICAL' | 'FOLLOW_UP' | 'MILESTONE';
export type TeacherRole = 'TEACHER' | 'ASSISTANT';
/** Todo membro é aluno (MEMBER, automático); a EBD cadastra visitantes e crianças (menores de 12 anos) */
export type StudentKind = 'MEMBER' | 'VISITOR' | 'CHILD';
/** Criança: menor de 12 anos no cadastro */
export const CHILD_MAX_AGE = 11;
/** AGE = por faixa etária; SPECIAL = classe especial (ex.: novos convertidos), movimentada só pelo superintendente */
export type ClassKind = 'AGE' | 'SPECIAL';

export interface EbdSettings {
  /** A partir de quantas faltas seguidas o aluno entra no alerta */
  absenceAlertMin: number;
}

export interface EbdPeriod {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  status: PeriodStatus;
  notes: string | null;
  closedAt: string | null;
  students: number;
  lessonsHeld: number;
}

export interface PeriodPayload {
  name: string;
  startsOn: string;
  endsOn: string;
  notes: string | null;
}

/** Professor é membro da igreja; `hasAccess` diz se ele entra no sistema (acesso vinculado ao cadastro) */
export interface ClassTeacher {
  memberId: string;
  name: string;
  role: TeacherRole;
  hasAccess?: boolean;
}

export interface EbdClass {
  id: string;
  name: string;
  kind: ClassKind;
  description: string | null;
  minAge: number | null;
  maxAge: number | null;
  room: string | null;
  active: boolean;
  teachers: ClassTeacher[];
}

export interface ClassCard extends EbdClass {
  students: number;
  lessonsHeld: number;
  attendancePct: number | null;
  alerts: number;
  nextLesson: { id: string; date: string; title: string | null } | null;
  mine: boolean;
}

export interface ClassesOverview {
  period: EbdPeriod | null;
  settings: EbdSettings;
  classes: ClassCard[];
}

export interface ClassPayload {
  name: string;
  kind: ClassKind;
  description: string | null;
  minAge: number | null;
  maxAge: number | null;
  room: string | null;
  active?: boolean;
}

export interface TeacherOption {
  memberId: string;
  name: string;
  roles: string[];
  hasAccess: boolean;
}

export interface StudentSummary {
  studentId: string;
  name: string;
  enrollmentId: string | null;
  enrollmentStatus: EnrollmentStatus;
  enrolledOn: string | null;
  leftOn: string | null;
  leftNote?: string | null;
  lessonsHeld: number;
  present: number;
  justified: number;
  absent: number;
  attendancePct: number | null;
  absenceStreak: number;
  lastPresentOn: string | null;
}

export interface ClassSummary {
  periodId: string | null;
  students: StudentSummary[];
}

export interface StudentListItem {
  id: string;
  kind: StudentKind;
  name: string;
  memberId: string | null;
  birthDate: string | null;
  age: number | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  guardianName: string | null;
  guardianPhone: string | null;
  minor: boolean;
  current: { enrollmentId: string; classId: string; className: string; periodId: string; periodName: string } | null;
}

export interface Paged<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}

export interface StudentEnrollment {
  id: string;
  classId: string;
  className: string;
  periodId: string;
  periodName: string;
  periodClosed: boolean;
  status: EnrollmentStatus;
  enrolledOn: string;
  leftOn: string | null;
  leftNote?: string | null;
}

export interface StudentDetail {
  id: string;
  kind: StudentKind;
  memberId: string | null;
  memberName: string | null;
  name: string;
  ownName: string | null;
  birthDate: string | null;
  age: number | null;
  minor: boolean;
  phone: string | null;
  guardian: { name: string | null; phone: string | null; memberId: string | null; memberName: string | null; consentAt: string | null };
  status: 'ACTIVE' | 'INACTIVE';
  notes: string | null;
  enrollments: StudentEnrollment[];
}

/** Dados básicos do membro que a EBD pode manter (nome, nascimento, sexo, telefone e e-mail) */
export interface StudentMember {
  id: string;
  name: string;
  birthDate: string | null;
  gender: string | null;
  phone: string | null;
  email: string | null;
}
export type StudentMemberPayload = Omit<StudentMember, 'id'>;

/** Cadastro de visitante ou criança; aluno membro só altera situação e observações */
export interface StudentPayload {
  kind?: 'VISITOR' | 'CHILD';
  name: string | null;
  birthDate: string | null;
  phone: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianMemberId: string | null;
  guardianConsent: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  notes: string | null;
}

export interface MemberOption {
  id: string;
  name: string;
  phone: string | null;
  birthDate: string | null;
  studentId: string | null;
}

export interface StudentProgress {
  periods: {
    periodId: string; periodName: string; classId: string; className: string; lessonsHeld: number; present: number;
    justified: number; absent: number; attendancePct: number | null; absenceStreak: number; lastPresentOn: string | null;
  }[];
  timeline: { lessonId: string; date: string; title: string | null; className: string; status: AttendanceStatus; note: string | null }[];
}

export interface Lesson {
  id: string;
  classId: string;
  className: string;
  periodId: string;
  periodName: string;
  periodClosed: boolean;
  lessonDate: string;
  number: number | null;
  title: string | null;
  theme: string | null;
  bibleText: string | null;
  content: string | null;
  status: LessonStatus;
  cancelReason: string | null;
  taughtBy: { memberId: string; name: string | null } | null;
  visitorsCount: number;
  attendanceClosed: boolean;
  attendance: { present: number; absent: number; justified: number };
  version: number;
}

export interface RosterEntry {
  studentId: string;
  name: string;
  status: AttendanceStatus | null;
  note: string | null;
  /** Últimas presenças na classe antes desta aula, da mais recente para trás */
  recent: AttendanceStatus[];
}

export interface LessonDetail extends Lesson {
  roster: RosterEntry[];
}

export interface LessonPayload {
  lessonDate: string;
  number: number | null;
  title: string | null;
  theme: string | null;
  bibleText: string | null;
  content: string | null;
}

export interface AbsenceAlert {
  studentId: string;
  name: string;
  classId: string;
  className: string;
  absenceStreak: number;
  lastPresentOn: string | null;
  phone: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
}

export interface StudentNote {
  id: string;
  kind: NoteKind;
  note: string;
  notedOn: string;
  class: { id: string; name: string } | null;
  author: { membershipId: string; name: string };
  mine: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = { PLANNED: 'Planejado', ACTIVE: 'Em andamento', CLOSED: 'Encerrado' };
export const LESSON_STATUS_LABELS: Record<LessonStatus, string> = { PLANNED: 'Planejada', HELD: 'Realizada', CANCELLED: 'Cancelada' };
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = { PRESENT: 'Presente', ABSENT: 'Falta', JUSTIFIED: 'Justificada' };
export const ENROLLMENT_LABELS: Record<EnrollmentStatus, string> = {
  ACTIVE: 'Matriculado', TRANSFERRED: 'Transferido', WITHDRAWN: 'Saiu', COMPLETED: 'Concluiu',
};
export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  GENERAL: 'Geral', PASTORAL: 'Pastoral', PEDAGOGICAL: 'Pedagógico', FOLLOW_UP: 'Acompanhamento', MILESTONE: 'Marco',
};
export const STUDENT_KIND_LABELS: Record<StudentKind, string> = { MEMBER: 'Membro', VISITOR: 'Visitante', CHILD: 'Criança' };
export const TEACHER_ROLE_LABELS: Record<TeacherRole, string> = { TEACHER: 'Professor(a)', ASSISTANT: 'Auxiliar' };

/** Ordem do toque na chamada: sem marcação → Presente → Falta → Justificada → Presente */
export function nextAttendance(status: AttendanceStatus | null): AttendanceStatus {
  return status === 'PRESENT' ? 'ABSENT' : status === 'ABSENT' ? 'JUSTIFIED' : 'PRESENT';
}

/** Limiar padrão de faltas seguidas para o alerta (D-30), até a igreja ajustar */
export const ABSENCE_ALERT_MIN = 3;
