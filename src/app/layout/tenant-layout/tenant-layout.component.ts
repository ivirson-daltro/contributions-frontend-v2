import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { AuthService } from '../../core/auth/services/auth.service';
import { TenantContextService } from '../../core/tenant/services/tenant-context.service';
import { ThemeService } from '../../core/theme/theme.service';
import { ToastService } from '../../core/ui/toast.service';
import {
  canOpenRoute, isAdminOnlyRoute, canReadAudit, canReadClosings, canReadContributions, canReadDashboard, canReadDocuments,
  canReadEbd, canReadExpenses, canReadMembers, canReadPayables, canReadSchedule, isEbdOnly, isTenantAdmin,
} from '../../core/tenant/tenant-access';
import { SettingsService } from '../../modules/settings/services/settings.service';
import { ProfileService } from '../../modules/account/services/profile.service';

type TenantView = 'loading' | 'ready' | 'error' | 'denied';

@Component({
  selector: 'app-tenant-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './tenant-layout.component.html',
  host: {
    '(document:click)': 'closeUserMenuOutside($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class TenantLayoutComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly userMenuOpen = signal(false);
  /** Menu lateral do celular (no computador a barra lateral fica sempre visível) */
  protected readonly menuOpen = signal(false);
  private readonly authService = inject(AuthService);
  private readonly context = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);
  private readonly settings = inject(SettingsService);
  private readonly profile = inject(ProfileService);

  protected readonly view = signal<TenantView>('loading');
  protected readonly feedback = signal('');
  protected readonly tenant = this.context.current;
  protected readonly canReadDashboard = canReadDashboard;
  protected readonly canReadMembers = canReadMembers;
  protected readonly canReadContributions = canReadContributions;
  protected readonly isTenantAdmin = isTenantAdmin;
  protected readonly isAdminOnlyRoute = isAdminOnlyRoute;
  protected readonly canReadExpenses = canReadExpenses;
  protected readonly canReadPayables = canReadPayables;
  protected readonly canReadClosings = canReadClosings;
  protected readonly canReadDocuments = canReadDocuments;
  protected readonly canReadAudit = canReadAudit;
  protected readonly canReadEbd = canReadEbd;
  protected readonly canReadSchedule = canReadSchedule;
  protected readonly isEbdOnly = isEbdOnly;
  protected readonly displayName = this.context.displayName;
  protected readonly isDarkTheme = this.theme.isDarkTheme;
  protected readonly logoUrl = signal<string | null>(null);
  protected tenantSlug = '';
  private logoRequest = 0;
  private readonly syncLogoEffect = effect(() => {
    const tenant = this.context.current();
    this.context.logoVersion();
    const dark = this.isDarkTheme();
    const request = ++this.logoRequest;
    untracked(() => this.clearLogo());
    if (tenant) void this.loadLogo(tenant, request, dark ? 'DARK' : 'LIGHT');
  });
  protected readonly avatarUrl = this.context.avatarUrl;
  /** Com o menu aberto, a página de fundo não rola */
  private readonly lockScrollEffect = effect((onCleanup) => {
    if (!this.menuOpen()) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    onCleanup(() => { document.body.style.overflow = previous; });
  });
  private readonly syncAvatarEffect = effect(() => {
    const tenant = this.context.current();
    if (tenant && untracked(() => this.context.beginAvatarLoad(tenant.userId))) void this.loadAvatar(tenant);
  });
  private readonly syncContextEffect = effect(() => {
    this.context.status();
    this.context.current();
    this.syncContext();
  });

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      this.logoRequest++;
      this.clearLogo();
    });
    // trocar de tela fecha o menu do celular
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationEnd) this.menuOpen.set(false);
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.tenantSlug = params.get('slug') ?? '';
      this.syncContext();
    });
  }

  protected async retryAccess(): Promise<void> {
    const validationRequest = this.context.beginValidation();
    const slug = this.tenantSlug;
    this.view.set('loading');
    this.feedback.set('');
    try {
      const accessToken = await this.authService.getAccessToken();
      if (!this.context.isCurrentValidation(validationRequest) || this.destroyRef.destroyed) return;
      if (!accessToken) {
        await this.router.navigate(['/login']);
        return;
      }
      const profile = await this.authService.getCurrentUser(accessToken);
      if (!this.context.isCurrentValidation(validationRequest) || this.destroyRef.destroyed) return;
      const membership = profile.memberships.find(
        (item) => item.slug === slug && item.status === 'ACTIVE',
      );
      const allowed = membership && canOpenRoute(this.route.snapshot, membership);
      if (!membership || !allowed) {
        this.context.current.set(null);
        this.context.displayName.set('');
        this.context.status.set('denied');
        this.syncContext();
        return;
      }
      this.context.current.set({
        accessToken,
        userId: profile.user.id,
        membership,
        canSwitchChurch: profile.memberships.some(
          (item) => item.status === 'ACTIVE' && item.tenantId !== membership.tenantId,
        ),
      });
      this.context.displayName.set(profile.user.displayName || profile.user.email || 'Administrador');
      this.context.status.set('ready');
      this.syncContext();
    } catch {
      if (!this.context.isCurrentValidation(validationRequest) || this.destroyRef.destroyed) return;
      this.context.status.set('error');
      this.syncContext();
    }
  }

  protected openMenu(): void {
    this.userMenuOpen.set(false);
    this.menuOpen.set(true);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.drawer-close')?.focus());
  }

  /** Fecha o menu do celular; ao fechar pelo botão ou Esc, o foco volta ao botão de menu */
  protected closeMenu(returnFocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (returnFocus) this.host.nativeElement.querySelector<HTMLElement>('.menu-toggle')?.focus();
  }

  protected onEscape(): void {
    this.userMenuOpen.set(false);
    this.closeMenu(true);
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
  }

  protected closeUserMenuOutside(event: Event): void {
    if (!this.userMenuOpen()) return;
    const menu = this.host.nativeElement.querySelector('.user-menu');
    if (menu && event.target instanceof Node && !menu.contains(event.target)) this.userMenuOpen.set(false);
  }

  protected toggleTheme(): void {
    this.theme.toggle();
  }

  protected async signOut(): Promise<void> {
    try {
      await this.authService.signOut();
      await this.router.navigate(['/login']);
    } catch {
      this.toast.error('Não foi possível encerrar a sessão. Tente novamente.');
    }
  }

  private syncContext(): void {
    const slug = this.tenantSlug;
    const tenant = this.context.current();
    if (this.context.status() === 'denied') {
      this.view.set('denied');
      this.feedback.set('');
      return;
    }
    if (this.context.status() === 'error') {
      this.view.set('error');
      this.feedback.set('Não foi possível validar seu acesso ao painel. Tente novamente.');
      return;
    }
    if (this.context.status() === 'loading') {
      this.view.set('loading');
      return;
    }
    if (!slug || !tenant || tenant.membership.slug !== slug) {
      this.view.set('error');
      this.feedback.set('Não foi possível validar o contexto da igreja.');
      return;
    }
    this.feedback.set('');
    this.view.set('ready');
  }

  private async loadLogo(tenant: NonNullable<ReturnType<typeof this.context.current>>, request: number, theme: 'LIGHT' | 'DARK'): Promise<void> {
    try {
      let logoTheme = theme;
      let logo = this.context.getCachedLogo(tenant.membership.tenantId, theme);
      if (!logo) {
        try {
          logo = await this.settings.getLogo(tenant.accessToken, tenant.membership.tenantId, theme, false);
        } catch (error) {
          if (request !== this.logoRequest || this.destroyRef.destroyed || this.context.current() !== tenant ||
              this.isDarkTheme() !== (theme === 'DARK')) return;
          if (theme !== 'DARK' || !(error instanceof HttpErrorResponse) || error.status !== 404) throw error;
          logoTheme = 'LIGHT';
          logo = this.context.getCachedLogo(tenant.membership.tenantId, 'LIGHT')
            ?? await this.settings.getLogo(tenant.accessToken, tenant.membership.tenantId, 'LIGHT', false);
        }
      }
      if (request !== this.logoRequest || this.destroyRef.destroyed || this.context.current() !== tenant ||
          this.isDarkTheme() !== (theme === 'DARK')) return;
      this.context.cacheLogo(tenant.membership.tenantId, logoTheme, logo);
      this.logoUrl.set(URL.createObjectURL(logo));
    } catch (error) {
      if (request !== this.logoRequest || this.destroyRef.destroyed || this.context.current() !== tenant ||
          this.isDarkTheme() !== (theme === 'DARK')) return;
      if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
        this.toast.error('Não foi possível carregar a logo da igreja.');
      }
    }
  }

  /** Sem foto (404) ou falha: fica a inicial do nome, sem aviso */
  private async loadAvatar(tenant: NonNullable<ReturnType<typeof this.context.current>>): Promise<void> {
    try {
      const avatar = await this.profile.getAvatar(tenant.accessToken, tenant.membership.tenantId);
      if (this.context.isAvatarOwner(tenant.userId)) this.context.setAvatar(tenant.userId, avatar);
    } catch {
      // mantém a inicial
    }
  }

  private clearLogo(): void {
    const current = this.logoUrl();
    if (current) URL.revokeObjectURL(current);
    this.logoUrl.set(null);
  }
}
