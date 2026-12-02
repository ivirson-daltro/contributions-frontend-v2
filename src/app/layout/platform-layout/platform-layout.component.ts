import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../core/auth/services/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { ToastService } from '../../core/ui/toast.service';
import { errorCode } from '../../modules/platform/models/platform';
import { PlatformContextService } from '../../modules/platform/services/platform-context.service';
import { PlatformService } from '../../modules/platform/services/platform.service';

type ConsoleView = 'loading' | 'ready' | 'denied' | 'error';

@Component({
  selector: 'app-platform-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './platform-layout.component.html',
})
export class PlatformLayoutComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly platform = inject(PlatformService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly theme = inject(ThemeService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly context = inject(PlatformContextService);

  protected readonly view = signal<ConsoleView>('loading');
  protected readonly breadcrumb = signal('');
  protected readonly isDarkTheme = this.theme.isDarkTheme;

  ngOnInit(): void {
    this.updateBreadcrumb();
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateBreadcrumb());
    void this.validate();
  }

  protected async validate(): Promise<void> {
    this.view.set('loading');
    try {
      const token = await this.auth.getAccessToken();
      if (!token) {
        await this.router.navigate(['/login']);
        return;
      }
      const { items } = await this.platform.listAdmins(token);
      if (this.destroyRef.destroyed) return;
      this.context.token.set(token);
      this.context.self.set(items.find((admin) => admin.isSelf) ?? null);
      this.view.set('ready');
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      const code = errorCode(error);
      if (code === 'MFA_REQUIRED') {
        await this.router.navigate(['/two-factor'], { queryParams: { returnUrl: this.router.url } });
      } else if (error instanceof HttpErrorResponse && error.status === 401) {
        await this.auth.signOut().catch(() => undefined);
        await this.router.navigate(['/login']);
      } else {
        this.view.set(code === 'FORBIDDEN' ? 'denied' : 'error');
      }
    }
  }

  protected displayName(): string {
    const self = this.context.self();
    return self?.name || self?.email || 'Administrador';
  }

  protected toggleTheme(): void {
    this.theme.toggle();
  }

  protected async signOut(): Promise<void> {
    try {
      await this.auth.signOut();
      this.context.token.set('');
      this.context.self.set(null);
      await this.router.navigate(['/login']);
    } catch {
      this.toast.error('Não foi possível encerrar a sessão. Tente novamente.');
    }
  }

  private updateBreadcrumb(): void {
    let child = this.route.firstChild;
    while (child?.firstChild) child = child.firstChild;
    this.breadcrumb.set(child?.snapshot.data['breadcrumb'] ?? '');
  }
}
