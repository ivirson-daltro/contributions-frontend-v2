import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { canEditEbdStudentMember } from '../../../../core/tenant/tenant-access';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { formatPhoneInput } from '../../../../shared/utils/phone-mask';
import { TYPEAHEAD_MIN_CHARS, Typeahead } from '../../../../shared/utils/typeahead';
import { CHILD_MAX_AGE, MemberOption, StudentDetail, StudentKind, StudentPayload } from '../../models/ebd';
import { EbdAuth, EbdService, ebdError, todayIso } from '../../services/ebd.service';

/** Idade em anos completos numa data (AAAA-MM-DD) */
export function ageAt(birthDate: string | null, today = todayIso()): number | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/**
 * Todo membro já é aluno. Aqui se cadastram, separados, visitantes e crianças (menores de 12 anos).
 * Criança exige nascimento, responsável e consentimento dele (LGPD art. 14). No aluno membro só mudam
 * situação e observações; os dados pessoais são do cadastro de membros (`ebd:edit-member`).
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
  protected readonly kind = signal<StudentKind>('VISITOR');
  protected readonly guardianMember = signal<MemberOption | null>(null);
  protected readonly minChars = TYPEAHEAD_MIN_CHARS;
  protected readonly guardianLookup = new Typeahead<MemberOption>(
    (term) => this.service.lookupMembers(this.auth(), term),
    (error) => this.toast.error(ebdError(error, 'Não foi possível buscar os membros.')),
  );
  protected readonly title = computed(() => {
    if (this.editing()) return 'Editar aluno';
    return this.kind() === 'CHILD' ? 'Nova criança' : 'Novo visitante';
  });
  protected readonly message = computed(() => {
    if (this.kind() === 'MEMBER') return 'Aluno membro: nome, nascimento e telefone vêm do cadastro de membros.';
    if (this.kind() === 'CHILD') return 'Criança que não é membro, menor de 12 anos, com o responsável e o consentimento dele.';
    return 'Visitante: pessoa de 12 anos ou mais que frequenta a EBD sem ser membro.';
  });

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

  // ---------------------------------------------------------------- cadastro do membro
  private readonly context = inject(TenantContextService);
  /** Editando um aluno membro, com permissão `ebd:edit-member` */
  protected readonly canEditMember = computed(() => this.editing()?.kind === 'MEMBER'
    && canEditEbdStudentMember(this.context.current()?.membership));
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
      this.memberEditing.set(false);
      this.toast.success('Cadastro do membro atualizado.');
      this.saved.emit(saved);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o cadastro do membro.'));
    } finally {
      this.memberBusy.set(false);
    }
  }

  /** Novo visitante ou nova criança */
  create(kind: 'VISITOR' | 'CHILD'): void {
    this.reset(null, kind);
  }

  /** Editar o aluno (o tipo vem dele) */
  open(student: StudentDetail): void {
    this.reset(student, student.kind);
  }

  private reset(student: StudentDetail | null, kind: StudentKind): void {
    this.memberEditing.set(false);
    this.editing.set(student);
    this.guardianLookup.reset();
    this.kind.set(kind);
    this.guardianMember.set(student?.guardian.memberId
      ? { id: student.guardian.memberId, name: student.guardian.memberName ?? '', phone: null, birthDate: null, studentId: null } : null);
    this.form.reset({
      name: student?.ownName ?? '', birthDate: kind === 'MEMBER' ? '' : student?.birthDate ?? '', phone: kind === 'MEMBER' ? '' : formatPhoneInput(student?.phone),
      guardianName: student?.guardian.memberId ? '' : student?.guardian.name ?? '',
      guardianPhone: student?.guardian.memberId ? '' : formatPhoneInput(student?.guardian.phone),
      guardianConsent: !!student?.guardian.consentAt, status: student?.status ?? 'ACTIVE', notes: student?.notes ?? '',
    });
    this.dialog().open();
  }

  protected onPhoneInput(event: Event, control: 'phone' | 'guardianPhone'): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const formatted = formatPhoneInput(input.value);
    this.form.controls[control].setValue(formatted);
    input.value = formatted;
  }

  protected pickGuardian(option: MemberOption): void {
    this.guardianMember.set(option);
    this.guardianLookup.reset();
  }

  /** Confere o tipo antes de enviar; devolve o aviso, ou null */
  private problem(kind: 'VISITOR' | 'CHILD', checkAge: boolean): string | null {
    const value = this.form.getRawValue();
    if (!value.name.trim()) return kind === 'CHILD' ? 'Informe o nome da criança.' : 'Informe o nome do visitante.';
    const age = ageAt(value.birthDate || null);
    if (kind === 'VISITOR') {
      return checkAge && age !== null && age <= CHILD_MAX_AGE ? 'Menor de 12 anos é cadastrado como criança, com o responsável.' : null;
    }
    if (age === null) return 'Informe a data de nascimento da criança.';
    if (checkAge && age > CHILD_MAX_AGE) return 'Criança é quem tem menos de 12 anos. A partir dos 12, cadastre como visitante.';
    const guardian = (value.guardianName.trim() && value.guardianPhone.trim()) || this.guardianMember();
    if (!guardian || !value.guardianConsent) return 'Informe o responsável pela criança e registre o consentimento dele.';
    return null;
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    const value = this.form.getRawValue();
    const kind = this.kind();
    const current = this.editing();
    let payload: Partial<StudentPayload>;
    if (kind === 'MEMBER') {
      payload = { status: value.status, notes: value.notes.trim() || null };
    } else {
      const warning = this.problem(kind, !current || current.kind !== kind);
      if (warning) {
        this.toast.warning(warning);
        return;
      }
      const child = kind === 'CHILD';
      payload = {
        kind,
        name: value.name.trim(),
        birthDate: value.birthDate || null,
        phone: value.phone.trim() || null,
        guardianName: child && !this.guardianMember() ? value.guardianName.trim() || null : null,
        guardianPhone: child && !this.guardianMember() ? value.guardianPhone.trim() || null : null,
        guardianMemberId: child ? this.guardianMember()?.id ?? null : null,
        guardianConsent: child && value.guardianConsent,
        status: value.status,
        notes: value.notes.trim() || null,
      };
    }
    this.busy.set(true);
    try {
      const saved = current
        ? await this.service.updateStudent(this.auth(), current.id, payload)
        : await this.service.createStudent(this.auth(), payload as StudentPayload);
      this.busy.set(false);
      this.dialog().close();
      this.toast.success(current ? 'Aluno atualizado.' : kind === 'CHILD' ? 'Criança cadastrada.' : 'Visitante cadastrado.');
      this.saved.emit(saved);
    } catch (error) {
      this.toast.error(ebdError(error, 'Não foi possível salvar o aluno.'));
    } finally {
      this.busy.set(false);
    }
  }
}
