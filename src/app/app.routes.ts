import { Routes } from '@angular/router';
import { authenticatedGuard, mfaGuard } from './core/auth/guards/auth.guard';
import { tenantAdminGuard } from './core/tenant/guards/tenant-admin.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./layout/auth-layout/auth-layout.component').then(
        (module) => module.AuthLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      {
        path: 'login',
        loadComponent: () =>
          import('./modules/auth/components/login/login.component').then(
            (module) => module.LoginComponent,
          ),
        title: 'Entrar | IBG Gestão',
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./modules/auth/components/forgot-password/forgot-password.component').then(
            (module) => module.ForgotPasswordComponent,
          ),
        title: 'Recuperar senha | IBG Gestão',
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./modules/auth/components/reset-password/reset-password.component').then(
            (module) => module.ResetPasswordComponent,
          ),
        title: 'Redefinir senha | IBG Gestão',
      },
      {
        path: 'accept-invite',
        loadComponent: () =>
          import('./modules/memberships/components/accept-invite/accept-invite.component').then(
            (module) => module.AcceptInviteComponent,
          ),
        title: 'Aceitar convite | IBG Gestão',
      },
      {
        path: 'two-factor',
        loadComponent: () =>
          import('./modules/auth/components/two-factor/two-factor.component').then(
            (module) => module.TwoFactorComponent,
          ),
        title: 'Verificação de segurança | IBG Gestão',
      },
    ],
  },
  {
    path: 'platform',
    canActivate: [authenticatedGuard, mfaGuard],
    loadComponent: () =>
      import('./modules/platform/components/platform/platform.component').then(
        (module) => module.PlatformComponent,
      ),
    title: 'Igrejas | IBG Gestão',
  },
  {
    path: 'select-church',
    canActivate: [authenticatedGuard, mfaGuard],
    loadComponent: () =>
      import('./modules/memberships/components/select-church/select-church.component').then(
        (module) => module.SelectChurchComponent,
      ),
    title: 'Selecionar igreja | IBG Gestão',
  },
  {
    path: 'tenant/:slug/members',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { memberAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/members/components/members-page/members-page.component').then(
            (module) => module.MembersPageComponent,
          ),
        data: { breadcrumb: 'Membros' },
        title: 'Membros | IBG Gestão',
      },
    ],
  },
  {
    path: 'tenant/:slug/payables',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { payableAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/payables/components/payables-page/payables-page.component').then(
            (module) => module.PayablesPageComponent,
          ),
        data: { breadcrumb: 'Contas a pagar' },
        title: 'Contas a pagar | IBG Gestão',
      },
    ],
  },
  {
    path: 'tenant/:slug/expenses',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { expenseAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/expenses/components/expenses-page/expenses-page.component').then(
            (module) => module.ExpensesPageComponent,
          ),
        data: { breadcrumb: 'Despesas' },
        title: 'Despesas | IBG Gestão',
      },
    ],
  },
  {
    path: 'tenant/:slug',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/dashboard/components/tenant-dashboard/tenant-dashboard.component').then(
            (module) => module.TenantDashboardComponent,
          ),
        data: { breadcrumb: 'Visão geral' },
        title: 'Visão geral | IBG Gestão',
      },
      {
        path: 'contributions',
        loadComponent: () =>
          import('./modules/contributions/components/contributions-page/contributions-page.component').then(
            (module) => module.ContributionsPageComponent,
          ),
        data: { breadcrumb: 'Contribuições' },
        title: 'Contribuições | IBG Gestão',
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./modules/settings/components/settings-page/settings-page.component').then(
            (module) => module.SettingsPageComponent,
          ),
        data: { breadcrumb: 'Configurações' },
        title: 'Configurações | IBG Gestão',
      },
    ],
  },
];
