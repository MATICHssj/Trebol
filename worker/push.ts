// Avisos al celular (Web Push), sin servicios de terceros: se firma con las claves VAPID de esta copia (RFC 8292) y se
// cifra para cada teléfono (RFC 8291), así que Google, Apple o Mozilla solo transportan el aviso, no lo pueden leer.
import type { Env } from './tipos';

export interface Suscripcion {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const enc = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;

export function b64url(b: ArrayBuffer | Uint8Array): string {
  let s = '';
  for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function deB64url(s: string): Bytes {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
function unir(...partes: Uint8Array[]): Bytes {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    r.set(p, i);
    i += p.length;
  }
  return r;
}

/** Solo se envía a los servicios de avisos de los navegadores: la dirección la manda el teléfono y no se le cree sin revisar. */
export function direccionValida(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    const h = u.hostname;
    return (
      u.protocol === 'https:' &&
      (h === 'fcm.googleapis.com' || h.endsWith('.push.services.mozilla.com') || h.endsWith('.notify.windows.com') || h.endsWith('.push.apple.com'))
    );
  } catch {
    return false;
  }
}

async function hkdf(sal: Bytes, material: Bytes, info: Bytes, largo: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, largo * 8));
}

/** Cifra el aviso para un teléfono (aes128gcm). */
export async function cifrar(s: Suscripcion, mensaje: string): Promise<Bytes> {
  const suya = deB64url(s.p256dh);
  const par = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const mia = new Uint8Array((await crypto.subtle.exportKey('raw', par.publicKey)) as ArrayBuffer);
  const publica = await crypto.subtle.importKey('raw', suya, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publica } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0], par.privateKey, 256));
  const ikm = await hkdf(deB64url(s.auth), compartido, unir(enc.encode('WebPush: info\0'), suya, mia), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0') as Bytes, 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0') as Bytes, 12);
  const clave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, clave, unir(enc.encode(mensaje), new Uint8Array([2]))));
  // sal (16) · tamaño de registro (4) · largo de la clave (1) · clave pública (65) · datos
  return unir(sal, new Uint8Array([0, 0, 16, 0, mia.length]), mia, cifrado);
}

/** Firma VAPID para el servicio que recibe el aviso. */
export async function autorizacion(endpoint: string, publica: string, privada: string, sitio: string): Promise<string> {
  const p = deB64url(publica);
  const clave = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: b64url(p.slice(1, 33)), y: b64url(p.slice(33, 65)), d: privada },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const parte = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));
  const cuerpo = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sitio })}`;
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, enc.encode(cuerpo));
  return `vapid t=${cuerpo}.${b64url(firma)}, k=${publica}`;
}

export const pushConfigurado = (env: Env) => !!(env.VAPID_PUBLICA && env.VAPID_PRIVADA);

/** 'baja' = ese teléfono ya no quiere avisos (o desinstaló la app): se olvida. */
export async function enviarPush(env: Env, s: Suscripcion, aviso: { title: string; body: string | null; link: string }, sitio: string): Promise<'ok' | 'baja' | 'error'> {
  if (!direccionValida(s.endpoint)) return 'baja';
  try {
    const r = await fetch(s.endpoint, {
      method: 'POST',
      headers: {
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
        Authorization: await autorizacion(s.endpoint, env.VAPID_PUBLICA!, env.VAPID_PRIVADA!, sitio),
      },
      body: await cifrar(s, JSON.stringify(aviso)),
    });
    if (r.ok) return 'ok';
    if (r.status === 404 || r.status === 410) return 'baja';
    console.error('Aviso al celular no entregado', r.status);
    return 'error';
  } catch (e) {
    console.error('Aviso al celular no entregado', e);
    return 'error';
  }
}
