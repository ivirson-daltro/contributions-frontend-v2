import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AbsenceAlert, AttendanceStatus, ClassPayload, EbdSettings, ClassSummary, ClassesOverview, EbdClass, EbdPeriod, LessonDetail, LessonPayload,
  Lesson, MemberOption, NoteKind, Paged, PeriodPayload, StudentDetail, StudentListItem, StudentMember, StudentMemberPayload, StudentNote, StudentPayload,
  StudentKind, StudentProgress, TeacherOption, TeacherRole,
} from '../models/ebd';

/** Contexto de chamada: token e igreja */
export interface EbdAuth {
  token: string;
  tenantId: string;
}

@Injectable({ providedIn: 'root' })
export class EbdService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/ebd`;

  // ---------------------------------------------------------------- períodos
  listPeriods(auth: EbdAuth): Promise<EbdPeriod[]> {
    return this.get<EbdPeriod[]>(auth, '/periods');
  }

  createPeriod(auth: EbdAuth, payload: PeriodPayload): Promise<EbdPeriod> {
    return this.send<EbdPeriod>(auth, 'POST', '/periods', payload);
  }

  updatePeriod(auth: EbdAuth, id: string, payload: PeriodPayload): Promise<EbdPeriod> {
    return this.send<EbdPeriod>(auth, 'PUT', `/periods/${encodeURIComponent(id)}`, payload);
  }

  periodAction(auth: EbdAuth, id: string, action: 'activate' | 'close' | 'reopen', reason?: string | null): Promise<EbdPeriod> {
    const body = action === 'activate' ? {} : { reason: reason ?? null };
    return this.send<EbdPeriod>(auth, 'POST', `/periods/${encodeURIComponent(id)}/${action}`, body);
  }

  // ---------------------------------------------------------------- classes
  listClasses(auth: EbdAuth, periodId?: string | null): Promise<ClassesOverview> {
    return this.get<ClassesOverview>(auth, '/classes', { periodId });
  }

  getClass(auth: EbdAuth, id: string): Promise<EbdClass> {
    return this.get<EbdClass>(auth, `/classes/${encodeURIComponent(id)}`);
  }

  createClass(auth: EbdAuth, payload: ClassPayload): Promise<EbdClass> {
    return this.send<EbdClass>(auth, 'POST', '/classes', payload);
  }

  updateClass(auth: EbdAuth, id: string, payload: ClassPayload): Promise<EbdClass> {
    return this.send<EbdClass>(auth, 'PUT', `/classes/${encodeURIComponent(id)}`, payload);
  }

  setTeachers(auth: EbdAuth, id: string, teachers: { memberId: string; role: TeacherRole }[]): Promise<EbdClass> {
    return this.send<EbdClass>(auth, 'PUT', `/classes/${encodeURIComponent(id)}/teachers`, { teachers });
  }

  teacherOptions(auth: EbdAuth): Promise<TeacherOption[]> {
    return this.get<TeacherOption[]>(auth, '/teacher-options');
  }

  classSummary(auth: EbdAuth, id: string, periodId?: string | null): Promise<ClassSummary> {
    return this.get<ClassSummary>(auth, `/classes/${encodeURIComponent(id)}/summary`, { periodId });
  }

  // ---------------------------------------------------------------- alunos e matrículas
  listStudents(auth: EbdAuth, query: { q?: string; classId?: string; periodId?: string; status?: string; kind?: StudentKind; page?: number }): Promise<Paged<StudentListItem>> {
    return this.get<Paged<StudentListItem>>(auth, '/students', { ...query, pageSize: 20 });
  }

  getStudent(auth: EbdAuth, id: string): Promise<StudentDetail> {
    return this.get<StudentDetail>(auth, `/students/${encodeURIComponent(id)}`);
  }

  createStudent(auth: EbdAuth, payload: StudentPayload): Promise<StudentDetail> {
    return this.send<StudentDetail>(auth, 'POST', '/students', payload);
  }

  updateStudent(auth: EbdAuth, id: string, payload: Partial<StudentPayload>): Promise<StudentDetail> {
    return this.send<StudentDetail>(auth, 'PUT', `/students/${encodeURIComponent(id)}`, payload);
  }

  /** Dados básicos do membro vinculado ao aluno (só quem gerencia a EBD) */
  getStudentMember(auth: EbdAuth, id: string): Promise<StudentMember> {
    return this.get<StudentMember>(auth, `/students/${encodeURIComponent(id)}/member`);
  }

  updateStudentMember(auth: EbdAuth, id: string, payload: StudentMemberPayload): Promise<StudentDetail> {
    return this.send<StudentDetail>(auth, 'PUT', `/students/${encodeURIComponent(id)}/member`, payload);
  }

  studentProgress(auth: EbdAuth, id: string): Promise<StudentProgress> {
    return this.get<StudentProgress>(auth, `/students/${encodeURIComponent(id)}/progress`);
  }

  lookupMembers(auth: EbdAuth, q: string): Promise<MemberOption[]> {
    return this.get<MemberOption[]>(auth, '/members/lookup', { q });
  }

  enroll(auth: EbdAuth, payload: { studentId: string; classId: string; periodId: string; enrolledOn?: string }): Promise<{ id: string }> {
    return this.send<{ id: string }>(auth, 'POST', '/enrollments', payload);
  }

  transfer(auth: EbdAuth, enrollmentId: string, classId: string, on: string): Promise<{ id: string }> {
    return this.send<{ id: string }>(auth, 'POST', `/enrollments/${encodeURIComponent(enrollmentId)}/transfer`, { classId, on });
  }

  withdraw(auth: EbdAuth, enrollmentId: string, on: string, note?: string): Promise<{ id: string }> {
    const comment = note?.trim();
    return this.send<{ id: string }>(auth, 'POST', `/enrollments/${encodeURIComponent(enrollmentId)}/withdraw`, comment ? { on, note: comment } : { on });
  }

  // ---------------------------------------------------------------- aulas e chamada
  listLessons(auth: EbdAuth, query: { classId?: string; periodId?: string | null }): Promise<{ periodId: string | null; data: Lesson[] }> {
    return this.get(auth, '/lessons', query);
  }

  getLesson(auth: EbdAuth, id: string): Promise<LessonDetail> {
    return this.get<LessonDetail>(auth, `/lessons/${encodeURIComponent(id)}`);
  }

  createLesson(auth: EbdAuth, payload: LessonPayload & { classId: string; periodId: string }): Promise<LessonDetail> {
    return this.send<LessonDetail>(auth, 'POST', '/lessons', payload);
  }

  updateLesson(auth: EbdAuth, id: string, payload: LessonPayload & { version: number }): Promise<LessonDetail> {
    return this.send<LessonDetail>(auth, 'PUT', `/lessons/${encodeURIComponent(id)}`, payload);
  }

  holdLesson(auth: EbdAuth, id: string): Promise<LessonDetail> {
    return this.send<LessonDetail>(auth, 'POST', `/lessons/${encodeURIComponent(id)}/hold`, {});
  }

  cancelLesson(auth: EbdAuth, id: string, reason: string): Promise<LessonDetail> {
    return this.send<LessonDetail>(auth, 'POST', `/lessons/${encodeURIComponent(id)}/cancel`, { reason });
  }

  saveAttendance(
    auth: EbdAuth, id: string,
    body: { items: { studentId: string; status: AttendanceStatus; note: string | null }[]; visitorsCount: number; finalize: boolean },
  ): Promise<LessonDetail> {
    return this.send<LessonDetail>(auth, 'PUT', `/lessons/${encodeURIComponent(id)}/attendance`, body);
  }

  /** Sem min, a API usa o limiar configurado pela igreja */
  absenceAlerts(auth: EbdAuth, min?: number, classId?: string): Promise<AbsenceAlert[]> {
    return this.get<AbsenceAlert[]>(auth, '/alerts/absences', { min, classId });
  }

  getSettings(auth: EbdAuth): Promise<EbdSettings> {
    return this.get<EbdSettings>(auth, '/settings');
  }

  updateSettings(auth: EbdAuth, settings: EbdSettings): Promise<EbdSettings> {
    return this.send<EbdSettings>(auth, 'PUT', '/settings', settings);
  }

  // ---------------------------------------------------------------- anotações
  listNotes(auth: EbdAuth, studentId: string): Promise<StudentNote[]> {
    return this.get<StudentNote[]>(auth, `/students/${encodeURIComponent(studentId)}/notes`);
  }

  createNote(auth: EbdAuth, studentId: string, payload: { kind: NoteKind; note: string; classId?: string | null }): Promise<{ id: string }> {
    return this.send<{ id: string }>(auth, 'POST', `/students/${encodeURIComponent(studentId)}/notes`, payload);
  }

  updateNote(auth: EbdAuth, id: string, payload: { kind: NoteKind; note: string; version: number }): Promise<{ id: string }> {
    return this.send<{ id: string }>(auth, 'PUT', `/notes/${encodeURIComponent(id)}`, payload);
  }

  removeNote(auth: EbdAuth, id: string, version: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/notes/${encodeURIComponent(id)}`, {
      headers: this.headers(auth), params: new HttpParams().set('version', version),
    }));
  }

  private get<T>(auth: EbdAuth, path: string, query: object = {}): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${this.base}${path}`, { headers: this.headers(auth), params: this.params(query) }));
  }

  private send<T>(auth: EbdAuth, method: 'POST' | 'PUT', path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.request<T>(method, `${this.base}${path}`, { headers: this.headers(auth), body }));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value).trim());
    }
    return params;
  }

  private headers(auth: EbdAuth): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${auth.token}`, 'X-Tenant-Id': auth.tenantId });
  }
}

