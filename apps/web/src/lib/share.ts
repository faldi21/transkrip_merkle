import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';

// Codec presentasi <-> fragment URL (F8b, PRD bagian 6).
// Tautan: https://<web>/p#<base64url(deflate(JSON presentasi))>.
// Bagian setelah '#' TIDAK pernah dikirim ke server (fragment), jadi mode selektif tetap tanpa server.

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function encodePresentation(pres: unknown): string {
  return toBase64Url(deflateSync(strToU8(JSON.stringify(pres))));
}

export function decodePresentation(fragment: string): unknown {
  return JSON.parse(strFromU8(inflateSync(fromBase64Url(fragment))));
}

export function shareLink(origin: string, pres: unknown): string {
  return `${origin}/p#${encodePresentation(pres)}`;
}

// QR tidak dibuat bila tautan lebih dari batas ini (PRD 6).
export const QR_MAX_LEN = 2000;
