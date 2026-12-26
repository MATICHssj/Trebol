// Genera las dos claves para mandar avisos al celular (una pareja por cliente). Uso: npm run claves-avisos
// La pública va en wrangler.jsonc; la privada se guarda como secreto en Cloudflare y no se escribe en ningún archivo.
import { webcrypto } from 'node:crypto';

const par = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publica = Buffer.from(await webcrypto.subtle.exportKey('raw', par.publicKey)).toString('base64url');
const { d } = await webcrypto.subtle.exportKey('jwk', par.privateKey);
console.log(`1. En wrangler.jsonc agrega:   "vars": { "VAPID_PUBLICA": "${publica}" }

2. Guarda la privada como secreto (pega el valor cuando lo pida):
   npx wrangler secret put VAPID_PRIVADA

   ${d}

3. Publica otra vez. Si cambias las claves, cada persona tiene que volver a activar los avisos en su teléfono.`);
