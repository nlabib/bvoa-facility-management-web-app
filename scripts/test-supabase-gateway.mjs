// Integration test for an isolated local Supabase stack, never a hosted project.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, JWT_SECRET } = process.env;
assert(API_URL && ANON_KEY && SERVICE_ROLE_KEY && JWT_SECRET, 'Set API_URL, ANON_KEY, SERVICE_ROLE_KEY and JWT_SECRET from supabase status -o env');
const url = new URL(API_URL);
assert(['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname), 'Gateway tests only run against a local stack');
const email = `gateway-${randomUUID()}@example.test`;
const password = `Test-${randomUUID()}aA1!`;
let userId;
let staffId;
let seededAdminUserId;
let createdFacilityId;
let managerRoleCode;

async function request(path, { key = ANON_KEY, token = key, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(new URL(path, url), {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  return { status: response.status, data };
}
function expectStatus(actual, expected, label) {
  assert.equal(actual.status, expected, `${label}: HTTP ${actual.status}, ${JSON.stringify(actual.data)}`);
}
const service = { key: SERVICE_ROLE_KEY };
const rpc = (name, body, token) => request(`/rest/v1/rpc/${name}`, { method: 'POST', body, token });

try {
  // The local seed pre-approves this email; create a disposable Auth identity
  // to verify that the seeded administrator can actually sign in and use it.
  let admin = await request('/auth/v1/admin/users', { ...service, method: 'POST', body: { email: 'admin@example.com', password, email_confirm: true } });
  expectStatus(admin, 200, 'create seeded administrator Auth identity (use a fresh local stack)');
  seededAdminUserId = admin.data.id;
  assert(seededAdminUserId, 'Auth returned no seeded administrator id');
  admin = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: 'admin@example.com', password } });
  expectStatus(admin, 200, 'seeded administrator sign-in');
  const seededAdminToken = admin.data.access_token;
  admin = await rpc('current_staff_member', {}, seededAdminToken);
  expectStatus(admin, 200, 'seeded administrator approval');
  assert.equal(admin.data.approved, true);
  admin = await rpc('list_guests', { p_facility_id: 1 }, seededAdminToken);
  expectStatus(admin, 200, 'seeded administrator facility access');
  admin = await rpc('can_create_facility', {}, seededAdminToken);
  expectStatus(admin, 200, 'administrator creation capability');
  assert.equal(admin.data, true);
  admin = await rpc('create_facility', { p_name: 'Gateway facility', p_address: null }, seededAdminToken);
  expectStatus(admin, 200, 'administrator creates facility');
  createdFacilityId = admin.data.id;
  admin = await rpc('can_create_facility', {}, seededAdminToken);
  expectStatus(admin, 200, 'creator remains administrator');
  admin = await rpc('list_accessible_facilities', {}, seededAdminToken);
  expectStatus(admin, 200, 'creator facility list');
  assert(admin.data.some((facility) => facility.id === createdFacilityId), 'new facility is not accessible to its creator');

  let res = await request('/auth/v1/admin/users', { ...service, method: 'POST', body: { email, password, email_confirm: true } });
  expectStatus(res, 200, 'create confirmed test identity');
  userId = res.data.id;
  assert(userId, 'Auth returned no user id');
  res = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  expectStatus(res, 200, 'sign in through Auth');
  const token = res.data.access_token;
  assert(token, 'Auth returned no access token');

  res = await rpc('current_staff_member', {}, token);
  expectStatus(res, 200, 'new staff account');
  assert.equal(res.data.email, email);
  assert.equal(res.data.approved, false);
  res = await rpc('can_create_facility', {}, token);
  expectStatus(res, 200, 'unapproved creation capability');
  assert.equal(res.data, false);
  res = await rpc('create_facility', { p_name: 'Unauthorized', p_address: null }, token);
  expectStatus(res, 403, 'unapproved facility creation denied');
  res = await rpc('list_guests', { p_facility_id: 1 }, token);
  assert([401, 403].includes(res.status), `unapproved user received HTTP ${res.status}`);

  res = await request(`/rest/v1/staff_users?email=eq.${encodeURIComponent(email)}&select=id`, service);
  expectStatus(res, 200, 'find created staff');
  assert.equal(res.data.length, 1);
  staffId = res.data[0].id;

  managerRoleCode = `GATEWAY_${randomUUID().replaceAll('-', '').toUpperCase()}`;
  res = await rpc('create_role', { p_facility_id: 1, p_code: managerRoleCode, p_display_name: 'Gateway manager', p_description: null, p_permission_codes: ['GUEST_READ', 'STAFF_ROLE_MANAGE'] }, seededAdminToken);
  expectStatus(res, 200, 'create limited manager role');
  res = await rpc('create_staff_member', { p_facility_id: 1, p_email: email, p_role_codes: [managerRoleCode] }, seededAdminToken);
  expectStatus(res, 200, 'assign limited manager role');
  res = await rpc('create_staff_member', { p_facility_id: 1, p_email: email, p_role_codes: ['ADMIN'] }, token);
  expectStatus(res, 403, 'manager cannot assign administrator to self');
  res = await rpc('update_facility_staff_access', { p_facility_id: 1, p_email: email, p_role_codes: [managerRoleCode], p_permission_overrides: { SURVEY_READ: true } }, token);
  expectStatus(res, 403, 'manager cannot grant an unheld permission');

  res = await request('/rest/v1/roles?code=eq.ADMIN&select=id', service);
  expectStatus(res, 200, 'find seeded administrator role');
  assert.equal(res.data.length, 1, 'local seed must provide ADMIN');
  res = await request('/rest/v1/facility_staff_roles', { ...service, method: 'POST', body: { staff_user_id: staffId, facility_id: 1, role_id: res.data[0].id } });
  assert([200, 201, 204].includes(res.status), `grant role failed: ${res.status} ${JSON.stringify(res.data)}`);

  res = await rpc('current_staff_member', {}, token);
  expectStatus(res, 200, 'approved staff account');
  assert.equal(res.data.approved, true);
  res = await rpc('get_staff_management', { p_facility_id: 1 }, token);
  expectStatus(res, 200, 'staff-management delegation metadata');
  assert(Array.isArray(res.data.delegablePermissions), 'delegable permission metadata missing');
  res = await rpc('list_guests', { p_facility_id: 1 }, token);
  expectStatus(res, 200, 'approved staff can read facility');
  for (const [name, body] of [
    ['bvoa_delegate_update_staff', { p_facility_id: 1, p_email: email, p_role_codes: ['ADMIN'], p_permission_overrides: {} }],
    ['bvoa_localize_role', { p_actor: staffId, p_facility: 1, p_code: 'ADMIN' }],
  ]) {
    res = await rpc(name, body, token);
    assert([401, 403, 404].includes(res.status), `internal function ${name} is externally callable: HTTP ${res.status}`);
  }
  res = await rpc('list_guests', { p_facility_id: 999999999 }, token);
  expectStatus(res, 403, 'role does not cross facilities');
  res = await request('/rest/v1/guests?select=id', { token });
  assert(res.status === 401 || res.status === 403 || (res.status === 200 && res.data.length === 0), `direct table read bypassed RLS: ${res.status}`);

  const [header, payload, signature] = token.split('.');
  assert(signature, 'expected JWT');
  const forged = `${header}.${payload}.${(signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)}`;
  res = await rpc('list_guests', { p_facility_id: 1 }, forged);
  expectStatus(res, 401, 'forged JWT rejected by gateway');
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  // The local stack accepts both Auth's asymmetric JWTs and its legacy
  // symmetric JWT secret (used by the local anon/service keys).
  const expiredHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const signClaims = () => {
    const body = `${expiredHeader}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}`;
    return `${body}.${createHmac('sha256', JWT_SECRET).update(body).digest('base64url')}`;
  };
  res = await rpc('list_guests', { p_facility_id: 1 }, signClaims());
  expectStatus(res, 200, 'valid locally signed JWT accepted');
  claims.exp = Math.floor(Date.now() / 1000) - 3600;
  res = await rpc('list_guests', { p_facility_id: 1 }, signClaims());
  expectStatus(res, 401, 'expired JWT rejected by gateway');
  res = await rpc('list_guests', { p_facility_id: 1 }, ANON_KEY);
  assert([401, 403].includes(res.status), `anonymous request received HTTP ${res.status}`);

  res = await request(`/rest/v1/staff_users?id=eq.${staffId}`, { ...service, method: 'PATCH', body: { enabled: false } });
  assert([200, 204].includes(res.status), `disable staff failed: ${res.status}`);
  res = await rpc('current_staff_member', {}, token);
  assert([400, 401].includes(res.status), `disabled staff received HTTP ${res.status}`);
  console.log('Supabase Auth and HTTP gateway integration passed');
} finally {
  const cleanupErrors = [];
  if (createdFacilityId) {
    const deleted = await request(`/rest/v1/facility?id=eq.${createdFacilityId}`, { ...service, method: 'DELETE' });
    if (![200, 204].includes(deleted.status)) cleanupErrors.push(`facility: HTTP ${deleted.status}`);
  }
  if (staffId) {
    const deleted = await request(`/rest/v1/staff_users?id=eq.${staffId}`, { ...service, method: 'DELETE' });
    if (![200, 204].includes(deleted.status)) cleanupErrors.push(`staff: HTTP ${deleted.status}`);
  }
  if (managerRoleCode) {
    const deleted = await request(`/rest/v1/roles?code=eq.${managerRoleCode}`, { ...service, method: 'DELETE' });
    if (![200, 204].includes(deleted.status)) cleanupErrors.push(`manager role: HTTP ${deleted.status}`);
  }
  if (userId) {
    const deleted = await request(`/auth/v1/admin/users/${userId}`, { ...service, method: 'DELETE' });
    if (![200, 204].includes(deleted.status)) cleanupErrors.push(`identity: HTTP ${deleted.status}`);
  }
  if (seededAdminUserId) {
    const deleted = await request(`/auth/v1/admin/users/${seededAdminUserId}`, { ...service, method: 'DELETE' });
    if (![200, 204].includes(deleted.status)) cleanupErrors.push(`seeded admin identity: HTTP ${deleted.status}`);
  }
  if (cleanupErrors.length) throw new Error(`Test cleanup failed (${cleanupErrors.join(', ')})`);
}
