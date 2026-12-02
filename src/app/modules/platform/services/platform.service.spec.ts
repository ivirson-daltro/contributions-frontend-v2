import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PlatformService } from './platform.service';

describe('PlatformService', () => {
  let service: PlatformService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PlatformService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PlatformService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should list churches using the authenticated platform endpoint', async () => {
    const result = service.listTenants('session-token');
    const request = http.expectOne('http://localhost:3000/platform/tenants');

    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe('Bearer session-token');
    request.flush({ items: [], meta: { count: 0 } });

    await expect(result).resolves.toEqual({ items: [], meta: { count: 0 } });
  });

  it('should send the backend create-tenant contract', async () => {
    const payload = {
      name: 'Igreja Central',
      slug: 'igreja-central',
      document: null,
      adminName: 'Ana Martins',
      adminEmail: 'ana@example.com',
    };
    const result = service.createTenant('session-token', payload);
    const request = http.expectOne('http://localhost:3000/platform/tenants');

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    expect(request.request.headers.get('Authorization')).toBe('Bearer session-token');
    request.flush({
      tenant: {
        id: 'tenant-id',
        slug: payload.slug,
        name: payload.name,
        status: 'TRIAL',
        timezone: 'America/Sao_Paulo',
      },
      invite: {
        token: 'one-time-token',
        expiresAt: '2026-11-20T00:00:00.000Z',
        email: payload.adminEmail,
        roles: ['TENANT_ADMIN'],
      },
    });

    await expect(result).resolves.toMatchObject({
      invite: { token: 'one-time-token', email: 'ana@example.com' },
    });
  });

  it('should reissue a TENANT_ADMIN invitation for a church', async () => {
    const result = service.issueAdminInvitation('session-token', 'tenant-id', {
      name: 'Ana Martins',
      email: 'ana@example.com',
    });
    const request = http.expectOne(
      'http://localhost:3000/platform/tenants/tenant-id/admin-invitations',
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Ana Martins',
      email: 'ana@example.com',
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer session-token');
    request.flush({
      tenantId: 'tenant-id',
      invitation: {
        id: 'invitation-id',
        token: 'replacement-token',
        expiresAt: '2026-11-20T00:00:00.000Z',
        email: 'ana@example.com',
        roles: ['TENANT_ADMIN'],
      },
    });

    await expect(result).resolves.toMatchObject({
      invitation: { token: 'replacement-token', email: 'ana@example.com' },
    });
  });

  it('should call the console endpoints with the platform contract', async () => {
    const base = 'http://localhost:3000/platform';
    const detail = service.getTenant('t', 'tenant/1');
    http.expectOne(`${base}/tenants/tenant%2F1`).flush({ id: 'tenant/1' });
    await detail;

    const status = service.setTenantStatus('t', 'id1', 'SUSPENDED', 'Inadimplência');
    const statusRequest = http.expectOne(`${base}/tenants/id1/status`);
    expect([statusRequest.request.method, statusRequest.request.body]).toEqual(['PUT', { status: 'SUSPENDED', reason: 'Inadimplência' }]);
    statusRequest.flush({});
    await status;

    const revoke = service.revokeAdminInvitation('t', 'id1', 'inv1');
    const revokeRequest = http.expectOne(`${base}/tenants/id1/admin-invitations/inv1/revoke`);
    expect(revokeRequest.request.method).toBe('POST');
    revokeRequest.flush({});
    await revoke;

    const invite = service.inviteAdmin('t', { name: 'Helena', email: 'h@x.com' });
    http.expectOne(`${base}/admins`).flush({});
    await invite;

    const access = service.changeAdminAccess('t', 'u1', 'REMOVE', 'Saiu da equipe');
    const accessRequest = http.expectOne(`${base}/admins/u1/access`);
    expect(accessRequest.request.body).toEqual({ action: 'REMOVE', reason: 'Saiu da equipe' });
    accessRequest.flush({ items: [] });
    await access;

    const audit = service.audit('t', { from: '2026-11-01', actor: '', action: 'platform.tenant.created', cursor: 'c|1' });
    const auditRequest = http.expectOne((request) => request.url === `${base}/audit`);
    expect(auditRequest.request.params.keys()).toEqual(['from', 'action', 'cursor']);
    expect(auditRequest.request.headers.get('Authorization')).toBe('Bearer t');
    auditRequest.flush({ items: [], meta: { next: null } });
    await audit;
  });
});
