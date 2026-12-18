import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'crypto';

function key() {
  const k = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY ?? '', 'base64');
  if (k.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY must be 32 random bytes, base64-encoded (openssl rand -base64 32)');
  return k;
}

/** Encrypt a secret (Meta access tokens) before it touches the database or a cookie. */
export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), enc.toString('base64url')].join('.');
}

export function unseal(sealed: string) {
  const [v, iv, tag, enc] = sealed.split('.');
  if (v !== 'v1') throw new Error('Unknown token format');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64url')), d.final()]).toString('utf8');
}

export const sign = (payload: string) => `${payload}.${createHmac('sha256', key()).update(payload).digest('base64url')}`;

/** Returns the payload if the signature is ours, otherwise null. */
export function verify(signed: string) {
  const i = signed.lastIndexOf('.');
  if (i < 1) return null;
  const expected = Buffer.from(sign(signed.slice(0, i))), got = Buffer.from(signed);
  return expected.length === got.length && timingSafeEqual(expected, got) ? signed.slice(0, i) : null;
}
