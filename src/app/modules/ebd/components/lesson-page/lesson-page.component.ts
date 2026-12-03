import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canTakeEbdAttendance } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { ATTENDANCE_LABELS, AttendanceStatus, LESSON_STATUS_LABELS, LessonDetail, nextAttendance } from '../../models/ebd';
import { EbdAuth, EbdService, ebdError, formatDate, todayIso } from '../../services/ebd.service';

interface Mark {
  /** null = ainda sem marcação (ao finalizar, entra como falta) */
  status: AttendanceStatus | null;
  note: string;
}

/**
 * Aula e chamada. A lista parte sem marcação; cada toque alterna Presente → Falta → Justificada.
 * Ao finalizar, quem ficou sem marcação entra como falta.
 */
@Component({
  selector: 'app-lesson-page',
  imports: [RouterLink, ReactiveFormsModule, CustomConfirmComponent],
  templateUrl: './lesson-page.component.html',
  styleUrls: ['../ebd.scss', './lesson-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonPageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cancelDialog = viewChild.required<CustomConfirmComponent>('cancelDialog');
  private readonly finalizeDialog = viewChild.required<CustomConfirmComponent>('finalizeDialog');

  protected readonly formatDate = formatDate;
  protected readonly attendanceLabels = ATTENDANCE_LABELS;
  protected readonly lessonLabels = LESSON_STATUS_LABELS;

  protected readonly tenant = this.context.current;
  protected readonly lessonId = this.route.snapshot.paramMap.get('lessonId') ?? '';
  protected readonly canAttend = computed(() => canTakeEbdAttendance(this.tenant()?.membership.roles ?? []));
  protected readonly auth = computed<EbdAuth>(() => ({ token: this.tenant()?.accessToken ?? '', tenantId: this.tenant()?.membership.tenantId ?? '' }));

  protected readonly lesson = signal<LessonDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly marks = signal<Record<string, Mark>>({});
  protected readonly visitors = signal(0);
  protected readonly openNote = signal<string | null>(null);
  protected readonly dirty = signal(false);
  protected readonly editingContent = signal(false);

  protected readonly editable = computed(() => {
    const lesson = this.lesson();
    return this.canAttend() && !!lesson && !lesson.periodClosed && lesson.status !== 'CANCELLED';
  });
  protected readonly isFuture = computed(() => (this.lesson()?.lessonDate ?? '') > todayIso());
  protected readonly counts = computed(() => {
    const totals = { PRESENT: 0, ABSENT: 0, JUSTIFIED: 0, UNMARKED: 0 };
    for (const mark of Object.values(this.marks())) totals[mark.status ?? 'UNMARKED']++;
    return totals;
  });

  protected readonly contentForm = new FormGroup({
    lessonDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    number: new FormControl<number | null>(null, [Validators.min(1), Validators.max(999)]),
    title: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    theme: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    bibleText: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    content: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(10000)] }),
  });
  protected readonly cancelReason = new FormControl('', { nonNullable: true });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const lesson = await this.service.getLesson(this.auth(), this.lessonId);
      if (!this.destroyRef.destroyed) this.apply(lesson);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.loadError.set(ebdError(error, 'Não foi possível abrir a aula.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  private apply(lesson: LessonDetail): void {
    this.lesson.set(lesson);
    this.marks.set(Object.fromEntries(lesson.roster.map((row) => [row.studentId, { status: row.status, note: row.note ?? '' }])));
    this.visitors.set(lesson.visitorsCount);
    this.dirty.set(false);
    this.contentForm.reset({
      lessonDate: lesson.lessonDate, number: lesson.number, title: lesson.title ?? '', theme: lesson.theme ?? '',
      bibleText: lesson.bibleText ?? '', content: lesson.content ?? '',
    });
  }

  // ---------------------------------------------------------------- chamada
  protected toggle(studentId: string): void {
    if (!this.editable() || this.lesson()?.status !== 'HELD') return;
    const current = this.marks()[studentId];
    this.marks.set({ ...this.marks(), [studentId]: { ...current, status: nextAttendance(current.status) } });
    this.dirty.set(true);
  }

  /** Marca como presentes todos que ainda estão sem marcação */
  protected markRemainingPresent(): void {
    const marks = { ...this.marks() };
    for (const [studentId, mark] of Object.entries(marks)) if (!mark.status) marks[studentId] = { ...mark, status: 'PRESENT' };
    this.marks.set(marks);
    this.dirty.set(true);
  }

  /** Finalizar: se houver aluno sem marcação, confirma antes (ele entra como falta) */
  protected finalize(): void {
    if (this.counts().UNMARKED) this.finalizeDialog().open();
    else void this.saveAttendance(true);
  }

  protected async confirmFinalize(): Promise<void> {
    await this.saveAttendance(true);
    this.finalizeDialog().close();
  }

  protected setNote(studentId: string, note: string): void {
    this.marks.set({ ...this.marks(), [studentId]: { ...this.marks()[studentId], note } });
    this.dirty.set(true);
  }

  protected changeVisitors(delta: number): void {
    this.visitors.set(Math.max(0, Math.min(999, this.visitors() + delta)));
    this.dirty.set(true);
  }

  protected async saveAttendance(finalize: boolean): Promise<void> {
    const lesson = this.lesson();
    if (!lesson || this.busy()) return;
    const items = Object.entries(this.marks())
      .filter((entry): entry is [string, Mark & { status: AttendanceStatus }] => entry[1].status !== null)
      .map(([studentId, mark]) => ({ studentId, status: mark.status, note: mark.note.trim() || null }));
    this.busy.set(true);
    try {
      const saved = await this.service.saveAttendance(this.auth(), lesson.id, { items, visitorsCount: this.visitors(), finalize });
      this.apply(saved);
      this.toast.success(finalize && !lesson.attendanceClosed ? 'Chamada finalizada.' : lesson.attendanceClosed ? 'Chamada corrigida.' : 'Chamada salva.');
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar a chamada.'));
    } finally {
      this.busy.set(false);
    }
  }

  // ---------------------------------------------------------------- aula
  protected async hold(): Promise<void> {
    const lesson = this.lesson();
    if (!lesson) return;
    this.busy.set(true);
    try {
      this.apply(await this.service.holdLesson(this.auth(), lesson.id));
      this.toast.success('Aula marcada como realizada. Faça a chamada abaixo.');
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível marcar a aula.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected askCancel(): void {
    this.cancelReason.reset('');
    this.cancelDialog().open();
  }

  protected async cancel(): Promise<void> {
    const lesson = this.lesson();
    const reason = this.cancelReason.value.trim();
    if (!lesson) return;
    if (reason.length < 5) {
      this.toast.warning('Informe o motivo (ao menos 5 letras).');
      return;
    }
    this.busy.set(true);
    try {
      this.apply(await this.service.cancelLesson(this.auth(), lesson.id, reason));
      this.busy.set(false);
      this.cancelDialog().close();
      this.toast.success('Aula cancelada. Ela não entra na frequência.');
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível cancelar a aula.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveContent(): Promise<void> {
    const lesson = this.lesson();
    if (!lesson || this.contentForm.invalid) {
      this.toast.warning('Confira os campos da aula.');
      return;
    }
    const value = this.contentForm.getRawValue();
    this.busy.set(true);
    try {
      const saved = await this.service.updateLesson(this.auth(), lesson.id, {
        lessonDate: value.lessonDate, number: value.number || null, title: value.title.trim() || null, theme: value.theme.trim() || null,
        bibleText: value.bibleText.trim() || null, content: value.content.trim() || null, version: lesson.version,
      });
      // mantém marcações ainda não salvas
      const marks = this.marks();
      const wasDirty = this.dirty();
      this.apply(saved);
      if (wasDirty) {
        this.marks.set(marks);
        this.dirty.set(true);
      }
      this.editingContent.set(false);
      this.toast.success('Conteúdo da aula salvo.');
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar a aula.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected recentLabel(status: AttendanceStatus): string {
    return status === 'PRESENT' ? 'P' : status === 'ABSENT' ? 'F' : 'J';
  }
}
