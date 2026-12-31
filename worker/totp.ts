// Códigos de 6 dígitos que cambian cada 30 segundos (RFC 6238), como los de Google Authenticator.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function nuevoSecreto(): string {
  // 256 es múltiplo de 32: cada letra sale igual de seguido
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => ABC[b % 32]).join('');
}

function desdeBase32(s: string): Uint8Array<ArrayBuffer> {
  let bits = 0;
  let v = 0;
  const salida: number[] = [];
  for (const c of s) {
    v = (v << 5) | ABC.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      salida.push((v >>> bits) & 255);
      v &= (1 << bits) - 1;
    }
  }
  return new Uint8Array(salida);
}

export const pasoDe = (ms: number) => Math.floor(ms / 30_000);

export async function codigoDe(secreto: string, paso: number): Promise<string> {
  const m = new DataView(new ArrayBuffer(8));
  m.setUint32(0, Math.floor(paso / 2 ** 32));
  m.setUint32(4, paso >>> 0);
  const clave = await crypto.subtle.importKey('raw', desdeBase32(secreto), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', clave, m.buffer));
  const i = h[19] & 15;
  const n = ((h[i] & 127) << 24) | (h[i + 1] << 16) | (h[i + 2] << 8) | h[i + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/** En qué paso cae ese código, o null. Acepta el anterior y el siguiente (relojes un poco movidos) y ninguno ya usado. */
export async function revisarCodigo(secreto: string, codigo: string, ultimo: number): Promise<number | null> {
  const ya = pasoDe(Date.now());
  for (const p of [ya, ya - 1, ya + 1]) if (p > ultimo && (await codigoDe(secreto, p)) === codigo) return p;
  return null;
}
