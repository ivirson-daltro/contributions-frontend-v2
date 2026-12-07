import {
  canOpenRoute, canReadContributions, canReadDashboard, canReadSchedule, canWriteContributions, canWriteSchedule, homeRoute, isEbdOnly, permissionsOf,
} from './tenant-access';

const route = (...data: Record<string, unknown>[]) => {
  let node: { data: Record<string, unknown>; firstChild: unknown } | null = null;
  for (const item of [...data].reverse()) node = { data: item, firstChild: node };
  return node as { data: Record<string, unknown>; firstChild: null };
};

describe('tenant access', () => {
  it('uses the permissions returned by /me, including the church adjustments', () => {
    const secretary = { roles: ['SECRETARY'] };
    expect(canReadDashboard(secretary)).toBe(true);
    expect(canReadContributions(secretary)).toBe(false);
    expect(canWriteContributions({ roles: ['SECRETARY'], permissions: ['contributions:read', 'contributions:write'] })).toBe(true);
    expect(permissionsOf({ roles: ['TREASURER'], permissions: [] })).toEqual([]);
    expect(permissionsOf(null)).toEqual([]);
  });

  it('evaluates the most specific route flag; routes without a flag are admin only', () => {
    const tenantRoot = route({}, { dashboardAccess: true });
    expect(canOpenRoute(tenantRoot, { roles: ['SECRETARY'] })).toBe(true);
    expect(canOpenRoute(route({}, { contributionAccess: true }), { roles: ['SECRETARY'] })).toBe(false);
    expect(canOpenRoute(route({}, { contributionAccess: true }), { roles: ['FISCAL'] })).toBe(true);
    expect(canOpenRoute(route({}, {}), { roles: ['TREASURER'] })).toBe(false);
    expect(canOpenRoute(route({}, {}), { roles: ['TENANT_ADMIN'], permissions: [] })).toBe(true);
    expect(canOpenRoute(route({ accountAccess: true }), { roles: ['FISCAL'], permissions: [] })).toBe(true);
  });

  it('lands on the first available area', () => {
    expect(homeRoute({ roles: ['TENANT_ADMIN'] })).toBe('');
    expect(homeRoute({ roles: ['SECRETARY'] })).toBe('');
    expect(homeRoute({ roles: ['EBD_TEACHER'] })).toBe('ebd');
    expect(homeRoute({ roles: ['FISCAL'], permissions: ['documents:read'] })).toBe('documents');
    expect(homeRoute({ roles: ['FISCAL'], permissions: ['schedule:read'] })).toBe('schedule');
    expect(homeRoute({ roles: ['FISCAL'], permissions: [] })).toBeNull();
    expect(isEbdOnly({ roles: ['EBD_TEACHER'], permissions: ['ebd:read', 'schedule:read'] })).toBe(false);
    expect(isEbdOnly({ roles: ['TENANT_ADMIN'], permissions: ['ebd:read'] })).toBe(false);
  });
});

describe('monthly schedule access', () => {
  it('lets president, religious education and admin write; secretary, treasurer and fiscal read; EBD roles have no access by default', () => {
    for (const role of ['TENANT_ADMIN', 'PRESIDENT', 'RELIGIOUS_EDUCATION']) expect(canWriteSchedule({ roles: [role] })).toBe(true);
    for (const role of ['SECRETARY', 'TREASURER', 'FISCAL']) {
      expect(canReadSchedule({ roles: [role] })).toBe(true);
      expect(canWriteSchedule({ roles: [role] })).toBe(false);
    }
    for (const role of ['EBD_SUPERINTENDENT', 'EBD_TEACHER']) expect(canReadSchedule({ roles: [role] })).toBe(false);
    expect(canOpenRoute(route({}, { scheduleAccess: true }), { roles: ['FISCAL'] })).toBe(true);
    expect(canOpenRoute(route({}, { scheduleAccess: true }), { roles: ['EBD_TEACHER'] })).toBe(false);
    // o perfil Educação religiosa só tem a escala: é a tela inicial dele
    expect(homeRoute({ roles: ['RELIGIOUS_EDUCATION'] })).toBe('schedule');
  });
});
