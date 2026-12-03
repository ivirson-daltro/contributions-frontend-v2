import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canManageEbd, canReadEbdNotes, canWriteEbdNotes } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { formatPhoneMask } from '../../../../shared/utils/phone-mask';
import {
  ABSENCE_ALERT_MIN, ATTENDANCE_LABELS, ENROLLMENT_LABELS, NOTE_KIND_LABELS, NoteKind, StudentDetail, StudentNote, StudentProgress,
} from '../../models/ebd';
import { EbdAuth, EbdService, ebdError, formatDate, formatPct } from '../../services/ebd.service';
import { StudentFormComponent } from '../student-form/student-form.component';

@Component({
  selector: 'app-student-page',
  imports: [RouterLink, ReactiveFormsModule, CustomConfirmComponent, StudentFormComponent],
  templateUrl: './student-page.component.html',
  styleUrls: ['../ebd.scss', './student-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentPageComponent implements OnInit {
  private readonly context = inject(TenantContextService);
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly studentForm = viewChild.required(StudentFormComponent);
  private readonly removeDialog = viewChild.required<CustomConfirmComponent>('removeDialog');

  protected readonly formatDate = formatDate;
  protected readonly formatPhone = formatPhoneMask;
  protected readonly formatPct = formatPct;
  protected readonly enrollmentLabels = ENROLLMENT_LABELS;
  protected readonly attendanceLabels = ATTENDANCE_LABELS;
  protected readonly kindLabels = NOTE_KIND_LABELS;
  protected readonly kinds = Object.keys(NOTE_KIND_LABELS) as NoteKind[];
  protected readonly alertMin = signal(ABSENCE_ALERT_MIN);

  protected readonly tenant = this.context.current;
  protected readonly studentId = this.route.snapshot.paramMap.get('studentId') ?? '';
  protected readonly roles = computed(() => this.tenant()?.membership.roles ?? []);
  protected readonly canManage = computed(() => canManageEbd(this.roles()));
  protected readonly canReadNotes = computed(() => canReadEbdNotes(this.roles()));
  protected readonly canWriteNotes = computed(() => canWriteEbdNotes(this.roles()));
  /** Quem gerencia a EBD e lê todas as anotações também pode remover as dos outros */
  protected readonly canRemoveAny = computed(() => this.roles().some((role) => ['TENANT_ADMIN', 'EBD_SUPERINTENDENT'].includes(role)));
  protected readonly auth = computed<EbdAuth>(() => ({ token: this.tenant()?.accessToken ?? '', tenantId: this.tenant()?.membership.tenantId ?? '' }));

  protected readonly student = signal<StudentDetail | null>(null);
  protected readonly progress = signal<StudentProgress | null>(null);
  protected readonly notes = signal<StudentNote[] | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly editingNote = signal<StudentNote | null>(null);
  protected readonly removingNote = signal<StudentNote | null>(null);

  protected readonly noteForm = new FormGroup({
    kind: new FormControl<NoteKind>('GENERAL', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(4000)] }),
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [student, progress, settings] = await Promise.all([
        this.service.getStudent(this.auth(), this.studentId),
        this.service.studentProgress(this.auth(), this.studentId),
        this.service.getSettings(this.auth()),
      ]);
      if (this.destroyRef.destroyed) return;
      this.alertMin.set(settings.absenceAlertMin);
      this.student.set(student);
      this.progress.set(progress);
      if (this.canReadNotes()) await this.loadNotes();
    } catch (error) {
      if (!this.destroyRef.destroyed) this.loadError.set(ebdError(error, 'Não foi possível abrir o aluno.'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  private async loadNotes(): Promise<void> {
    this.notes.set(await this.service.listNotes(this.auth(), this.studentId));
  }

  protected edit(): void {
    const current = this.student();
    if (current) this.studentForm().open(current);
  }

  protected saved(student: StudentDetail): void {
    this.student.set(student);
  }

  protected startEdit(note: StudentNote): void {
    this.editingNote.set(note);
    this.noteForm.reset({ kind: note.kind, note: note.note });
  }

  protected cancelEdit(): void {
    this.editingNote.set(null);
    this.noteForm.reset({ kind: 'GENERAL', note: '' });
  }

  protected async saveNote(): Promise<void> {
    const value = this.noteForm.getRawValue();
    if (!value.note.trim()) {
      this.toast.warning('Escreva a anotação.');
      return;
    }
    this.busy.set(true);
    try {
      const editing = this.editingNote();
      if (editing) await this.service.updateNote(this.auth(), editing.id, { kind: value.kind, note: value.note.trim(), version: editing.version });
      else await this.service.createNote(this.auth(), this.studentId, { kind: value.kind, note: value.note.trim() });
      this.cancelEdit();
      this.toast.success(editing ? 'Anotação atualizada.' : 'Anotação registrada.');
      await this.loadNotes();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar a anotação.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected askRemove(note: StudentNote): void {
    this.removingNote.set(note);
    this.removeDialog().open();
  }

  protected async remove(): Promise<void> {
    const note = this.removingNote();
    if (!note) return;
    this.busy.set(true);
    try {
      await this.service.removeNote(this.auth(), note.id, note.version);
      this.busy.set(false);
      this.removeDialog().close();
      this.toast.success('Anotação removida.');
      await this.loadNotes();
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível remover a anotação.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected recentLabel(status: string): string {
    return status === 'PRESENT' ? 'P' : status === 'ABSENT' ? 'F' : 'J';
  }
}
