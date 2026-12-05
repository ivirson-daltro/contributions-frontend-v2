import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canConfigureEbd, canManageEbd } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { GridActionComponent } from '../../../../shared/components/grid-action/grid-action.component';
import { formatPhoneMask } from '../../../../shared/utils/phone-mask';
import { DataPaginationComponent } from '../../../../shared/components/data-pagination/data-pagination.component';
import {
  ABSENCE_ALERT_MIN, AbsenceAlert, ClassesOverview, EbdClass, EbdPeriod, PERIOD_STATUS_LABELS, Paged, STUDENT_KIND_LABELS, StudentDetail, StudentKind, StudentListItem,
  TEACHER_ROLE_LABELS,
} from '../../models/ebd';
import { EbdAuth, EbdService, ageRange, ebdError, formatDate, formatPct } from '../../services/ebd.service';
import { ClassFormComponent } from '../class-form/class-form.component';
import { StudentFormComponent } from '../student-form/student-form.component';

type Tab = 'classes' | 'students' | 'alerts' | 'periods';
const TABS: Tab[] = ['classes', 'students', 'alerts', 'periods'];
type PeriodAction = 'close' | 'reopen';

@Component({
  selector: 'app-ebd-page',
  imports: [RouterLink, ReactiveFormsModule, CustomConfirmComponent, DataPaginationComponent, GridActionComponent, ClassFormComponent, StudentFormComponent],
  templateUrl: './ebd-page.component.html',
  styleUrls: ['../ebd.scss', './ebd-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EbdPageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly classForm = viewChild.required(ClassFormComponent);
  private readonly studentForm = viewChild.required(StudentFormComponent);
  private readonly periodDialog = viewChild.required<CustomConfirmComponent>('periodDialog');
  private readonly periodActionDialog = viewChild.required<CustomConfirmComponent>('periodActionDialog');

  protected readonly statusLabels = PERIOD_STATUS_LABELS;
  protected readonly teacherRoleLabels = TEACHER_ROLE_LABELS;
  protected readonly alertMin = signal(ABSENCE_ALERT_MIN);
  protected readonly alertMinInput = new FormControl(ABSENCE_ALERT_MIN, { nonNullable: true, validators: [Validators.min(1), Validators.max(20)] });
  protected readonly settingsBusy = signal(false);
  protected readonly formatDate = formatDate;
  protected readonly formatPct = formatPct;
  protected readonly ageRange = ageRange;

  protected readonly tenant = this.context.current;
  protected readonly canManage = computed(() => canManageEbd(this.tenant()?.membership));
  protected readonly canConfigure = computed(() => canConfigureEbd(this.tenant()?.membership));
  protected readonly auth = computed<EbdAuth>(() => ({ token: this.tenant()?.accessToken ?? '', tenantId: this.tenant()?.membership.tenantId ?? '' }));
  protected readonly tab = signal<Tab>('classes');

  protected readonly periods = signal<EbdPeriod[]>([]);
  protected readonly selectedPeriod = signal<string | null>(null);
  protected readonly overview = signal<ClassesOverview | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');

  protected readonly students = signal<Paged<StudentListItem> | null>(null);
  protected readonly studentQuery = signal('');
  protected readonly studentKind = signal<StudentKind | null>(null);
  protected readonly studentKindLabels = STUDENT_KIND_LABELS;
  protected readonly studentKindOptions: { value: StudentKind | null; label: string }[] = [
    { value: null, label: 'Todos' }, { value: 'MEMBER', label: 'Membros' }, { value: 'VISITOR', label: 'Visitantes' }, { value: 'CHILD', label: 'Crianças' },
  ];
  protected readonly alerts = signal<AbsenceAlert[] | null>(null);

  protected readonly periodBusy = signal(false);
  protected readonly editingPeriod = signal<EbdPeriod | null>(null);
  protected readonly periodAction = signal<{ period: EbdPeriod; action: PeriodAction } | null>(null);
  protected readonly periodForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    startsOn: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    endsOn: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    notes: new FormControl('', { nonNullable: true }),
  });
  protected readonly reason = new FormControl('', { nonNullable: true });

  ngOnInit(): void {
    const tab = this.route.snapshot.queryParamMap.get('tab') as Tab | null;
    this.tab.set(tab && TABS.includes(tab) && (tab !== 'periods' || this.canManage()) ? tab : 'classes');
    void this.loadPeriods();
    void this.loadTab();
  }

  protected selectTab(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab === 'classes' ? null : tab }, replaceUrl: true });
    void this.loadTab();
  }

  private loadTab(): Promise<void> {
    switch (this.tab()) {
      case 'students': return this.loadStudents(1);
      case 'alerts': return this.loadAlerts();
      case 'periods': return this.loadPeriods();
      default: return this.loadClasses();
    }
  }

  private async run(task: () => Promise<void>, message: string): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      await task();
    } catch (error) {
      if (!this.destroyRef.destroyed) this.loadError.set(ebdError(error, message));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected async loadPeriods(): Promise<void> {
    try {
      this.periods.set(await this.service.listPeriods(this.auth()));
    } catch (error) {
      if (this.tab() === 'periods') this.loadError.set(ebdError(error, 'Não foi possível carregar os períodos.'));
    }
  }

  protected loadClasses(): Promise<void> {
    return this.run(async () => {
      const overview = await this.service.listClasses(this.auth(), this.selectedPeriod());
      this.overview.set(overview);
      this.setAlertMin(overview.settings.absenceAlertMin);
      if (!this.selectedPeriod() && overview.period) this.selectedPeriod.set(overview.period.id);
    }, 'Não foi possível carregar as classes.');
  }

  protected changePeriod(id: string): void {
    this.selectedPeriod.set(id || null);
    void this.loadClasses();
  }

  protected loadStudents(page: number): Promise<void> {
    return this.run(async () => {
      this.students.set(await this.service.listStudents(this.auth(), { q: this.studentQuery(), kind: this.studentKind() ?? undefined, page }));
    }, 'Não foi possível carregar os alunos.');
  }

  protected filterStudents(kind: StudentKind | null): void {
    this.studentKind.set(kind);
    void this.loadStudents(1);
  }

  protected searchStudents(term: string): void {
    this.studentQuery.set(term.trim());
    void this.loadStudents(1);
  }

  protected loadAlerts(): Promise<void> {
    return this.run(async () => {
      const [settings, alerts] = await Promise.all([this.service.getSettings(this.auth()), this.service.absenceAlerts(this.auth())]);
      this.setAlertMin(settings.absenceAlertMin);
      this.alerts.set(alerts);
    }, 'Não foi possível carregar os alertas.');
  }

  private setAlertMin(value: number): void {
    this.alertMin.set(value);
    this.alertMinInput.setValue(value);
  }

  /** Limiar de faltas seguidas do alerta, por igreja (superintendente ou administrador) */
  protected async saveAlertMin(): Promise<void> {
    const value = Number(this.alertMinInput.value);
    if (!Number.isInteger(value) || value < 1 || value > 20) {
      this.toast.warning('Use um número de 1 a 20.');
      return;
    }
    this.settingsBusy.set(true);
    try {
      const settings = await this.service.updateSettings(this.auth(), { absenceAlertMin: value });
      this.setAlertMin(settings.absenceAlertMin);
      this.toast.success(`Alerta a partir de ${settings.absenceAlertMin} faltas seguidas.`);
      this.alerts.set(await this.service.absenceAlerts(this.auth()));
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o ajuste.'));
    } finally {
      this.settingsBusy.set(false);
    }
  }

  protected rangeText(meta: { page: number; pageSize: number; total: number }): string {
    if (!meta.total) return 'Nenhum aluno';
    const start = (meta.page - 1) * meta.pageSize + 1;
    return `${start}–${Math.min(meta.total, meta.page * meta.pageSize)} de ${meta.total} alunos`;
  }

  protected pageCount(meta: { pageSize: number; total: number }): number {
    return Math.max(1, Math.ceil(meta.total / meta.pageSize));
  }

  protected teacherNames(klass: EbdClass): string {
    return klass.teachers.map((teacher) => teacher.name).join(', ') || 'Sem professor';
  }

  // ---------------------------------------------------------------- classes e alunos
  protected newClass(): void {
    this.classForm().open();
  }

  protected classSaved(klass: EbdClass): void {
    void this.router.navigate(['classes', klass.id], { relativeTo: this.route });
  }

  protected newStudent(kind: 'VISITOR' | 'CHILD'): void {
    this.studentForm().create(kind);
  }

  protected studentSaved(student: StudentDetail): void {
    void this.router.navigate(['students', student.id], { relativeTo: this.route });
  }

  // ---------------------------------------------------------------- períodos
  protected openPeriod(period: EbdPeriod | null): void {
    this.editingPeriod.set(period);
    this.periodForm.reset({ name: period?.name ?? '', startsOn: period?.startsOn ?? '', endsOn: period?.endsOn ?? '', notes: period?.notes ?? '' });
    this.periodDialog().open();
  }

  protected async savePeriod(): Promise<void> {
    const value = this.periodForm.getRawValue();
    if (this.periodForm.invalid || !value.name.trim()) {
      this.toast.warning('Informe o nome e as datas do período.');
      return;
    }
    if (value.endsOn < value.startsOn) {
      this.toast.warning('A data final deve ser igual ou posterior à inicial.');
      return;
    }
    const payload = { name: value.name.trim(), startsOn: value.startsOn, endsOn: value.endsOn, notes: value.notes.trim() || null };
    this.periodBusy.set(true);
    try {
      const current = this.editingPeriod();
      if (current) await this.service.updatePeriod(this.auth(), current.id, payload);
      else await this.service.createPeriod(this.auth(), payload);
      this.periodBusy.set(false);
      this.periodDialog().close();
      this.toast.success(current ? 'Período atualizado.' : 'Período criado. Inicie-o quando as aulas começarem.');
      await this.loadPeriods();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o período.'));
    } finally {
      this.periodBusy.set(false);
    }
  }

  protected async activate(period: EbdPeriod): Promise<void> {
    try {
      await this.service.periodAction(this.auth(), period.id, 'activate');
      this.toast.success(`Período “${period.name}” iniciado.`);
      await this.loadPeriods();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível iniciar o período.'));
    }
  }

  protected askPeriodAction(period: EbdPeriod, action: PeriodAction): void {
    this.periodAction.set({ period, action });
    this.reason.reset('');
    this.periodActionDialog().open();
  }

  protected async confirmPeriodAction(): Promise<void> {
    const pending = this.periodAction();
    if (!pending || this.periodBusy()) return;
    const reason = this.reason.value.trim();
    if (pending.action === 'reopen' && reason.length < 5) {
      this.toast.warning('Informe o motivo da reabertura (ao menos 5 letras).');
      return;
    }
    if (reason && reason.length < 5) {
      this.toast.warning('O motivo precisa ter ao menos 5 letras.');
      return;
    }
    this.periodBusy.set(true);
    try {
      await this.service.periodAction(this.auth(), pending.period.id, pending.action, reason || null);
      this.periodBusy.set(false);
      this.periodActionDialog().close();
      this.toast.success(pending.action === 'close' ? 'Período encerrado. Aulas e chamadas ficaram travadas.' : 'Período reaberto.');
      await this.loadPeriods();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível concluir.'));
    } finally {
      this.periodBusy.set(false);
    }
  }

  protected studentContact(student: StudentListItem): string {
    if (student.phone) return formatPhoneMask(student.phone);
    if (!student.guardianName && !student.guardianPhone) return '—';
    const phone = student.guardianPhone ? formatPhoneMask(student.guardianPhone) : null;
    return `Resp.: ${[student.guardianName, phone].filter(Boolean).join(' · ')}`;
  }

  protected contact(alert: AbsenceAlert): string {
    if (alert.phone) return formatPhoneMask(alert.phone);
    if (alert.guardianPhone) return `${alert.guardianName ?? 'Responsável'}: ${formatPhoneMask(alert.guardianPhone)}`;
    return 'Sem telefone';
  }
}
