import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContextService } from '../../../../core/tenant/services/tenant-context.service';
import { ToastService } from '../../../../core/ui/toast.service';
import { formatPhoneMask } from '../../../../shared/utils/phone-mask';
import { Profile, ProfileContact } from '../../models/profile';
import { AVATAR_MAX_BYTES, AVATAR_TYPES, ProfileService } from '../../services/profile.service';

interface ViaCepAddress {
  erro?: boolean;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

export const BRAZIL_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './profile.component.html',
  styleUrls: ['../account.scss', './profile-avatar.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileComponent implements OnInit {
  readonly token = input.required<string>();
  readonly tenantId = input.required<string>();
  readonly tenantSlug = input.required<string>();

  private readonly service = inject(ProfileService);
  private readonly context = inject(TenantContextService);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly states = BRAZIL_STATES;
  protected readonly today = new Date().toLocaleDateString('en-CA');
  protected readonly statusLabels: Record<string, string> = {
    ACTIVE: 'Ativo', INACTIVE: 'Inativo', TRANSFERRED: 'Transferido', DECEASED: 'Falecido',
  };

  protected formatDate(value: string | null): string {
    if (!value) return 'Não informado';
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  protected readonly profile = signal<Profile | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly zipLoading = signal(false);
  protected readonly zipError = signal('');
  protected readonly avatarUrl = this.context.avatarUrl;
  protected readonly avatarBusy = signal(false);
  protected readonly avatarError = signal('');
  protected readonly avatarAccept = AVATAR_TYPES.join(',');
  private zipLookupRequest = 0;

  protected readonly form = new FormGroup({
    displayName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(254)] }),
    phone: text(40),
    gender: text(40),
    birthDate: new FormControl('', { nonNullable: true }),
    zipCode: text(20),
    street: text(200),
    number: text(30),
    complement: text(120),
    neighborhood: text(120),
    city: text(120),
    state: text(40),
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const profile = await this.service.get(this.token(), this.tenantId());
      if (this.destroyRef.destroyed) return;
      this.apply(profile);
    } catch {
      if (!this.destroyRef.destroyed) this.loadError.set(true);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  /** Descarta as alterações não salvas */
  protected cancel(): void {
    const profile = this.profile();
    if (profile) this.apply(profile);
  }

  protected async save(): Promise<void> {
    const profile = this.profile();
    if (!profile || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    const blank = (field: string) => field.trim() || null;
    const contact: ProfileContact | undefined = profile.member
      ? {
          email: blank(value.email),
          phone: blank(value.phone),
          gender: blank(value.gender),
          birthDate: blank(value.birthDate),
          zipCode: blank(value.zipCode),
          street: blank(value.street),
          number: blank(value.number),
          complement: blank(value.complement),
          neighborhood: blank(value.neighborhood),
          city: blank(value.city),
          state: blank(value.state),
        }
      : undefined;

    this.saving.set(true);
    try {
      const saved = await this.service.update(this.token(), this.tenantId(), {
        displayName: value.displayName.trim(),
        ...(contact ? { contact } : {}),
      });
      if (this.destroyRef.destroyed) return;
      this.apply(saved);
      this.context.displayName.set(saved.displayName || saved.loginEmail || this.context.displayName());
      this.toast.success('Perfil atualizado.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.toast.error(this.errorMessage(error));
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }

  /** Iniciais do nome de exibição (até duas letras), usadas quando não há foto */
  protected initials(): string {
    const name = (this.profile()?.displayName || this.profile()?.loginEmail || '').trim();
    const words = name.split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0][0];
    return letters.toUpperCase();
  }

  protected async onAvatarSelected(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.avatarBusy()) return;
    this.avatarError.set('');
    if (!AVATAR_TYPES.includes(file.type)) {
      this.avatarError.set('Use uma imagem PNG, JPEG ou WebP.');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      this.avatarError.set('A imagem deve ter até 5 MB.');
      return;
    }
    this.avatarBusy.set(true);
    try {
      const { avatarUpdatedAt } = await this.service.uploadAvatar(this.token(), this.tenantId(), file);
      // Busca a versão processada pela API (recortada e sem metadados)
      const avatar = await this.service.getAvatar(this.token(), this.tenantId());
      if (this.destroyRef.destroyed) return;
      this.context.setAvatar(this.context.current()?.userId ?? '', avatar);
      this.profile.update((profile) => (profile ? { ...profile, avatarUpdatedAt } : profile));
      this.toast.success('Foto de perfil atualizada.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.avatarError.set(this.avatarErrorMessage(error));
    } finally {
      if (!this.destroyRef.destroyed) this.avatarBusy.set(false);
    }
  }

  protected async removeAvatar(): Promise<void> {
    if (this.avatarBusy()) return;
    this.avatarBusy.set(true);
    this.avatarError.set('');
    try {
      await this.service.removeAvatar(this.token(), this.tenantId());
      if (this.destroyRef.destroyed) return;
      this.context.setAvatar(this.context.current()?.userId ?? '', null);
      this.profile.update((profile) => (profile ? { ...profile, avatarUpdatedAt: null } : profile));
      this.toast.success('Foto de perfil removida.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.avatarError.set(this.avatarErrorMessage(error));
    } finally {
      if (!this.destroyRef.destroyed) this.avatarBusy.set(false);
    }
  }

  private avatarErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 413) return 'A imagem deve ter até 5 MB.';
      if (error.status === 400) return error.error?.detail ?? 'Não foi possível ler a imagem enviada.';
      if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
    }
    return 'Não foi possível atualizar a foto. Tente novamente.';
  }

  protected onPhoneInput(event: Event): void {
    const element = event.target;
    if (!(element instanceof HTMLInputElement)) return;
    const value = this.formatPhone(element.value);
    this.form.controls.phone.setValue(value);
    element.value = value;
  }

  protected onZipCodeInput(event: Event): void {
    const element = event.target;
    if (!(element instanceof HTMLInputElement)) return;
    const formatted = this.formatZipCode(element.value);
    this.form.controls.zipCode.setValue(formatted);
    element.value = formatted;
    void this.lookupZipCode(formatted);
  }

  protected invalid(control: keyof typeof this.form.controls): boolean {
    const field = this.form.controls[control];
    return field.invalid && (field.touched || field.dirty);
  }

  private apply(profile: Profile): void {
    this.profile.set(profile);
    const member = profile.member;
    this.form.reset({
      displayName: profile.displayName ?? '',
      email: member?.email ?? '',
      phone: this.formatPhone(member?.phone ?? ''),
      gender: member?.gender ?? '',
      birthDate: member?.birthDate ?? '',
      zipCode: this.formatZipCode(member?.zipCode ?? ''),
      street: member?.street ?? '',
      number: member?.number ?? '',
      complement: member?.complement ?? '',
      neighborhood: member?.neighborhood ?? '',
      city: member?.city ?? '',
      state: member?.state ?? '',
    });
  }

  private async lookupZipCode(zipCode: string): Promise<void> {
    const request = ++this.zipLookupRequest;
    const digits = zipCode.replace(/\D/g, '');
    if (digits.length !== 8) {
      this.zipLoading.set(false);
      this.zipError.set('');
      return;
    }
    this.zipLoading.set(true);
    this.zipError.set('');
    try {
      const address = await firstValueFrom(this.http.get<ViaCepAddress>(`https://viacep.com.br/ws/${digits}/json/`));
      if (request !== this.zipLookupRequest) return;
      if (address.erro) {
        this.zipError.set('CEP não encontrado.');
        return;
      }
      this.form.patchValue({
        street: address.logradouro ?? '',
        neighborhood: address.bairro ?? '',
        city: address.localidade ?? '',
        state: address.uf ?? '',
      });
    } catch {
      if (request === this.zipLookupRequest) this.zipError.set('Não foi possível consultar o CEP.');
    } finally {
      if (request === this.zipLookupRequest) this.zipLoading.set(false);
    }
  }

  private formatPhone(value: string): string {
    if (!value) return '';
    const formatted = formatPhoneMask(value);
    return formatted === '—' ? '' : formatted;
  }

  private formatZipCode(value: string): string {
    const digits = value.replace(/\D/g, '').slice(0, 8);
    return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.error?.code === 'MEMBER_NOT_LINKED') return 'Seu acesso não está vinculado a um cadastro de membro.';
      if (error.status === 400) return 'Revise os campos destacados.';
      if (error.status === 401) return 'Sua sessão expirou. Entre novamente.';
      if (error.status === 403) return 'Você não tem acesso a esta igreja ou precisa confirmar a autenticação em duas etapas.';
    }
    return 'Não foi possível salvar o perfil. Tente novamente.';
  }
}
