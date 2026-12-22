// Shared form contract for the /dashboard/auth Server Actions (#44): input
// validation mirroring auth-service's bean-validation rules
// (../auth-service/INTERFACES.md §4 + §8) and the serialisable action state.
// Pure module — imported by the Server Actions (authoritative check) and by
// the client forms (inline hints), so the two cannot drift.
import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus } from './userFields';

export type ActionErrorCode =
  | 'session' // no session, no stored token, or token rejected → sign in again
  | 'forbidden' // not ADMIN (here or at auth-service)
  | 'self' // would delete, deactivate or demote the signed-in admin's own account
  | 'validation'
  | 'conflict'
  | 'notFound'
  | 'unavailable'
  | 'unexpected';

export type ActionState =
  | { status: 'idle' }
  /** `created` carries a new device client's one-time secret — rendered once, never stored. */
  | { status: 'ok'; created?: { clientId: string; clientSecret: string } }
  | { status: 'error'; code: ActionErrorCode; message?: string; fieldErrors?: Record<string, string> };

export const IDLE: ActionState = { status: 'idle' };

/** Fields the auth-admin forms render an error for (anything else is shown by FormError only). */
const KNOWN_FIELDS = new Set([
  'username',
  'email',
  'password',
  'newPassword',
  'role',
  'status',
  'id',
  'clientId',
  'description',
]);

// auth-service's constant `details` texts (its INTERFACES.md, "Error messages
// (#151)") → key under `errors.fields`. Everything else keeps the format rule.
const REFUSED: Record<string, Record<string, string>> = {
  username: { 'already in use': 'usernameTaken', 'not available': 'usernameReserved' },
  email: { 'already in use': 'emailTaken' },
  clientId: { 'already exists': 'clientIdTaken', 'not available': 'clientIdReserved' },
};
const REFUSED_KEYS = new Set(Object.values(REFUSED).flatMap((reasons) => Object.values(reasons)));

/** `fieldErrors` with message keys when every detail is a known refusal (#248), else null. */
export function refusedFields(details: Record<string, string> | undefined): Record<string, string> | null {
  const entries = Object.entries(details ?? {}).map(([field, text]) => [field, REFUSED[field]?.[text]] as const);
  return entries.length > 0 && entries.every(([, key]) => key) ? Object.fromEntries(entries) : null;
}

/** Message key for the error of `field`: the refusal reason, or the field's format rule. */
export function fieldErrorKey(field: string, value: string | undefined): string {
  return value !== undefined && REFUSED_KEYS.has(value) ? value : field;
}

/** True when `FieldError` shows an error for `field`. */
export function hasFieldError(state: ActionState, field: string): boolean {
  return state.status === 'error' && !!state.fieldErrors?.[field] && KNOWN_FIELDS.has(field);
}

// A pragmatic email check — auth-service's @Email is authoritative.
const EMAIL = /^[^\s@]+@[^\s@]+$/;
const CLIENT_ID = /^[a-z0-9-]{3,32}$/;

export type FieldErrors = Record<string, string>;

const str = (v: FormDataEntryValue | null): string => (typeof v === 'string' ? v : '');

export function checkUsername(v: string): string | null {
  return v.length >= 3 && v.length <= 50 ? null : 'username';
}
export function checkEmail(v: string): string | null {
  return v.length <= 100 && EMAIL.test(v) ? null : 'email';
}
export function checkPassword(v: string): string | null {
  // auth-service policy (doemefu/homelab-auth-service#150): 15 to 72 (bytes there; characters here, the server re-checks).
  return v.length >= 15 && v.length <= 72 ? null : 'password';
}
export function checkClientId(v: string): string | null {
  return CLIENT_ID.test(v) ? null : 'clientId';
}
export function checkDescription(v: string): string | null {
  return v.length <= 200 ? null : 'description';
}

/** Positive integer id from a form field, or null. */
export function parseId(v: FormDataEntryValue | null): number | null {
  const s = str(v);
  if (!/^[1-9]\d{0,17}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

const asRoleValue = (v: string): UserRole | null => (USER_ROLES.includes(v as UserRole) ? (v as UserRole) : null);
const asStatusValue = (v: string): UserStatus | null =>
  USER_STATUSES.includes(v as UserStatus) ? (v as UserStatus) : null;

type Parsed<T> = { ok: true; value: T } | { ok: false; fieldErrors: FieldErrors };

function collect<T>(value: T, checks: Array<[string, string | null]>): Parsed<T> {
  const fieldErrors: FieldErrors = {};
  for (const [field, err] of checks) if (err) fieldErrors[field] = err;
  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, value };
}

export function parseCreateUser(fd: FormData): Parsed<{ username: string; email: string; password: string; role: UserRole }> {
  const username = str(fd.get('username')).trim();
  const email = str(fd.get('email')).trim();
  // Passwords are taken verbatim — whitespace is significant.
  const password = str(fd.get('password'));
  const role = asRoleValue(str(fd.get('role')));
  return collect({ username, email, password, role: role ?? 'USER' }, [
    ['username', checkUsername(username)],
    ['email', checkEmail(email)],
    ['password', checkPassword(password)],
    ['role', role ? null : 'role'],
  ]);
}

export function parseUpdateUser(
  fd: FormData,
): Parsed<{ id: number; username: string; email: string; role: UserRole; status: UserStatus }> {
  const id = parseId(fd.get('id'));
  const username = str(fd.get('username')).trim();
  const email = str(fd.get('email')).trim();
  const role = asRoleValue(str(fd.get('role')));
  const status = asStatusValue(str(fd.get('status')));
  return collect({ id: id ?? 0, username, email, role: role ?? 'USER', status: status ?? 'ACTIVE' }, [
    ['id', id ? null : 'id'],
    ['username', checkUsername(username)],
    ['email', checkEmail(email)],
    ['role', role ? null : 'role'],
    ['status', status ? null : 'status'],
  ]);
}

export function parseResetPassword(fd: FormData): Parsed<{ id: number; newPassword: string }> {
  const id = parseId(fd.get('id'));
  const newPassword = str(fd.get('newPassword'));
  return collect({ id: id ?? 0, newPassword }, [
    ['id', id ? null : 'id'],
    ['newPassword', checkPassword(newPassword)],
  ]);
}

export function parseCreateDeviceClient(fd: FormData): Parsed<{ clientId: string; description?: string }> {
  const clientId = str(fd.get('clientId')).trim();
  const description = str(fd.get('description')).trim();
  return collect({ clientId, ...(description ? { description } : {}) }, [
    ['clientId', checkClientId(clientId)],
    ['description', checkDescription(description)],
  ]);
}

export function parseClientIdField(fd: FormData): string | null {
  const v = str(fd.get('clientId'));
  return checkClientId(v) ? null : v;
}
