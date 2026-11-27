import { StaffAccount, UserRole } from '../types';

export const LOCAL_STORAGE_KEY_STAFF = 'bac_property_rates_staff_v1';
export const LOCAL_STORAGE_KEY_SESSION = 'bac_active_staff_session_v1';

/**
 * Pure TypeScript SHA-256 fallback so hashing works reliably even in non-HTTPS contexts
 * and matches Google Apps Script Utilities.computeDigest(SHA_256) hex output.
 */
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = ascii + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    if (j >> 8) continue;
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function hashPassword(password: string): Promise<string> {
  const clean = String(password || '');
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(clean);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback to pure JS SHA-256
  }
  return sha256Fallback(clean);
}

export function hashPasswordSync(password: string): string {
  return sha256Fallback(String(password || ''));
}

export const DEFAULT_STAFF_ACCOUNTS: StaffAccount[] = [
  {
    id: 'staff-mgr-1001',
    staffId: 'MGR-1001',
    pin: '1001',
    name: 'Council Revenue Manager',
    role: 'manager',
    assignedZone: 'ALL',
    passwordHash: sha256Fallback('manager123'),
    active: true,
    createdAt: '2026-01-01'
  },
  {
    id: 'staff-col-2001',
    staffId: 'COL-2001',
    pin: '2001',
    name: 'A. Sanyang',
    role: 'collector',
    assignedZone: 'Jabang',
    passwordHash: sha256Fallback('collector123'),
    active: true,
    createdAt: '2026-01-01'
  },
  {
    id: 'staff-col-2002',
    staffId: 'COL-2002',
    pin: '2002',
    name: 'F. Jallow',
    role: 'collector',
    assignedZone: 'Brusubi',
    passwordHash: sha256Fallback('collector123'),
    active: true,
    createdAt: '2026-01-01'
  }
];

export function normalizeStaffAccounts(raw: unknown): StaffAccount[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_STAFF_ACCOUNTS;
  }

  const normalized: StaffAccount[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const staffId = String(r.staffId ?? '').trim();
    const pin = String(r.pin ?? '').trim();
    const name = String(r.name ?? '').trim();
    if (!staffId && !pin) continue;

    const rawRole = String(r.role ?? 'collector').trim().toLowerCase();
    const role: UserRole = rawRole === 'manager' || rawRole === 'admin' ? 'manager' : 'collector';
    const assignedZone =
      role === 'manager'
        ? 'ALL'
        : String(r.assignedZone ?? 'Jabang').trim() || 'Jabang';

    const rawHash = String(r.passwordHash ?? '').trim();
    const passwordHash = rawHash || sha256Fallback('collector123');

    normalized.push({
      id: String(r.id ?? `staff-${i + 1}`),
      staffId: staffId || `STAFF-${pin}`,
      pin: pin || staffId,
      name: name || staffId || 'Council Officer',
      role,
      assignedZone,
      passwordHash,
      active: r.active === undefined ? true : Boolean(r.active),
      createdAt: String(r.createdAt ?? '2026-01-01'),
      lastLoginAt: r.lastLoginAt ? String(r.lastLoginAt) : undefined
    });
  }

  // Guarantee at least one active manager always exists so portal cannot be locked out
  const hasActiveManager = normalized.some((a) => a.role === 'manager' && a.active);
  if (!hasActiveManager) {
    normalized.unshift(DEFAULT_STAFF_ACCOUNTS[0]);
  }

  return normalized;
}

export function loadSavedStaffAccounts(): StaffAccount[] {
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY_STAFF);
    if (saved) {
      return normalizeStaffAccounts(JSON.parse(saved));
    }
  } catch (e) {
    console.error('Failed to load saved staff accounts', e);
  }
  return DEFAULT_STAFF_ACCOUNTS;
}

export function saveStaffAccountsLocally(accounts: StaffAccount[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_STAFF, JSON.stringify(accounts));
  } catch (e) {
    console.error('Failed to save staff accounts', e);
  }
}

export async function verifyStaffLogin(
  accounts: StaffAccount[],
  identifier: string,
  password: string
): Promise<{ ok: true; user: StaffAccount } | { ok: false; error: string }> {
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanPw = String(password || '');

  if (!cleanId) {
    return { ok: false, error: 'Please enter your Staff ID or PIN.' };
  }
  if (!cleanPw) {
    return { ok: false, error: 'Please enter your password.' };
  }

  const matched = accounts.find(
    (acc) =>
      acc.staffId.trim().toLowerCase() === cleanId ||
      acc.pin.trim().toLowerCase() === cleanId
  );

  if (!matched) {
    return { ok: false, error: 'Invalid Staff ID / PIN or password.' };
  }

  if (!matched.active) {
    return {
      ok: false,
      error: 'This account is currently deactivated. Contact your Revenue Manager.'
    };
  }

  const inputHash = await hashPassword(cleanPw);
  const inputSyncHash = hashPasswordSync(cleanPw);
  const stored = String(matched.passwordHash || '').trim();

  // Accept SHA-256 hex digest match OR direct plaintext match (for admin-edited Sheet rows)
  const passwordValid =
    stored === inputHash || stored === inputSyncHash || stored === cleanPw;

  if (!passwordValid) {
    return { ok: false, error: 'Invalid Staff ID / PIN or password.' };
  }

  return { ok: true, user: matched };
}

export function loadActiveSessionUser(accounts: StaffAccount[]): StaffAccount | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id?: string; staffId?: string };
    const found = accounts.find(
      (a) => a.active && (a.id === parsed.id || a.staffId === parsed.staffId)
    );
    return found || null;
  } catch {
    return null;
  }
}

export function saveActiveSessionUser(user: StaffAccount | null): void {
  try {
    if (!user) {
      localStorage.removeItem(LOCAL_STORAGE_KEY_SESSION);
      return;
    }
    localStorage.setItem(
      LOCAL_STORAGE_KEY_SESSION,
      JSON.stringify({ id: user.id, staffId: user.staffId })
    );
  } catch {
    // ignore storage quota errors
  }
}
