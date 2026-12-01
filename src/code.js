const prefix = 'P1.';
const maxSnapshotBytes = 256 * 1024;

function base64url(bytes) {
  let encoded = '';
  for (const byte of bytes) encoded += String.fromCharCode(byte);
  return btoa(encoded).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64url(encoded) {
  return Uint8Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

async function transform(bytes, stream) {
  return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();
}

async function unpack(bytes) {
  let offset = 0;
  const input = new ReadableStream({
    pull(controller) {
      if (offset === bytes.length) {
        controller.close();
        return;
      }
      const end = Math.min(offset + 1024, bytes.length);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
  const reader = input.pipeThrough(new DecompressionStream('deflate')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let json = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return json + decoder.decode();
      size += value.byteLength;
      if (size > maxSnapshotBytes) throw new RangeError('Packing snapshot is too large');
      json += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function encodeList(list) {
  const snapshot = [list.name, list.items.map(({ text, checked }) => checked ? [text] : text)];
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  if (bytes.byteLength > maxSnapshotBytes) throw new RangeError('Packing snapshot is too large');
  const packed = await transform(bytes, new CompressionStream('deflate'));
  return prefix + base64url(new Uint8Array(packed));
}

export async function decodeList(input) {
  const code = input.trim().split('#').at(-1);
  if (!/^P1\.[A-Za-z0-9_-]+$/.test(code)) throw new Error('Invalid packing code');
  const bytes = fromBase64url(code.slice(prefix.length));
  const snapshot = JSON.parse(await unpack(bytes));
  if (!Array.isArray(snapshot) || snapshot.length !== 2 || typeof snapshot[0] !== 'string' ||
      !Array.isArray(snapshot[1]) || !snapshot[1].every(item => typeof item === 'string' ||
        (Array.isArray(item) && item.length === 1 && typeof item[0] === 'string'))) {
    throw new Error('Invalid packing list');
  }
  const [name, items] = snapshot;
  return { name, items: items.map(item => typeof item === 'string'
    ? { text: item, checked: false }
    : { text: item[0], checked: true }) };
}
