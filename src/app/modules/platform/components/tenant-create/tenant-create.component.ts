import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastService } from '../../../../core/ui/toast.service';
import { cnpjDigits, formatCnpj } from '../../../../shared/utils/cnpj-mask';
import { TIMEZONES, errorCode, formatDate, inviteUrl } from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';

type Step = 1 | 2 | 3;

const RESERVED_SLUGS = ['www', 'api', 'app', 'admin', 'platform', 'auth', 'static'];

/** Sugere um identificador a partir do nome: minúsculas, sem acento, hífen entre palavras */
export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

@Component({
  selector: 'app-platform-tenant-create',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './tenant-create.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantCreateComponent {
  private readonly platform = inject(PlatformService);
  private readonly context = inject(PlatformContextService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly timezones = TIMEZONES;
  protected readonly formatDate = formatDate;
  protected readonly step = signal<Step>(1);
  protected readonly saving = signal(false);
  protected readonly created = signal<{ name: string; email: string; link: string; expiresAt: string } | null>(null);
  private slugEdited = false;

  protected readonly tenantForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)] }),
    slug: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(40), Validators.pattern(/^[a-z0-9][a-z0-9-]+$/),
        (control) => RESERVED_SLUGS.includes(control.value) ? { reserved: true } : null],
    }),
    document: new FormControl('', { nonNullable: true }),
    timezone: new FormControl<string>('America/Sao_Paulo', { nonNullable: true }),
  });

  protected readonly adminForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });

  protected onNameInput(): void {
    if (!this.slugEdited) this.tenantForm.controls.slug.setValue(slugify(this.tenantForm.controls.name.value));
  }

  protected onSlugInput(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    this.slugEdited = true;
    const value = input.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
    this.tenantForm.controls.slug.setValue(value);
    input.value = value;
  }

  protected onDocumentInput(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const formatted = formatCnpj(input.value);
    this.tenantForm.controls.document.setValue(formatted);
    input.value = formatted;
  }

  protected invalid(form: 'tenant' | 'admin', control: string): boolean {
    const field = form === 'tenant' ? this.tenantForm.get(control) : this.adminForm.get(control);
    return !!field && field.invalid && (field.touched || field.dirty);
  }

  protected timezoneLabel(): string {
    const value = this.tenantForm.controls.timezone.value;
    return this.timezones.find((item) => item.value === value)?.label ?? value;
  }

  protected next(): void {
    this.tenantForm.markAllAsTouched();
    if (this.tenantForm.invalid) return;
    this.step.set(2);
  }

  protected back(): void {
    this.step.set(1);
  }

  protected async create(): Promise<void> {
    if (this.saving()) return;
    this.adminForm.markAllAsTouched();
    if (this.tenantForm.invalid) {
      this.step.set(1);
      return;
    }
    if (this.adminForm.invalid) return;
    const tenant = this.tenantForm.getRawValue();
    const admin = this.adminForm.getRawValue();
    this.saving.set(true);
    try {
      const result = await this.platform.createTenant(this.context.token(), {
        name: tenant.name.trim(),
        slug: tenant.slug.trim(),
        document: cnpjDigits(tenant.document),
        timezone: tenant.timezone,
        adminName: admin.name.trim(),
        adminEmail: admin.email.trim().toLowerCase(),
      });
      if (this.destroyRef.destroyed) return;
      this.created.set({
        name: result.tenant.name,
        email: result.invite.email,
        link: inviteUrl(result.invite.token),
        expiresAt: result.invite.expiresAt,
      });
      this.step.set(3);
      this.toast.success('Igreja criada com sucesso.');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      if (errorCode(error) === 'SLUG_TAKEN') {
        this.toast.warning('Este identificador já está em uso. Escolha outro.');
        this.step.set(1);
      } else {
        this.toast.error('Não foi possível criar a igreja. Tente novamente.');
      }
    } finally {
      if (!this.destroyRef.destroyed) this.saving.set(false);
    }
  }

  protected async copyLink(): Promise<void> {
    const created = this.created();
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.link);
      this.toast.success('Link copiado. Guarde-o: ele não será exibido novamente.');
    } catch {
      this.toast.error('Não foi possível copiar automaticamente. Selecione e copie o link exibido.');
    }
  }

  protected finish(): void {
    void this.router.navigate(['/platform/tenants']);
  }
}
