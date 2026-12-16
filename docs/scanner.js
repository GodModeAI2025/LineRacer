import { scan } from './lib/qr.js';

// Scaling can put QR edges exactly between pixels. Alternate the full image
// with two different, sharper views of the centre instead of retrying one crop.
export function makeScanner() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let native;
  try {
    native = new BarcodeDetector({ formats: ['qr_code'] });
  } catch {}
  return async (frame, attempt) => {
    const w = frame.videoWidth || frame.naturalWidth || frame.width;
    const h = frame.videoHeight || frame.naturalHeight || frame.height;
    if (!w || !h) return;
    const mode = attempt % 4;
    if (native && mode === 0) {
      try {
        const results = await native.detect(frame);
        if (results[0]) return results[0].rawValue;
      } catch {
        native = null;
      }
    }
    const size = Math.min(w, h);
    const crop = mode === 1 ? size : mode === 2 ? size * 0.72 : 0;
    const cw = crop || w,
      ch = crop || h;
    const scale =
      mode === 0
        ? Math.min(1, 1280 / Math.max(cw, ch))
        : mode === 1
          ? Math.min(1.5, 900 / size)
          : mode === 2
            ? Math.min(1.95, 850 / crop)
            : Math.min(0.82, 960 / Math.max(w, h));
    const width = Math.round(cw * scale),
      height = Math.round(ch * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(frame, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height);
    return scan(pixels.data, width, height, { inversionAttempts: 'dontInvert' })?.data;
  };
}
