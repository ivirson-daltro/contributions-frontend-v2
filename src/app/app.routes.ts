import { Routes } from '@angular/router';
import { authenticatedGuard, enrolledMfaGuard, mfaGuard } from './core/auth/guards/auth.guard';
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
        title: 'Entrar | Eklesis Gestão de Igrejas',
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./modules/auth/components/forgot-password/forgot-password.component').then(
            (module) => module.ForgotPasswordComponent,
          ),
        title: 'Recuperar senha | Eklesis Gestão de Igrejas',
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./modules/auth/components/reset-password/reset-password.component').then(
            (module) => module.ResetPasswordComponent,
          ),
        title: 'Redefinir senha | Eklesis Gestão de Igrejas',
      },
      {
        path: 'accept-invite',
        loadComponent: () =>
          import('./modules/memberships/components/accept-invite/accept-invite.component').then(
            (module) => module.AcceptInviteComponent,
          ),
        title: 'Aceitar convite | Eklesis Gestão de Igrejas',
      },
      {
        path: 'two-factor',
        loadComponent: () =>
          import('./modules/auth/components/two-factor/two-factor.component').then(
            (module) => module.TwoFactorComponent,
          ),
        title: 'Verificação de segurança | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'privacy',
    loadComponent: () =>
      import('./modules/legal/legal-page/legal-page.component').then(
        (module) => module.LegalPageComponent,
      ),
    data: { document: 'privacy' },
    title: 'Política de Privacidade | Eklesis Gestão de Igrejas',
  },
  {
    path: 'terms',
    loadComponent: () =>
      import('./modules/legal/legal-page/legal-page.component').then(
        (module) => module.LegalPageComponent,
      ),
    data: { document: 'terms' },
    title: 'Termos de Uso | Eklesis Gestão de Igrejas',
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
          import('./modules/platform/components/tenants/tenants.component').then(
            (module) => module.TenantsComponent,
          ),
        data: { breadcrumb: 'Igrejas' },
        title: 'Igrejas | Eklesis Gestão de Igrejas',
      },
      {
        path: 'tenants/new',
        loadComponent: () =>
          import('./modules/platform/components/tenant-create/tenant-create.component').then(
            (module) => module.TenantCreateComponent,
          ),
        data: { breadcrumb: 'Nova igreja' },
        title: 'Nova igreja | Eklesis Gestão de Igrejas',
      },
      {
        path: 'tenants/:id',
        loadComponent: () =>
          import('./modules/platform/components/tenant-detail/tenant-detail.component').then(
            (module) => module.TenantDetailComponent,
          ),
        data: { breadcrumb: 'Igreja' },
        title: 'Igreja | Eklesis Gestão de Igrejas',
      },
      {
        path: 'admins',
        loadComponent: () =>
          import('./modules/platform/components/admins/admins.component').then(
            (module) => module.AdminsComponent,
          ),
        data: { breadcrumb: 'Administradores globais' },
        title: 'Administradores globais | Eklesis Gestão de Igrejas',
      },
      {
        path: 'audit',
        loadComponent: () =>
          import('./modules/platform/components/platform-audit/platform-audit.component').then(
            (module) => module.PlatformAuditComponent,
          ),
        data: { breadcrumb: 'Auditoria da plataforma' },
        title: 'Auditoria da plataforma | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'select-church',
    canActivate: [authenticatedGuard, enrolledMfaGuard],
    loadComponent: () =>
      import('./modules/memberships/components/select-church/select-church.component').then(
        (module) => module.SelectChurchComponent,
      ),
    title: 'Selecionar igreja | Eklesis Gestão de Igrejas',
  },
  {
    path: 'tenant/:slug/members',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Membros | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/payables',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Contas a pagar | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/closing',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Fechamento mensal | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    // Perfil e segurança: qualquer pessoa com acesso ativo à igreja
    path: 'tenant/:slug/account',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Meu perfil | Eklesis Gestão de Igrejas',
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./modules/account/components/account-page/account-page.component').then(
            (module) => module.SecurityPageComponent,
          ),
        data: { breadcrumb: 'Segurança da conta' },
        title: 'Segurança da conta | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/audit',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Auditoria | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/schedule',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
    data: { scheduleAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./modules/schedule/components/schedule-page/schedule-page.component').then(
            (module) => module.SchedulePageComponent,
          ),
        data: { breadcrumb: 'Escala do mês' },
        title: 'Escala do mês | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/documents',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
    data: { documentAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/documents/components/documents-page/documents-page.component').then(
            (module) => module.DocumentsPageComponent,
          ),
        data: { breadcrumb: 'Atas e documentos' },
        title: 'Atas e documentos | Eklesis Gestão de Igrejas',
      },
      {
        path: 'files/:fileId',
        loadComponent: () =>
          import('./modules/documents/components/document-file-page/document-file-page.component').then(
            (module) => module.DocumentFilePageComponent,
          ),
        data: { breadcrumb: 'Arquivo' },
        title: 'Arquivo de atas | Eklesis Gestão de Igrejas',
      },
      {
        path: 'files/:fileId/minutes/new',
        loadComponent: () =>
          import('./modules/documents/components/minute-editor/minute-editor.component').then(
            (module) => module.MinuteEditorComponent,
          ),
        data: { breadcrumb: 'Nova ata' },
        title: 'Nova ata | Eklesis Gestão de Igrejas',
      },
      {
        path: 'minutes/:minuteId',
        loadComponent: () =>
          import('./modules/documents/components/minute-page/minute-page.component').then(
            (module) => module.MinutePageComponent,
          ),
        data: { breadcrumb: 'Ata' },
        title: 'Ata | Eklesis Gestão de Igrejas',
      },
      {
        path: 'minutes/:minuteId/edit',
        loadComponent: () =>
          import('./modules/documents/components/minute-editor/minute-editor.component').then(
            (module) => module.MinuteEditorComponent,
          ),
        data: { breadcrumb: 'Editar ata' },
        title: 'Editar ata | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/ebd',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
    data: { ebdAccess: true },
    loadComponent: () =>
      import('./layout/tenant-layout/tenant-layout.component').then(
        (module) => module.TenantLayoutComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./modules/ebd/components/ebd-page/ebd-page.component').then((module) => module.EbdPageComponent),
        data: { breadcrumb: 'Escola Bíblica' },
        title: 'Escola Bíblica | Eklesis Gestão de Igrejas',
      },
      {
        path: 'classes/:classId',
        loadComponent: () =>
          import('./modules/ebd/components/class-page/class-page.component').then((module) => module.ClassPageComponent),
        data: { breadcrumb: 'Classe' },
        title: 'Classe da EBD | Eklesis Gestão de Igrejas',
      },
      {
        path: 'lessons/:lessonId',
        loadComponent: () =>
          import('./modules/ebd/components/lesson-page/lesson-page.component').then((module) => module.LessonPageComponent),
        data: { breadcrumb: 'Aula e chamada' },
        title: 'Aula e chamada | Eklesis Gestão de Igrejas',
      },
      {
        path: 'students/:studentId',
        loadComponent: () =>
          import('./modules/ebd/components/student-page/student-page.component').then((module) => module.StudentPageComponent),
        data: { breadcrumb: 'Aluno' },
        title: 'Aluno da EBD | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug/expenses',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        title: 'Despesas | Eklesis Gestão de Igrejas',
      },
    ],
  },
  {
    path: 'tenant/:slug',
    canActivate: [authenticatedGuard, enrolledMfaGuard, tenantAdminGuard],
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
        data: { breadcrumb: 'Visão geral', dashboardAccess: true },
        title: 'Visão geral | Eklesis Gestão de Igrejas',
      },
      {
        path: 'contributions',
        loadComponent: () =>
          import('./modules/contributions/components/contributions-page/contributions-page.component').then(
            (module) => module.ContributionsPageComponent,
          ),
        data: { breadcrumb: 'Contribuições', contributionAccess: true },
        title: 'Contribuições | Eklesis Gestão de Igrejas',
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./modules/team/components/team-page/team-page.component').then(
            (module) => module.TeamPageComponent,
          ),
        data: { breadcrumb: 'Usuários e convites' },
        title: 'Usuários e convites | Eklesis Gestão de Igrejas',
      },
      {
        path: 'users/:membershipId/roles',
        loadComponent: () =>
          import('./modules/team/components/team-page/team-page.component').then(
            (module) => module.TeamRolesPageComponent,
          ),
        data: { breadcrumb: 'Editar perfis' },
        title: 'Editar perfis | Eklesis Gestão de Igrejas',
      },
      {
        path: 'access',
        loadComponent: () =>
          import('./modules/role-access/components/role-access-page/role-access-page.component').then(
            (module) => module.RoleAccessPageComponent,
          ),
        data: { breadcrumb: 'Acesso dos perfis' },
        title: 'Acesso dos perfis | Eklesis Gestão de Igrejas',
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./modules/settings/components/settings-page/settings-page.component').then(
            (module) => module.SettingsPageComponent,
          ),
        data: { breadcrumb: 'Configurações' },
        title: 'Configurações | Eklesis Gestão de Igrejas',
      },
    ],
  },
];
