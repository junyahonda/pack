const prefix = 'P1.';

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

export async function encodeList(list) {
  const snapshot = [list.name, list.items.map(({ text, checked }) => checked ? [text] : text)];
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
  const packed = await transform(bytes, new CompressionStream('deflate'));
  return prefix + base64url(new Uint8Array(packed));
}

export async function decodeList(input) {
  const code = input.trim().split('#').at(-1);
  if (!/^P1\.[A-Za-z0-9_-]+$/.test(code)) throw new Error('Invalid packing code');
  const bytes = fromBase64url(code.slice(prefix.length));
  const expanded = await transform(bytes, new DecompressionStream('deflate'));
  const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(expanded));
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
