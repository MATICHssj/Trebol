import { DEMO } from './modo';

interface Descargas {
  save(req: { filename: string; data: Blob | string }): Promise<{ status: string }>;
}
type ClaudeGlobal = { use?: (nombre: string) => Promise<unknown> };

/** ¿Se pueden descargar archivos aquí? (en la demo depende del permiso de descargas) */
export async function descargasDisponibles(): Promise<boolean> {
  if (!DEMO) return true;
  return !!(await capacidadDescargas());
}

async function capacidadDescargas(): Promise<Descargas | null> {
  const claude = (window as unknown as { claude?: ClaudeGlobal }).claude;
  if (!claude?.use) return null;
  try {
    return (await claude.use('downloads')) as Descargas | null;
  } catch {
    return null;
  }
}

/** Guarda un archivo generado en el dispositivo. */
export async function guardarArchivo(nombre: string, datos: Blob) {
  if (DEMO) {
    const d = await capacidadDescargas();
    if (!d) throw new Error('Las descargas no están disponibles en esta vista de la demostración.');
    try {
      await d.save({ filename: nombre, data: datos });
    } catch (e) {
      const codigo = (e as { code?: string })?.code;
      if (codigo === 'declined') return;
      throw new Error('No se pudo guardar el archivo en esta vista de la demostración.');
    }
    return;
  }
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(datos);
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
}
