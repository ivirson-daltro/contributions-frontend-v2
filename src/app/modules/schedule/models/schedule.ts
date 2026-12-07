/** F25 — Escala do mês */
export interface RegularService {
  id: string;
  name: string;
  /** 0 = domingo … 6 = sábado */
  weekday: number;
  startsAt: string;
  active: boolean;
  /** Sem mensagem, a escala do culto tem só destaque e dirigente */
  hasMessage: boolean;
  /** Fora da escala: sem datas na escala nem tabela no PDF; continua na relação de cultos do calendário */
  inSchedule: boolean;
  sortOrder: number;
}

export interface RegularServicePayload {
  id?: string;
  name: string;
  weekday: number;
  startsAt: string;
  active: boolean;
  hasMessage: boolean;
  inSchedule: boolean;
}

/** Culto regular numa data do mês, com o que já foi escalado */
export interface ScheduledService {
  date: string;
  regularServiceId: string | null;
  name: string;
  startsAt: string | null;
  hasMessage: boolean;
  tag: string | null;
  leader: string | null;
  speaker: string | null;
}

/** Atividade do mês: data, horário opcional, descrição e responsável (ministério) opcional */
export interface ScheduleEvent {
  id: string;
  date: string;
  startsAt: string | null;
  title: string;
  ministryId: string | null;
  ministry: string | null;
}

/** Lembrete do mês: descrição e responsável opcional, sem data */
export interface ScheduleReminder {
  id: string;
  title: string;
  ministryId: string | null;
  ministry: string | null;
}

export interface ScheduleMonth {
  year: number;
  month: number;
  version: number;
  notes: string | null;
  updatedAt: string | null;
  services: ScheduledService[];
  events: ScheduleEvent[];
  reminders: ScheduleReminder[];
  ministries: { id: string; description: string; active: boolean }[];
  suggestions: string[];
}

export interface ScheduleMonthPayload {
  version: number;
  notes: string | null;
  services: { date: string; regularServiceId: string; tag: string | null; leader: string | null; speaker: string | null }[];
  events: { date: string; startsAt: string | null; title: string; ministryId: string | null }[];
  reminders: { title: string; ministryId: string | null }[];
}

export const WEEKDAY_LABELS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const MONTH_LABELS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
