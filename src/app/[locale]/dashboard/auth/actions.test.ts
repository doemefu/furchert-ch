import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.fn();
const getAdminAccessToken = vi.fn();
const revalidatePath = vi.fn();
const client = {
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  getUser: vi.fn(),
  resetPassword: vi.fn(),
  createDeviceClient: vi.fn(),
  deleteDeviceClient: vi.fn(),
};

vi.mock('@/auth', () => ({ auth }));
vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/authadmin/accessToken', () => ({ getAdminAccessToken }));
vi.mock('@/lib/authadmin/client', async (orig) => ({ ...(await orig<object>()), ...client }));

const actions = await import('./actions');
const IDLE = { status: 'idle' } as const;

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const validUser = { username: 'alice', email: 'a@x.ch', password: 'x'.repeat(15), role: 'USER' };

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { role: 'ADMIN' } });
  getAdminAccessToken.mockResolvedValue({ ok: true, token: 'admin-token', subject: 'dominic' });
  client.getUser.mockResolvedValue({ ok: true, data: { id: 9, username: 'someone-else' } });
});

describe('role gate', () => {
  it('rejects a missing session', async () => {
    auth.mockResolvedValue(null);
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'session' });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('treats a throwing auth() as no session', async () => {
    auth.mockRejectedValue(new Error('bad cookie'));
    expect(await actions.deleteUserAction(IDLE, fd({ id: '1' }))).toEqual({ status: 'error', code: 'session' });
  });

  it.each([{ role: 'USER' }, {}, { role: 'admin' }])('rejects a non-ADMIN session (%o)', async (user) => {
    auth.mockResolvedValue({ user });
    expect(await actions.deleteDeviceClientAction(IDLE, fd({ clientId: 'terra1' }))).toEqual({ status: 'error', code: 'forbidden' });
    expect(client.deleteDeviceClient).not.toHaveBeenCalled();
  });

  it('asks to sign in again when no access token is available', async () => {
    getAdminAccessToken.mockResolvedValue({ ok: false, reason: 'no_token' });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'session' });
    expect(client.createUser).not.toHaveBeenCalled();
  });
});

