export const ROOM_CODE = /^[A-Z]{4}$/;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function randomCode(random = crypto) {
  let code = '';
  const bytes = new Uint8Array(8);
  while (code.length < 4) {
    random.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < 234) code += alphabet[byte % 26];
      if (code.length === 4) break;
    }
  }
  return code;
}

export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function tokenHash(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!name || [...name].length > 24 || /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name)) return null;
  return name;
}
