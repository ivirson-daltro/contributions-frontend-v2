import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canEditEbdStudentMember } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { formatPhoneInput } from '../../../../shared/utils/phone-mask';
import { TYPEAHEAD_MIN_CHARS, Typeahead } from '../../../../shared/utils/typeahead';
import { MemberOption, StudentDetail, StudentPayload } from '../../models/ebd';
import { EbdAuth, EbdService, ebdError, todayIso } from '../../services/ebd.service';

/** Idade em anos completos numa data (AAAA-MM-DD) */
export function ageAt(birthDate: string | null, today = todayIso()): number | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/**
 * Cadastro e edição de aluno: membro da igreja (busca por nome) ou pessoa só da EBD com dados mínimos.
 * Menor de 18 anos sem vínculo com membro exige responsável e consentimento (LGPD art. 14).
 */
@Component({
  selector: 'app-student-form',
  imports: [ReactiveFormsModule, CustomConfirmComponent],
  templateUrl: './student-form.component.html',
  styleUrls: ['../ebd.scss', './student-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentFormComponent {
  private readonly service = inject(EbdService);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required(CustomConfirmComponent);

  readonly auth = input.required<EbdAuth>();
  readonly saved = output<StudentDetail>();

  protected readonly editing = signal<StudentDetail | null>(null);
  protected readonly busy = signal(false);
  protected readonly kind = signal<'member' | 'person'>('member');
  protected readonly member = signal<MemberOption | null>(null);
  protected readonly guardianMember = signal<MemberOption | null>(null);
  protected readonly minChars = TYPEAHEAD_MIN_CHARS;
  protected readonly memberLookup = this.lookup();
  protected readonly guardianLookup = this.lookup();

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    birthDate: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(30)] }),
    guardianName: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    guardianPhone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(30)] }),
    guardianConsent: new FormControl(false, { nonNullable: true }),
    status: new FormControl<'ACTIVE' | 'INACTIVE'>('ACTIVE', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });
  private readonly birthDate = signal('');
  protected readonly minor = computed(() => {
    const age = ageAt(this.birthDate() || null);
    return age !== null && age < 18;
  });

  // ---------------------------------------------------------------- cadastro do membro
  private readonly context = inject(TenantContextService);
  /** Editando um aluno que é membro, com o mesmo membro escolhido, e com permissão `ebd:edit-member` */
  protected readonly canEditMember = computed(() => {
    const student = this.editing();
    return !!student?.memberId && this.member()?.id === student.memberId
      && canEditEbdStudentMember(this.context.current()?.membership.roles ?? []);
  });
  protected readonly memberEditing = signal(false);
  protected readonly memberLoading = signal(false);
  protected readonly memberBusy = signal(false);
  protected readonly memberForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    birthDate: new FormControl('', { nonNullable: true }),
    gender: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(40)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(254)] }),
  });

  protected async editMember(): Promise<void> {
    const student = this.editing();
    if (!student || this.memberLoading()) return;
    this.memberLoading.set(true);
    try {
      const member = await this.service.getStudentMember(this.auth(), student.id);
      this.memberForm.reset({
        name: member.name, birthDate: member.birthDate ?? '', gender: member.gender ?? '',
        phone: formatPhoneInput(member.phone), email: member.email ?? '',
      });
      this.memberEditing.set(true);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível carregar o cadastro do membro.'));
    } finally {
      this.memberLoading.set(false);
    }
  }

  protected onMemberPhoneInput(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const formatted = formatPhoneInput(input.value);
    this.memberForm.controls.phone.setValue(formatted);
    input.value = formatted;
  }

  protected async saveMember(): Promise<void> {
    const student = this.editing();
    if (!student || this.memberBusy()) return;
    this.memberForm.markAllAsTouched();
    if (this.memberForm.invalid) {
      this.toast.warning(this.memberForm.controls.name.invalid ? 'Informe o nome do membro.' : 'Confira o e-mail informado.');
      return;
    }
    const value = this.memberForm.getRawValue();
    this.memberBusy.set(true);
    try {
      const saved = await this.service.updateStudentMember(this.auth(), student.id, {
        name: value.name.trim(), birthDate: value.birthDate || null, gender: value.gender || null,
        phone: value.phone.trim() || null, email: value.email.trim() || null,
      });
      this.editing.set(saved);
      this.member.update((current) => current && { ...current, name: saved.memberName ?? saved.name });
      this.memberEditing.set(false);
      this.toast.success('Cadastro do membro atualizado.');
      this.saved.emit(saved);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o cadastro do membro.'));
    } finally {
      this.memberBusy.set(false);
    }
  }

  open(student: StudentDetail | null = null): void {
    this.memberEditing.set(false);
    this.editing.set(student);
    this.memberLookup.reset();
    this.guardianLookup.reset();
    this.kind.set(student && !student.memberId ? 'person' : 'member');
    this.member.set(student?.memberId ? { id: student.memberId, name: student.memberName ?? student.name, phone: null, birthDate: null, studentId: student.id } : null);
    this.guardianMember.set(student?.guardian.memberId
      ? { id: student.guardian.memberId, name: student.guardian.memberName ?? '', phone: null, birthDate: null, studentId: null } : null);
    this.form.reset({
      name: student?.ownName ?? '', birthDate: student?.memberId ? '' : student?.birthDate ?? '', phone: student?.memberId ? '' : formatPhoneInput(student?.phone),
      guardianName: student?.guardian.memberId ? '' : student?.guardian.name ?? '',
      guardianPhone: student?.guardian.memberId ? '' : formatPhoneInput(student?.guardian.phone),
      guardianConsent: !!student?.guardian.consentAt, status: student?.status ?? 'ACTIVE', notes: student?.notes ?? '',
    });
    this.birthDate.set(this.form.controls.birthDate.value);
    this.dialog().open();
  }

  protected onPhoneInput(event: Event, control: 'phone' | 'guardianPhone'): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const formatted = formatPhoneInput(input.value);
    this.form.controls[control].setValue(formatted);
    input.value = formatted;
  }

  protected onBirthDate(): void {
    this.birthDate.set(this.form.controls.birthDate.value);
  }

  protected pick(option: MemberOption, target: 'member' | 'guardian'): void {
    if (target === 'member') {
      this.member.set(option);
      this.memberLookup.reset();
    } else {
      this.guardianMember.set(option);
      this.guardianLookup.reset();
    }
  }

  private lookup(): Typeahead<MemberOption> {
    return new Typeahead<MemberOption>(
      (term) => this.service.lookupMembers(this.auth(), term),
      (error) => this.toast.error(ebdError(error, 'Não foi possível buscar os membros.')),
    );
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    const value = this.form.getRawValue();
    const asMember = this.kind() === 'member';
    if (asMember && !this.member()) {
      this.toast.warning('Busque e escolha o membro.');
      return;
    }
    if (!asMember && !value.name.trim()) {
      this.toast.warning('Informe o nome do aluno.');
      return;
    }
    if (!asMember && this.minor()) {
      const guardian = (value.guardianName.trim() && value.guardianPhone.trim()) || this.guardianMember();
      if (!guardian || !value.guardianConsent) {
        this.toast.warning('Para menor de 18 anos, informe o responsável e registre o consentimento dele.');
        return;
      }
    }
    const payload: StudentPayload = {
      memberId: asMember ? this.member()!.id : null,
      name: asMember ? null : value.name.trim(),
      birthDate: asMember ? null : value.birthDate || null,
      phone: asMember ? null : value.phone.trim() || null,
      guardianName: this.guardianMember() ? null : value.guardianName.trim() || null,
      guardianPhone: this.guardianMember() ? null : value.guardianPhone.trim() || null,
      guardianMemberId: this.guardianMember()?.id ?? null,
      guardianConsent: value.guardianConsent,
      status: value.status,
      notes: value.notes.trim() || null,
    };
    this.busy.set(true);
    try {
      const current = this.editing();
      const saved = current
        ? await this.service.updateStudent(this.auth(), current.id, payload)
        : await this.service.createStudent(this.auth(), payload);
      this.busy.set(false);
      this.dialog().close();
      this.toast.success(current ? 'Aluno atualizado.' : 'Aluno cadastrado.');
      this.saved.emit(saved);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o aluno.'));
    } finally {
      this.busy.set(false);
    }
  }
}
