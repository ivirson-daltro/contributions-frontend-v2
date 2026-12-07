import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canWriteSchedule, hasPermission } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { MONTH_LABELS, ScheduleMonth, ScheduleMonthPayload, WEEKDAY_LABELS } from '../../models/schedule';
import { ScheduleService, calendarFileName, dayMonth, scheduleError, weekdayOf } from '../../services/schedule.service';

/** Linha editável de culto regular numa data */
interface ServiceRow {
  date: string;
  regularServiceId: string | null;
  name: string;
  startsAt: string | null;
  hasMessage: boolean;
  tag: string;
  leader: string;
  speaker: string;
}

/** Linha editável de atividade (com data) ou lembrete (sem data); responsável opcional */
interface EventRow {
  key: number;
  date: string;
  startsAt: string;
  title: string;
  ministryId: string;
}

interface ReminderRow {
  key: number;
  title: string;
  ministryId: string;
}

interface DateGroup {
  date: string;
  label: string;
  rows: ServiceRow[];
}

const pad = (value: number) => String(value).padStart(2, '0');
const text = (value: string) => value.trim() || null;

@Component({
  selector: 'app-schedule-page',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './schedule-page.component.html',
  styleUrl: './schedule-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchedulePageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(ScheduleService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request = 0;
  private eventKey = 0;

  protected readonly tenant = this.context.current;
  protected readonly canWrite = computed(() => canWriteSchedule(this.tenant()?.membership));
  protected readonly canConfigure = computed(() => hasPermission(this.tenant()?.membership, 'tenant-settings:write'));
  protected readonly period = signal<{ year: number; month: number }>(currentPeriod());
  protected readonly periodLabel = computed(() => `${MONTH_LABELS[this.period().month - 1]} de ${this.period().year}`);
  protected readonly monthBounds = computed(() => {
    const { year, month } = this.period();
    return { min: `${year}-${pad(month)}-01`, max: `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}` };
  });

  protected readonly data = signal<ScheduleMonth | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly reportLoading = signal(false);
  protected readonly dirty = signal(false);
  protected readonly error = signal('');

  protected notes = '';
  protected readonly groups = signal<DateGroup[]>([]);
  protected readonly events = signal<EventRow[]>([]);
  protected readonly reminders = signal<ReminderRow[]>([]);
  protected readonly ministries = computed(() => this.data()?.ministries ?? []);

  ngOnInit(): void {
    const param = this.route.snapshot.queryParamMap.get('month') ?? '';
    const match = /^(\d{4})-(\d{2})$/.exec(param);
    if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) this.period.set({ year: Number(match[1]), month: Number(match[2]) });
    void this.load();
  }

  protected changeMonth(delta: number): void {
    if (this.dirty() && !window.confirm('As alterações desta escala ainda não foram salvas. Deseja sair mesmo assim?')) return;
    const { year, month } = this.period();
    const index = year * 12 + (month - 1) + delta;
    this.period.set({ year: Math.floor(index / 12), month: (index % 12) + 1 });
    const value = `${this.period().year}-${pad(this.period().month)}`;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { month: value }, replaceUrl: true });
    void this.load();
  }

  protected async load(): Promise<void> {
    const tenant = this.tenant();
    if (!tenant) return;
    const id = ++this.request;
    const { year, month } = this.period();
    this.loading.set(true);
    this.loadError.set('');
    this.error.set('');
    try {
      const data = await this.service.getMonth(tenant.accessToken, tenant.membership.tenantId, year, month);
      if (id !== this.request || this.destroyRef.destroyed) return;
      this.apply(data);
    } catch (error) {
      if (id !== this.request || this.destroyRef.destroyed) return;
      this.data.set(null);
      this.loadError.set(scheduleError(error, 'Não foi possível carregar a escala do mês.'));
    } finally {
      if (id === this.request && !this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  private apply(data: ScheduleMonth): void {
    this.data.set(data);
    this.notes = data.notes ?? '';
    const groups: DateGroup[] = [];
    for (const service of data.services) {
      const row: ServiceRow = {
        date: service.date, regularServiceId: service.regularServiceId, name: service.name, startsAt: service.startsAt, hasMessage: service.hasMessage,
        tag: service.tag ?? '', leader: service.leader ?? '', speaker: service.speaker ?? '',
      };
      const last = groups.at(-1);
      if (last?.date === service.date) last.rows.push(row);
      else groups.push({ date: service.date, label: `${dayMonth(service.date)} · ${WEEKDAY_LABELS[weekdayOf(service.date)]}`, rows: [row] });
    }
    this.groups.set(groups);
    this.events.set(data.events.map((event) => ({
      key: ++this.eventKey, date: event.date, startsAt: event.startsAt ?? '', title: event.title, ministryId: event.ministryId ?? '',
    })));
    this.reminders.set(data.reminders.map((reminder) => ({ key: ++this.eventKey, title: reminder.title, ministryId: reminder.ministryId ?? '' })));
    this.dirty.set(false);
  }

  protected touch(): void {
    if (this.canWrite()) this.dirty.set(true);
  }

  protected addEvent(): void {
    this.events.update((rows) => [...rows, { key: ++this.eventKey, date: this.monthBounds().min, startsAt: '', title: '', ministryId: '' }]);
    this.dirty.set(true);
  }

  protected removeEvent(row: EventRow): void {
    this.events.update((rows) => rows.filter((item) => item !== row));
    this.dirty.set(true);
  }

  protected addReminder(): void {
    this.reminders.update((rows) => [...rows, { key: ++this.eventKey, title: '', ministryId: '' }]);
    this.dirty.set(true);
  }

  protected removeReminder(row: ReminderRow): void {
    this.reminders.update((rows) => rows.filter((item) => item !== row));
    this.dirty.set(true);
  }

  protected async save(): Promise<void> {
    const tenant = this.tenant();
    const data = this.data();
    if (!tenant || !data || this.saving() || !this.canWrite()) return;
    const problem = this.validate();
    this.error.set(problem);
    if (problem) return;
    const payload: ScheduleMonthPayload = {
      version: data.version,
      notes: text(this.notes),
      services: this.groups().flatMap((group) => group.rows)
        .filter((row) => row.regularServiceId && (row.tag.trim() || row.leader.trim() || (row.hasMessage && row.speaker.trim())))
        .map((row) => ({ date: row.date, regularServiceId: row.regularServiceId!, tag: text(row.tag), leader: text(row.leader), speaker: row.hasMessage ? text(row.speaker) : null })),
      events: [...this.events()]
        .sort((a, b) => a.date.localeCompare(b.date) || (a.startsAt || '99').localeCompare(b.startsAt || '99'))
        .map((row) => ({ date: row.date, startsAt: row.startsAt || null, title: row.title.trim(), ministryId: row.ministryId || null })),
      reminders: this.reminders().map((row) => ({ title: row.title.trim(), ministryId: row.ministryId || null })),
    };
    this.saving.set(true);
    try {
      const saved = await this.service.saveMonth(tenant.accessToken, tenant.membership.tenantId, data.year, data.month, payload);
      if (this.destroyRef.destroyed) return;
      this.apply(saved);
      this.toast.success('Escala do mês salva.');
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(scheduleError(error, 'Não foi possível salvar a escala.'));
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }

  private validate(): string {
    const { min, max } = this.monthBounds();
    for (const row of this.events()) {
      if (!row.date || row.date < min || row.date > max) return `Informe uma data de ${this.periodLabel()} em todas as atividades.`;
      if (!row.title.trim()) return 'Informe a descrição de todas as atividades.';
    }
    if (this.reminders().some((row) => !row.title.trim())) return 'Informe a descrição de todos os lembretes.';
    return '';
  }

  protected async report(): Promise<void> {
    const tenant = this.tenant();
    const data = this.data();
    if (!tenant || !data || this.reportLoading()) return;
    if (this.dirty()) {
      this.toast.error('Salve a escala antes de baixar o PDF.');
      return;
    }
    this.reportLoading.set(true);
    try {
      const pdf = await this.service.report(tenant.accessToken, tenant.membership.tenantId, data.year, data.month);
      if (this.destroyRef.destroyed) return;
      if (!pdf.size || !pdf.type.toLowerCase().startsWith('application/pdf')) throw new Error('PDF inválido.');
      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      try {
        link.href = url;
        link.download = calendarFileName(tenant.membership.name, data.year, data.month);
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.toast.error(scheduleError(error, 'Não foi possível gerar o PDF.'));
    } finally {
      if (!this.destroyRef.destroyed) this.reportLoading.set(false);
    }
  }
}

function currentPeriod(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}
