// Leer códigos con la cámara: el QR de la etiqueta y, donde hace falta, el código de barras o cuadrado del número de serie (VIN).
import type { RespuestaCodigo } from '../shared/vin';
import { api } from './api';

/** ¿Este auto ya está en el inventario? */
export const buscarCodigo = (q: string) => api<RespuestaCodigo>(`/carros/por-codigo?q=${encodeURIComponent(q)}`);

let lector: Promise<(x: ImageData | Blob) => Promise<string[]>> | null = null;
/** El lector de códigos de barras pesa cerca de 1 MB: se baja la primera vez que se escanea. */
export function lectorDeBarras() {
  lector ??= (async () => {
    const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
    await prepareZXingModule({ overrides: { locateFile: () => wasm }, fireImmediately: true });
    return async (x: ImageData | Blob) => {
      const r = await readBarcodes(x, { formats: ['QRCode', 'DataMatrix', 'PDF417', 'Code39', 'Code128', 'Code93'], tryHarder: true, maxNumberOfSymbols: 4 });
      return r.filter((c) => c.isValid && c.text).map((c) => c.text);
    };
  })();
  lector.catch(() => (lector = null));
  return lector;
}
