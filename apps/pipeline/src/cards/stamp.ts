/**
 * Which data a stored card was drawn from, kept inside the PNG itself as a
 * text chunk. The card and its stamp are one file, so they can never
 * disagree, and the Blobs port needs no metadata.
 */

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** The signature, then IHDR: length, type, 13 bytes of data, CRC. */
const AFTER_IHDR = 8 + 25;
/** IEND: no data. */
const IEND = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
const KEYWORD = "bd-card\0";

const at = (bytes: Uint8Array, offset: number, expected: readonly number[]) =>
  expected.every((b, i) => bytes[offset + i] === b);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** The stamp's text chunk: length, "tEXt", keyword and stamp, CRC. */
function chunk(stamp: string): Uint8Array {
  const body = new TextEncoder().encode(`tEXt${KEYWORD}${stamp}`);
  const out = new Uint8Array(body.length + 8);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length - 4);
  out.set(body, 4);
  view.setUint32(4 + body.length, crc32(body));
  return out;
}

/** `png` with `stamp` (ASCII) written into it, right after its header. */
export function withStamp(png: Uint8Array, stamp: string): Uint8Array {
  if (!at(png, 0, SIGNATURE)) throw new Error("not a PNG");
  const text = chunk(stamp);
  const out = new Uint8Array(png.length + text.length);
  out.set(png.subarray(0, AFTER_IHDR));
  out.set(text, AFTER_IHDR);
  out.set(png.subarray(AFTER_IHDR), AFTER_IHDR + text.length);
  return out;
}

/** True when `bytes` is a whole PNG that carries exactly `stamp`. */
export function hasStamp(bytes: Uint8Array, stamp: string): boolean {
  return (
    at(bytes, 0, SIGNATURE) &&
    at(bytes, AFTER_IHDR, [...chunk(stamp)]) &&
    at(bytes, bytes.length - IEND.length, IEND)
  );
}
