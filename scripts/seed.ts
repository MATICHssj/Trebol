// Genera seed/demo.sql con los datos de ejemplo para la base real (D1).
// Uso: CLIENTE=<id> node scripts/seed.ts   (la contraseña queda en seed/credenciales.txt, que no se sube a git)
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Cliente } from '../shared/cliente.ts';
import { personasDemo, sentenciasDemo } from '../shared/demo.ts';

const { lugares } = JSON.parse(readFileSync(`clientes/${process.env.CLIENTE || 'tu-agencia'}.json`, 'utf8')) as Cliente;

mkdirSync('seed', { recursive: true });
const ARCHIVO = 'seed/credenciales.txt';

let password: string;
if (existsSync(ARCHIVO)) {
  password = readFileSync(ARCHIVO, 'utf8').match(/Contraseña: (\S+)/)![1];
} else {
  const alfabeto = 'abcdefghjkmnpqrstuvwxyz23456789';
  password = 'demo-' + Array.from(randomBytes(8), (b) => alfabeto[b % alfabeto.length]).join('');
}

const hash = (p: string) => {
  const salt = randomBytes(16);
  return `pbkdf2$100000$${salt.toString('base64')}$${pbkdf2Sync(p, salt, 100_000, 32, 'sha256').toString('base64')}`;
};

const sql = await sentenciasDemo({ ahora: Date.now(), password, hash, lugares });
writeFileSync('seed/demo.sql', '-- Datos de ejemplo generados por scripts/seed.ts\n' + sql.join('\n') + '\n');
writeFileSync(
  ARCHIVO,
  `Cuentas de demostración\nContraseña: ${password}\n\n` +
    personasDemo(lugares).map((u) => `${u.email.padEnd(18)} ${u.name} — ${u.puesto}`).join('\n') +
    '\n',
);
console.log(`✓ seed/demo.sql (${sql.length} sentencias)\n✓ ${ARCHIVO}`);
