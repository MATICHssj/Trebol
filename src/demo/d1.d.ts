// Para revisar tipos de la app web: el código del servidor (worker/) usa tipos de Cloudflare D1
// que aquí no existen. Esta es la parte que usamos; la revisión completa está en tsconfig.worker.json.
declare interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: { changes: number; [k: string]: unknown };
}
declare interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  raw<T = unknown[]>(): Promise<T[]>;
}
declare interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<unknown>;
}
// Fotos en R2: la demo no lo usa (las fotos van en la base), solo se declara lo que el servidor llama.
declare interface R2Bucket {
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream } | null>;
  delete(keys: string | string[]): Promise<void>;
}
declare interface ExecutionContext {
  waitUntil(p: Promise<unknown>): void;
}
declare interface ScheduledController {
  scheduledTime: number;
  cron: string;
}
