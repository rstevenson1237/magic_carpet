// A whole game as text that is small enough to send: JSON, compressed, in base64, cut into pieces.

/** Characters in one piece. Browsers promise to take messages of 16 KB between them. */
const PIECE = 12_000;
/** The most pieces that are taken, which is far above any state of this game. */
export const MOST_PIECES = 1000;
/** The most bytes that a state may unpack to. */
const MOST_BYTES = 64_000_000;

async function through(data: Uint8Array, by: TransformStream<BufferSource, Uint8Array>, most = Infinity): Promise<Uint8Array> {
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (const reader = new Blob([data as BlobPart]).stream().pipeThrough(by as unknown as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>).getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) throw new Error('the state is too large');
    pieces.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) { all.set(piece, at); at += piece.length; }
  return all;
}

export async function pack(value: unknown): Promise<string[]> {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('gzip'));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const text = btoa(binary);
  return Array.from({ length: Math.ceil(text.length / PIECE) }, (_, i) => text.slice(i * PIECE, (i + 1) * PIECE));
}

export async function unpack(pieces: readonly string[]): Promise<unknown> {
  const bytes = Uint8Array.from(atob(pieces.join('')), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip'), MOST_BYTES)));
}
