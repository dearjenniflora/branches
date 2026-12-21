// Only canonical 16-bit mono PCM leaves the device. No original name or metadata.
export const rate = 16000, seconds = 30, maxBytes = 44 + rate * seconds * 2;
export function wavHeader(size) {
  const bytes = new Uint8Array(44);
  const view = new DataView(bytes.buffer);
  const text = new TextEncoder();
  bytes.set(text.encode("RIFF"));
  bytes.set(text.encode("WAVEfmt "), 8);
  bytes.set(text.encode("data"), 36);
  view.setUint32(4, size - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, size - 44, true);
  return bytes;
}
