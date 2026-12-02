import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ToastService } from '../../../../core/ui/toast.service';
import { CustomConfirmComponent } from '../../../../shared/components/custom-confirm/custom-confirm.component';
import { formatCnpj } from '../../../../shared/utils/cnpj-mask';
import { PlatformTenantDetail, TenantStatus } from '../../dtos/platform-tenant.dto';
import {
  TENANT_STATUS_LABELS, TIMEZONES, errorCode, formatDate, formatDateTime, formatStorage, inviteUrl,
} from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';

@Component({
  selector: 'app-platform-tenant-detail',
  imports: [ReactiveFormsModule, RouterLink, CustomConfirmComponent],
  templateUrl: './tenant-detail.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantDetailComponent implements OnInit {
  private readonly platform = inject(PlatformService);
  private readonly context = inject(PlatformContextService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly statusDialog = viewChild.required<ElementRef<HTMLDialogElement>>('statusDialog');
  private readonly inviteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('inviteDialog');
  private readonly linkDialog = viewChild.required<ElementRef<HTMLDialogElement>>('linkDialog');
  private readonly revokeConfirm = viewChild.required(CustomConfirmComponent);

  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')), { initialValue: '' });
  protected readonly statusLabels = TENANT_STATUS_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly formatStorage = formatStorage;
  protected readonly tenant = signal<PlatformTenantDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly busy = signal(false);
  protected readonly issuedLink = signal<{ email: string; link: string; expiresAt: string } | null>(null);

  protected readonly statusForm = new FormGroup({
    status: new FormControl<TenantStatus | ''>('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5), Validators.maxLength(2000)] }),
    confirm: new FormControl(false, { nonNullable: true }),
  });

  protected readonly inviteForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });

  protected readonly statusOptions = computed(() => {
    const current = this.tenant()?.status;
    return (Object.keys(TENANT_STATUS_LABELS) as TenantStatus[]).filter((status) => status !== current);
  });
  protected readonly selectedStatus = signal<TenantStatus | ''>('');

  ngOnInit(): void {
    this.statusForm.controls.status.valueChanges.subscribe((status) => {
      this.selectedStatus.set(status);
      this.statusForm.controls.confirm.setValue(false);
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.notFound.set(false);
    try {
      const tenant = await this.platform.getTenant(this.context.token(), this.id());
      if (!this.destroyRef.destroyed) this.tenant.set(tenant);
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.notFound.set(true);
      if (errorCode(error) !== 'NOT_FOUND') this.toast.error('Não foi possível carregar a igreja.');
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected timezoneLabel(value: string): string {
    return TIMEZONES.find((item) => item.value === value)?.label ?? value;
  }

  protected documentLabel(value: string | null | undefined): string {
    return value ? formatCnpj(value) : 'Não informado';
  }

  /** Texto do histórico: o que mudou, a partir do detalhe gravado pela plataforma */
  protected historyText(entry: PlatformTenantDetail['history'][number]): string {
    const detail = entry.detail ?? {};
    switch (entry.action) {
      case 'platform.tenant.created': return 'Igreja criada em teste';
      case 'platform.tenant.status_changed':
        return `${this.statusLabels[String(detail['from'])] ?? detail['from']} → ${this.statusLabels[String(detail['to'])] ?? detail['to']}`
          + (detail['reason'] ? ` · ${String(detail['reason'])}` : '');
      case 'platform.admin_invitation.issued': return `Convite de administrador para ${String(detail['email'] ?? '')}`;
      case 'platform.admin_invitation.revoked': return 'Convite de administrador revogado';
      default: return entry.action;
    }
  }

  protected openStatus(): void {
    this.statusForm.reset({ status: '', reason: '', confirm: false });
    this.statusDialog().nativeElement.showModal();
  }

  protected statusValid(): boolean {
    const { status, reason, confirm } = this.statusForm.getRawValue();
    return !!status && reason.trim().length >= 5 && (status !== 'CANCELLED' || confirm);
  }

  protected async saveStatus(): Promise<void> {
    const tenant = this.tenant();
    this.statusForm.markAllAsTouched();
    if (!tenant || this.busy() || !this.statusValid()) return;
    const { status, reason } = this.statusForm.getRawValue();
    await this.run(async () => {
      this.tenant.set(await this.platform.setTenantStatus(this.context.token(), tenant.id, status as TenantStatus, reason.trim()));
      this.statusDialog().nativeElement.close();
      this.toast.success(`Status alterado para ${this.statusLabels[status]}.`);
    });
  }

  protected openInvite(): void {
    const pending = this.tenant()?.pendingInvitation;
    this.inviteForm.reset({ name: pending?.name ?? '', email: pending?.email ?? '' });
    this.inviteDialog().nativeElement.showModal();
  }

  protected async issueInvite(): Promise<void> {
    const tenant = this.tenant();
    this.inviteForm.markAllAsTouched();
    if (!tenant || this.busy() || this.inviteForm.invalid) return;
    const { name, email } = this.inviteForm.getRawValue();
    await this.run(async () => {
      const result = await this.platform.issueAdminInvitation(this.context.token(), tenant.id,
        { name: name.trim(), email: email.trim().toLowerCase() });
      this.inviteDialog().nativeElement.close();
      this.issuedLink.set({ email: result.invitation.email, link: inviteUrl(result.invitation.token), expiresAt: result.invitation.expiresAt });
      this.linkDialog().nativeElement.showModal();
      this.tenant.set(await this.platform.getTenant(this.context.token(), tenant.id));
    });
  }

  protected askRevoke(): void {
    if (this.tenant()?.pendingInvitation && !this.busy()) this.revokeConfirm().open();
  }

  protected async revokeInvite(): Promise<void> {
    const tenant = this.tenant();
    const pending = tenant?.pendingInvitation;
    if (!tenant || !pending || this.busy()) return;
    await this.run(async () => {
      this.tenant.set(await this.platform.revokeAdminInvitation(this.context.token(), tenant.id, pending.id));
      this.revokeConfirm().close();
      this.toast.success('Convite revogado.');
    });
  }

  protected async copyLink(): Promise<void> {
    const issued = this.issuedLink();
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.link);
      this.toast.success('Link copiado. Guarde-o: ele não será exibido novamente.');
    } catch {
      this.toast.error('Não foi possível copiar automaticamente. Selecione e copie o link exibido.');
    }
  }

  protected closeLink(): void {
    this.linkDialog().nativeElement.close();
    this.issuedLink.set(null);
  }

  protected close(dialog: HTMLDialogElement): void {
    if (!this.busy()) dialog.close();
  }

  protected preventWhileBusy(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      this.toast.error(this.errorMessage(errorCode(error)));
      if (errorCode(error) === 'TENANT_HAS_ADMIN' || errorCode(error) === 'NOT_FOUND') await this.load();
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  private errorMessage(code: string | null): string {
    switch (code) {
      case 'TENANT_HAS_ADMIN': return 'A igreja já tem administrador ativo. Ele convida os demais usuários.';
      case 'TENANT_CANCELLED_IRREVERSIBLE': return 'Igreja cancelada não pode mudar de status.';
      case 'REASON_REQUIRED': return 'Informe o motivo (mínimo 5 caracteres).';
      case 'NOT_FOUND': return 'O registro não existe mais. A página foi atualizada.';
      case 'MFA_REQUIRED': return 'Confirme a verificação em duas etapas para continuar.';
      default: return 'Não foi possível concluir a operação. Tente novamente.';
    }
  }
}
