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
      import('./layout/platform-layout/platform-layout.component').then(
        (module) => module.PlatformLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tenants' },
      {
        path: 'tenants',
        loadComponent: () =>
          import('./modules/platform/components/tenants/tenants.component').then((module) => module.TenantsComponent),
        data: { breadcrumb: 'Igrejas' },
        title: 'Igrejas | IBG Gestão',
      },
      {
        path: 'tenants/new',
        loadComponent: () =>
          import('./modules/platform/components/tenant-create/tenant-create.component').then(
            (module) => module.TenantCreateComponent,
          ),
        data: { breadcrumb: 'Nova igreja' },
        title: 'Nova igreja | IBG Gestão',
      },
      {
        path: 'tenants/:id',
        loadComponent: () =>
          import('./modules/platform/components/tenant-detail/tenant-detail.component').then(
            (module) => module.TenantDetailComponent,
          ),
        data: { breadcrumb: 'Igreja' },
        title: 'Igreja | IBG Gestão',
      },
      {
        path: 'admins',
        loadComponent: () =>
          import('./modules/platform/components/admins/admins.component').then((module) => module.AdminsComponent),
        data: { breadcrumb: 'Administradores globais' },
        title: 'Administradores globais | IBG Gestão',
      },
      {
        path: 'audit',
        loadComponent: () =>
          import('./modules/platform/components/platform-audit/platform-audit.component').then(
            (module) => module.PlatformAuditComponent,
          ),
        data: { breadcrumb: 'Auditoria da plataforma' },
        title: 'Auditoria da plataforma | IBG Gestão',
      },
    ],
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
    path: 'tenant/:slug/closing',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { closingAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/closings/components/closings-page/closings-page.component').then(
            (module) => module.ClosingsPageComponent,
          ),
        data: { breadcrumb: 'Fechamento mensal' },
        title: 'Fechamento mensal | IBG Gestão',
      },
    ],
  },
  {
    // Perfil e segurança: qualquer pessoa com acesso ativo à igreja
    path: 'tenant/:slug/account',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { accountAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'profile' },
      {
        path: 'profile',
        loadComponent: () =>
          import('./modules/account/components/account-page/account-page.component').then(
            (module) => module.ProfilePageComponent,
          ),
        data: { breadcrumb: 'Meu perfil' },
        title: 'Meu perfil | IBG Gestão',
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./modules/account/components/account-page/account-page.component').then(
            (module) => module.SecurityPageComponent,
          ),
        data: { breadcrumb: 'Segurança da conta' },
        title: 'Segurança da conta | IBG Gestão',
      },
    ],
  },
  {
    path: 'tenant/:slug/audit',
    canActivate: [authenticatedGuard, mfaGuard, tenantAdminGuard],
    data: { auditAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/audit/components/audit-page/audit-page.component').then(
            (module) => module.AuditPageComponent,
          ),
        data: { breadcrumb: 'Auditoria' },
        title: 'Auditoria | IBG Gestão',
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
        path: 'users',
        loadComponent: () =>
          import('./modules/team/components/team-page/team-page.component').then(
            (module) => module.TeamPageComponent,
          ),
        data: { breadcrumb: 'Usuários e convites' },
        title: 'Usuários e convites | IBG Gestão',
      },
      {
        path: 'users/:membershipId/roles',
        loadComponent: () =>
          import('./modules/team/components/team-page/team-page.component').then(
            (module) => module.TeamRolesPageComponent,
          ),
        data: { breadcrumb: 'Editar perfis' },
        title: 'Editar perfis | IBG Gestão',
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
