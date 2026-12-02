import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../../../core/ui/toast.service';
import { AdminAccessAction, PlatformAdmin, errorCode } from '../../models/platform';
import { PlatformContextService } from '../../services/platform-context.service';
import { PlatformService } from '../../services/platform.service';

const ACTION_LABELS: Record<AdminAccessAction, { option: string; confirm: string; done: string }> = {
  SUSPEND: { option: 'Suspender acesso', confirm: 'Confirmar suspensão', done: 'Acesso suspenso.' },
  REACTIVATE: { option: 'Reativar acesso', confirm: 'Confirmar reativação', done: 'Acesso reativado.' },
  REMOVE: { option: 'Remover acesso', confirm: 'Confirmar remoção', done: 'Administrador removido.' },
};

@Component({
  selector: 'app-platform-admins',
  imports: [ReactiveFormsModule],
  templateUrl: './admins.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminsComponent implements OnInit {
  private readonly platform = inject(PlatformService);
  private readonly context = inject(PlatformContextService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly inviteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('inviteDialog');
  private readonly accessDialog = viewChild.required<ElementRef<HTMLDialogElement>>('accessDialog');

  protected readonly actionLabels = ACTION_LABELS;
  protected readonly admins = signal<PlatformAdmin[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly busy = signal(false);
  protected readonly target = signal<PlatformAdmin | null>(null);
  protected readonly selectedAction = signal<AdminAccessAction | ''>('');

  protected readonly inviteForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
  });

  protected readonly accessForm = new FormGroup({
    action: new FormControl<AdminAccessAction | ''>('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(5), Validators.maxLength(2000)] }),
  });

  ngOnInit(): void {
    this.accessForm.controls.action.valueChanges.subscribe((action) => this.selectedAction.set(action));
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const { items } = await this.platform.listAdmins(this.context.token());
      if (!this.destroyRef.destroyed) this.admins.set(items);
    } catch {
      if (!this.destroyRef.destroyed) this.loadError.set(true);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected actionsFor(admin: PlatformAdmin): AdminAccessAction[] {
    return admin.status === 'ACTIVE' ? ['SUSPEND', 'REMOVE'] : ['REACTIVATE', 'REMOVE'];
  }

  protected openInvite(): void {
    this.inviteForm.reset();
    this.inviteDialog().nativeElement.showModal();
  }

  protected async invite(): Promise<void> {
    this.inviteForm.markAllAsTouched();
    if (this.busy() || this.inviteForm.invalid) return;
    const { name, email } = this.inviteForm.getRawValue();
    await this.run(async () => {
      const result = await this.platform.inviteAdmin(this.context.token(), { name: name.trim(), email: email.trim().toLowerCase() });
      this.inviteDialog().nativeElement.close();
      if (!result.accountCreated) {
        this.toast.success(`${result.email} já tinha conta e agora é administrador global.`);
      } else if (result.emailSent) {
        this.toast.success(`Convite enviado para ${result.email}.`);
      } else {
        this.toast.warning(`Acesso criado, mas o e-mail não foi enviado. Peça a ${result.email} para usar "Esqueci minha senha".`);
      }
      this.admins.set((await this.platform.listAdmins(this.context.token())).items);
    });
  }

  protected openAccess(admin: PlatformAdmin): void {
    if (admin.isSelf) return;
    this.target.set(admin);
    this.accessForm.reset({ action: this.actionsFor(admin)[0], reason: '' });
    this.accessDialog().nativeElement.showModal();
  }

  protected confirmLabel(): string {
    const action = this.selectedAction();
    return action ? ACTION_LABELS[action].confirm : 'Confirmar';
  }

  protected accessValid(): boolean {
    const { action, reason } = this.accessForm.getRawValue();
    return !!action && reason.trim().length >= 5;
  }

  protected async changeAccess(): Promise<void> {
    const target = this.target();
    this.accessForm.markAllAsTouched();
    if (!target || this.busy() || !this.accessValid()) return;
    const { action, reason } = this.accessForm.getRawValue();
    await this.run(async () => {
      const { items } = await this.platform.changeAdminAccess(this.context.token(), target.userId, action as AdminAccessAction, reason.trim());
      this.admins.set(items);
      this.accessDialog().nativeElement.close();
      this.toast.success(ACTION_LABELS[action as AdminAccessAction].done);
    });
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
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  private errorMessage(code: string | null): string {
    switch (code) {
      case 'ALREADY_PLATFORM_ADMIN': return 'Esta pessoa já é administradora global.';
      case 'LAST_PLATFORM_ADMIN': return 'A plataforma precisa manter ao menos um administrador ativo.';
      case 'PLATFORM_SELF_CHANGE': return 'Você não pode alterar o próprio acesso.';
      case 'REASON_REQUIRED': return 'Informe o motivo (mínimo 5 caracteres).';
      case 'NOT_FOUND': return 'Este administrador não existe mais. Atualize a página.';
      default: return 'Não foi possível concluir a operação. Tente novamente.';
    }
  }
}
