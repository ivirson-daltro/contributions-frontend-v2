import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canManageEbd, canMoveSpecialClass, canTakeEbdAttendance } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { TYPEAHEAD_MIN_CHARS, Typeahead } from '../../../../shared/utils/typeahead';
import {
  ABSENCE_ALERT_MIN, ClassCard, ClassSummary, ENROLLMENT_LABELS, EbdClass, EbdPeriod, LESSON_STATUS_LABELS, Lesson, PERIOD_STATUS_LABELS,
  StudentListItem, StudentSummary, TEACHER_ROLE_LABELS, TeacherOption, TeacherRole,
} from '../../models/ebd';
import { EbdAuth, EbdService, ageRange, ebdError, formatDate, formatPct, todayIso } from '../../services/ebd.service';
import { ClassFormComponent } from '../class-form/class-form.component';

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
type EnrollmentAction = { student: StudentSummary; action: 'transfer' | 'withdraw' };

@Component({
  selector: 'app-class-page',
  imports: [RouterLink, ReactiveFormsModule, CustomConfirmComponent, GridActionComponent, ClassFormComponent],
  templateUrl: './class-page.component.html',
  styleUrls: ['../ebd.scss', './class-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClassPageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly classForm = viewChild.required(ClassFormComponent);
  private readonly teachersDialog = viewChild.required<CustomConfirmComponent>('teachersDialog');
  private readonly enrollDialog = viewChild.required<CustomConfirmComponent>('enrollDialog');
  private readonly enrollmentDialog = viewChild.required<CustomConfirmComponent>('enrollmentDialog');

  protected readonly formatDate = formatDate;
  protected readonly formatPct = formatPct;
  protected readonly ageRange = ageRange;
  protected readonly lessonLabels = LESSON_STATUS_LABELS;
  protected readonly enrollmentLabels = ENROLLMENT_LABELS;
  protected readonly periodLabels = PERIOD_STATUS_LABELS;
  protected readonly teacherRoleLabels = TEACHER_ROLE_LABELS;
  protected readonly alertMin = signal(ABSENCE_ALERT_MIN);

  protected readonly tenant = this.context.current;
  protected readonly classId = this.route.snapshot.paramMap.get('classId') ?? '';
  protected readonly access = computed(() => this.tenant()?.membership);
  protected readonly canManage = computed(() => canManageEbd(this.access()));
  protected readonly canAttend = computed(() => canTakeEbdAttendance(this.access()));
  protected readonly canMoveSpecial = computed(() => canMoveSpecialClass(this.access()));
  protected readonly special = computed(() => this.klass()?.kind === 'SPECIAL');
  /** Classe especial: só o superintendente matricula e transfere */
  protected readonly canMoveHere = computed(() => this.canManage() && (!this.special() || this.canMoveSpecial()));
  protected readonly auth = computed<EbdAuth>(() => ({ token: this.tenant()?.accessToken ?? '', tenantId: this.tenant()?.membership.tenantId ?? '' }));

  protected readonly klass = signal<EbdClass | null>(null);
  protected readonly periods = signal<EbdPeriod[]>([]);
  protected readonly periodId = signal<string | null>(null);
  protected readonly period = computed(() => this.periods().find((item) => item.id === this.periodId()) ?? null);
  protected readonly periodOpen = computed(() => this.period()?.status !== 'CLOSED');
  protected readonly summary = signal<ClassSummary | null>(null);
  protected readonly lessons = signal<Lesson[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly activeStudents = computed(() => this.summary()?.students.filter((row) => row.enrollmentStatus === 'ACTIVE' || row.enrollmentStatus === 'COMPLETED') ?? []);
  protected readonly formerStudents = computed(() => this.summary()?.students.filter((row) => row.enrollmentStatus === 'TRANSFERRED' || row.enrollmentStatus === 'WITHDRAWN') ?? []);

  protected readonly lessonForm = new FormGroup({
    lessonDate: new FormControl(todayIso(), { nonNullable: true, validators: [Validators.required] }),
    number: new FormControl<number | null>(null, [Validators.min(1), Validators.max(999)]),
    title: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
  });

  // professores
  protected readonly teacherOptions = signal<TeacherOption[]>([]);
  protected readonly teacherFilter = signal('');
  /** Selecionados primeiro; o filtro ignora acentos e maiúsculas */
  protected readonly visibleTeacherOptions = computed(() => {
    const term = normalize(this.teacherFilter());
    const selected = this.teacherSelection();
    return this.teacherOptions()
      .filter((option) => !term || selected.has(option.memberId) || normalize(option.name).includes(term))
      .sort((a, b) => Number(selected.has(b.memberId)) - Number(selected.has(a.memberId)));
  });
  protected readonly teacherSelection = signal<Map<string, TeacherRole>>(new Map());

  // matrícula
  protected readonly minChars = TYPEAHEAD_MIN_CHARS;
  protected readonly candidates = new Typeahead<StudentListItem>(
    async (term) => (await this.service.listStudents(this.auth(), { q: term, status: 'ACTIVE' })).data,
    (error) => this.toast.error(ebdError(error, 'Não foi possível buscar os alunos.')),
  );
  protected readonly candidate = signal<StudentListItem | null>(null);
  protected readonly enrolledOn = new FormControl(todayIso(), { nonNullable: true });

  // transferência / saída
  protected readonly enrollmentAction = signal<EnrollmentAction | null>(null);
  protected readonly otherClasses = signal<ClassCard[]>([]);
  protected readonly targetClass = new FormControl('', { nonNullable: true });
  protected readonly actionDate = new FormControl(todayIso(), { nonNullable: true });
  protected readonly actionNote = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [klass, periods, settings] = await Promise.all([
        this.service.getClass(this.auth(), this.classId), this.service.listPeriods(this.auth()), this.service.getSettings(this.auth()),
      ]);
      if (this.destroyRef.destroyed) return;
      this.alertMin.set(settings.absenceAlertMin);
      this.klass.set(klass);
      this.periods.set(periods);
      await this.loadPeriod(this.periodId());
    } catch (error) {
      if (!this.destroyRef.destroyed) this.loadError.set(ebdError(error, 'Não foi possível abrir a classe.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async loadPeriod(periodId: string | null): Promise<void> {
    const [summary, lessons] = await Promise.all([
      this.service.classSummary(this.auth(), this.classId, periodId),
      this.service.listLessons(this.auth(), { classId: this.classId, periodId }),
    ]);
    if (this.destroyRef.destroyed) return;
    this.periodId.set(summary.periodId);
    this.summary.set(summary);
    this.lessons.set(lessons.data);
  }

  protected async changePeriod(id: string): Promise<void> {
    try {
      await this.loadPeriod(id || null);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível carregar o período.'));
    }
  }

  protected editClass(): void {
    const current = this.klass();
    if (current) this.classForm().open(current);
  }

  protected classSaved(klass: EbdClass): void {
    this.klass.set(klass);
  }

  // ---------------------------------------------------------------- aulas
  protected async createLesson(): Promise<void> {
    const periodId = this.periodId();
    const value = this.lessonForm.getRawValue();
    if (!periodId) {
      this.toast.warning('Crie e inicie um período antes de cadastrar aulas.');
      return;
    }
    if (this.lessonForm.invalid) {
      this.toast.warning('Informe a data da aula.');
      return;
    }
    this.busy.set(true);
    try {
      const lesson = await this.service.createLesson(this.auth(), {
        classId: this.classId, periodId, lessonDate: value.lessonDate, number: value.number || null,
        title: value.title.trim() || null, theme: null, bibleText: null, content: null,
      });
      await this.router.navigate(['../../lessons', lesson.id], { relativeTo: this.route });
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível criar a aula.'));
    } finally {
      this.busy.set(false);
    }
  }

  // ---------------------------------------------------------------- professores
  protected async openTeachers(): Promise<void> {
    try {
      this.teacherOptions.set(await this.service.teacherOptions(this.auth()));
      this.teacherSelection.set(new Map((this.klass()?.teachers ?? []).map((teacher) => [teacher.memberId, teacher.role])));
      this.teacherFilter.set('');
      this.teachersDialog().open();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível carregar os membros.'));
    }
  }

  protected toggleTeacher(memberId: string, checked: boolean): void {
    const next = new Map(this.teacherSelection());
    if (checked) next.set(memberId, next.get(memberId) ?? 'TEACHER');
    else next.delete(memberId);
    this.teacherSelection.set(next);
  }

  protected setTeacherRole(memberId: string, role: TeacherRole): void {
    const next = new Map(this.teacherSelection());
    next.set(memberId, role);
    this.teacherSelection.set(next);
  }

  protected async saveTeachers(): Promise<void> {
    this.busy.set(true);
    try {
      const teachers = [...this.teacherSelection()].map(([memberId, role]) => ({ memberId, role }));
      this.klass.set(await this.service.setTeachers(this.auth(), this.classId, teachers));
      this.busy.set(false);
      this.teachersDialog().close();
      this.toast.success('Professores atualizados.');
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar os professores.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected classLabel(item: ClassCard): string {
    return `${item.name} · ${item.kind === 'SPECIAL' ? 'especial' : ageRange(item.minAge, item.maxAge)}`;
  }

  protected roleNames(option: TeacherOption): string {
    const labels: Record<string, string> = {
      EBD_TEACHER: 'Professor da EBD', EBD_SUPERINTENDENT: 'Superintendente', TENANT_ADMIN: 'Administrador', SECRETARY: 'Secretário',
      TREASURER: 'Tesoureiro', FISCAL: 'Fiscal', PRESIDENT: 'Presidente', RELIGIOUS_EDUCATION: 'Educação religiosa',
    };
    return option.roles.map((role) => labels[role] ?? role).join(', ');
  }

  // ---------------------------------------------------------------- matrículas
  protected openEnroll(): void {
    this.candidates.reset();
    this.candidate.set(null);
    const period = this.period();
    const today = todayIso();
    this.enrolledOn.setValue(period && today < period.startsOn ? period.startsOn : period && today > period.endsOn ? period.endsOn : today);
    this.enrollDialog().open();
  }

  protected pickCandidate(option: StudentListItem): void {
    this.candidate.set(option);
    this.candidates.reset();
  }

  protected async enroll(): Promise<void> {
    const student = this.candidate();
    const periodId = this.periodId();
    if (!student || !periodId) {
      this.toast.warning('Escolha o aluno.');
      return;
    }
    this.busy.set(true);
    try {
      await this.service.enroll(this.auth(), { studentId: student.id, classId: this.classId, periodId, enrolledOn: this.enrolledOn.value });
      this.busy.set(false);
      this.enrollDialog().close();
      this.toast.success(`${student.name} matriculado(a).`);
      await this.loadPeriod(periodId);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível matricular.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async askEnrollmentAction(student: StudentSummary, action: 'transfer' | 'withdraw'): Promise<void> {
    this.enrollmentAction.set({ student, action });
    this.actionDate.setValue(todayIso());
    this.actionNote.setValue('');
    this.targetClass.setValue('');
    if (action === 'transfer') {
      try {
        const overview = await this.service.listClasses(this.auth(), this.periodId());
        // classe especial como destino só para o superintendente; nas de idade, a API confere a faixa
        this.otherClasses.set(overview.classes.filter((item) => item.id !== this.classId && item.active
          && (item.kind !== 'SPECIAL' || this.canMoveSpecial())));
      } catch (error) {
        this.toast.error(ebdError(error, 'Não foi possível carregar as classes.'));
        return;
      }
    }
    this.enrollmentDialog().open();
  }

  protected async confirmEnrollmentAction(): Promise<void> {
    const pending = this.enrollmentAction();
    if (!pending?.student.enrollmentId) return;
    if (pending.action === 'transfer' && !this.targetClass.value) {
      this.toast.warning('Escolha a classe de destino.');
      return;
    }
    this.busy.set(true);
    try {
      if (pending.action === 'transfer') await this.service.transfer(this.auth(), pending.student.enrollmentId, this.targetClass.value, this.actionDate.value);
      else await this.service.withdraw(this.auth(), pending.student.enrollmentId, this.actionDate.value, this.actionNote.value);
      this.busy.set(false);
      this.enrollmentDialog().close();
      this.toast.success(pending.action === 'transfer' ? 'Aluno transferido.' : 'Saída registrada.');
      await this.loadPeriod(this.periodId());
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível concluir.'));
    } finally {
      this.busy.set(false);
    }
  }
}