/** Mensagem para a pessoa a partir do erro da API (as travas do banco já vêm explicadas em `detail`) */
export function ebdError(error: unknown, fallback = 'Não foi possível concluir a operação. Tente novamente.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const code: string = error.error?.code ?? '';
  const detail = typeof error.error?.detail === 'string' ? error.error.detail : '';
  if (error.status === 404) return 'Registro não encontrado ou fora das suas classes.';
  if (code === 'STALE_VERSION') return 'Os dados foram alterados por outra pessoa. Recarregue a página para ver a versão atual.';
  if (code === 'DUPLICATE_NAME' || code.startsWith('EBD_') || code === 'INVALID_REFERENCE') return detail || fallback;
  if (code === 'VALIDATION_ERROR' || error.status === 400) return 'Confira os dados informados.';
  if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (error.status === 403) return 'Você não tem permissão para esta ação.';
  return fallback;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export function formatPct(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

export function ageRange(minAge: number | null, maxAge: number | null): string {
  if (minAge !== null && maxAge !== null) return `${minAge} a ${maxAge} anos`;
  if (minAge !== null) return `${minAge}+ anos`;
  if (maxAge !== null) return `até ${maxAge} anos`;
  return 'Todas as idades';
}

/** Hoje (data local do navegador) no formato AAAA-MM-DD */
export function todayIso(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