describe('mutations', () => {
  it('checks the session before reporting validation errors', async () => {
    auth.mockResolvedValue(null);
    expect(await actions.createUserAction(IDLE, fd({ ...validUser, email: 'nope' }))).toEqual({ status: 'error', code: 'session' });
  });

  it('validates before calling auth-service', async () => {
    const r = await actions.createUserAction(IDLE, fd({ ...validUser, email: 'nope' }));
    expect(r).toEqual({ status: 'error', code: 'validation', fieldErrors: { email: 'email' } });
    expect(client.createUser).not.toHaveBeenCalled();
  });

  it('creates a user with the admin token and revalidates the page', async () => {
    client.createUser.mockResolvedValue({ ok: true, data: {} });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'ok' });
    expect(client.createUser).toHaveBeenCalledWith('admin-token', validUser);
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/dashboard/auth', 'page');
  });

  it('updates a user by id', async () => {
    client.updateUser.mockResolvedValue({ ok: true, data: {} });
    await actions.updateUserAction(IDLE, fd({ id: '5', username: 'alice', email: 'a@x.ch', role: 'ADMIN', status: 'INACTIVE' }));
    expect(client.updateUser).toHaveBeenCalledWith('admin-token', 5, { username: 'alice', email: 'a@x.ch', role: 'ADMIN', status: 'INACTIVE' });
  });

  it('refuses to delete the signed-in admin', async () => {
    client.getUser.mockResolvedValue({ ok: true, data: { id: 2, username: 'dominic' } });
    expect(await actions.deleteUserAction(IDLE, fd({ id: '2' }))).toEqual({ status: 'error', code: 'self' });
    expect(client.deleteUser).not.toHaveBeenCalled();
  });

  it.each([
    { role: 'USER', status: 'ACTIVE' },
    { role: 'ADMIN', status: 'INACTIVE' },
  ])('refuses to demote or deactivate the signed-in admin (%o)', async (change) => {
    client.getUser.mockResolvedValue({ ok: true, data: { id: 2, username: 'dominic' } });
    const r = await actions.updateUserAction(IDLE, fd({ id: '2', username: 'dominic', email: 'd@x.ch', ...change }));
    expect(r).toEqual({ status: 'error', code: 'self' });
    expect(client.updateUser).not.toHaveBeenCalled();
  });

  it('lets the admin change their own email', async () => {
    client.getUser.mockResolvedValue({ ok: true, data: { id: 2, username: 'dominic' } });
    client.updateUser.mockResolvedValue({ ok: true, data: {} });
    expect(await actions.updateUserAction(IDLE, fd({ id: '2', username: 'dominic', email: 'new@x.ch', role: 'ADMIN', status: 'ACTIVE' }))).toEqual({ status: 'ok' });
  });

  it('refuses to rename the signed-in admin (would detach the session subject)', async () => {
    client.getUser.mockResolvedValue({ ok: true, data: { id: 2, username: 'dominic' } });
    const r = await actions.updateUserAction(IDLE, fd({ id: '2', username: 'dominic2', email: 'd@x.ch', role: 'ADMIN', status: 'ACTIVE' }));
    expect(r).toEqual({ status: 'error', code: 'self' });
    expect(client.updateUser).not.toHaveBeenCalled();
  });

  it('fails closed when the admin subject is unknown', async () => {
    getAdminAccessToken.mockResolvedValue({ ok: true, token: 'admin-token', subject: null });
    expect(await actions.deleteUserAction(IDLE, fd({ id: '9' }))).toEqual({ status: 'error', code: 'self' });
  });

  it('maps auth-service failures to action errors', async () => {
    client.createUser.mockResolvedValue({ ok: false, kind: 'bad_request', message: 'Username already taken: alice' });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({
      status: 'error',
      code: 'validation',
      message: 'Username already taken: alice',
      fieldErrors: undefined,
    });
    client.createUser.mockResolvedValue({ ok: false, kind: 'unauthorized' });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'session' });
    client.createUser.mockResolvedValue({ ok: false, kind: 'unavailable' });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'unavailable' });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  // 409 since doemefu/homelab-auth-service#103, 400 before; same body. Both must work: the services roll out independently.
  it.each(['conflict', 'bad_request'])('marks the username when it belongs to a client (%s)', async (kind) => {
    const failure = { ok: false, kind, message: 'username not available', fieldErrors: { username: 'not available' } };
    const expected = { status: 'error', code: 'validation', fieldErrors: { username: 'usernameReserved' } };
    client.createUser.mockResolvedValue(failure);
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual(expected);
    client.updateUser.mockResolvedValue(failure);
    expect(
      await actions.updateUserAction(IDLE, fd({ id: '5', username: 'device-service', email: 'a@x.ch', role: 'USER', status: 'ACTIVE' })),
    ).toEqual(expected);
  });

  it.each([
    ['username', 'usernameTaken'],
    ['email', 'emailTaken'],
  ])('names the reason when the %s is taken (#248)', async (field, key) => {
    client.createUser.mockResolvedValue({ ok: false, kind: 'bad_request', message: `${field} already in use`, fieldErrors: { [field]: 'already in use' } });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'validation', fieldErrors: { [field]: key } });
  });

  it.each([
    ['already exists', 'clientIdTaken'],
    ['not available', 'clientIdReserved'],
  ])('marks the client id when it %s (#248)', async (detail, key) => {
    client.createDeviceClient.mockResolvedValue({ ok: false, kind: 'conflict', message: 'x', fieldErrors: { clientId: detail } });
    expect(await actions.createDeviceClientAction(IDLE, fd({ clientId: 'terra1', description: '' }))).toEqual({
      status: 'error',
      code: 'validation',
      fieldErrors: { clientId: key },
    });
  });

  it('keeps auth-service’s message when the details name no known reason', async () => {
    client.createDeviceClient.mockResolvedValue({ ok: false, kind: 'conflict', message: 'client already exists' });
    expect(await actions.createDeviceClientAction(IDLE, fd({ clientId: 'terra1', description: '' }))).toEqual({
      status: 'error',
      code: 'conflict',
      message: 'client already exists',
    });
    const fieldErrors = { username: 'already in use', email: 'must be a well-formed email address' };
    client.createUser.mockResolvedValue({ ok: false, kind: 'bad_request', message: 'Validation failed', fieldErrors });
    expect(await actions.createUserAction(IDLE, fd(validUser))).toEqual({ status: 'error', code: 'validation', message: 'Validation failed', fieldErrors });
  });

  it('returns the one-time device secret only from the create call', async () => {
    client.createDeviceClient.mockResolvedValue({
      ok: true,
      data: { clientId: 'terra1', clientSecret: 's3cr3t', scopes: ['mqtt:pub'], createdAt: null },
    });
    expect(await actions.createDeviceClientAction(IDLE, fd({ clientId: 'terra1', description: 'Greenhouse' }))).toEqual({
      status: 'ok',
      created: { clientId: 'terra1', clientSecret: 's3cr3t' },
    });
    expect(client.createDeviceClient).toHaveBeenCalledWith('admin-token', { clientId: 'terra1', description: 'Greenhouse' });
  });

  it('rejects an invalid client id on revoke', async () => {
    expect(await actions.deleteDeviceClientAction(IDLE, fd({ clientId: '../users' }))).toEqual({
      status: 'error',
      code: 'validation',
      fieldErrors: { clientId: 'clientId' },
    });
    expect(client.deleteDeviceClient).not.toHaveBeenCalled();
  });

  it('does not revalidate after a password reset', async () => {
    client.resetPassword.mockResolvedValue({ ok: true, data: null });
    expect(await actions.resetPasswordAction(IDLE, fd({ id: '2', newPassword: 'x'.repeat(15) }))).toEqual({ status: 'ok' });
    expect(client.resetPassword).toHaveBeenCalledWith('admin-token', 2, 'x'.repeat(15));
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
