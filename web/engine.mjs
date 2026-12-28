// Browser and Node binding for the blood-hangul WebAssembly bridge (web/bridge/main.blood).

const MAX_INPUT = 4096; // UTF-8 bytes per argument, mirrors the bridge.
const OUTPUT = 3 * MAX_INPUT + 16; // Worst case: every byte triples, plus a particle.
const OPS = { initials: 0, fromKeys: 1, toKeys: 2, decompose: 3, compose: 5, particle: 7, expand: 12 };
const STYLES = ['compatibility', 'conjoining'];
const PARTICLES = ['topic', 'subject', 'object', 'and', 'direction'];

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

// Lone surrogates have no UTF-8 form; TextEncoder turns them into U+FFFD.
function encode(value) {
  if (typeof value !== 'string') throw new TypeError('expected a string');
  // UTF-8 is never shorter than UTF-16 code units, so huge input is rejected before encoding.
  const bytes = value.length > MAX_INPUT ? null : encoder.encode(value);
  if (!bytes || bytes.length > MAX_INPUT) {
    throw new RangeError(`input exceeds ${MAX_INPUT} UTF-8 bytes`);
  }
  return bytes;
}

function variant(list, value, name) {
  const index = list.indexOf(value);
  if (index < 0) throw new TypeError(`unknown ${name}: ${String(value)}`);
  return index;
}

/** `bytes`: the wasm module as an ArrayBuffer or Uint8Array. All returned methods are synchronous. */
export async function createEngine(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();

  // Copies the inputs into scratch memory, calls `body(pointers, outputPointer)`, then frees it.
  function withScratch(inputs, outputSize, body) {
    const size = inputs.reduce((sum, input) => sum + input.length, outputSize) || 1;
    const base = wasm.blood_alloc(size, 16) >>> 0;
    if (!base) throw new Error('hangul wasm: out of memory');
    try {
      // Take the view after blood_alloc: growing memory detaches earlier buffers.
      const memory = new Uint8Array(wasm.memory.buffer);
      let at = base;
      const pointers = inputs.map((input) => {
        memory.set(input, at);
        at += input.length;
        return at - input.length;
      });
      return body(pointers, at);
    } finally {
      wasm.blood_free(base, size);
    }
  }

  function transform(op, text) {
    const input = encode(text);
    return withScratch([input], OUTPUT, ([pointer], out) => {
      const length = wasm.hangul_text(op, pointer, input.length, out, OUTPUT);
      if (length === -1) return null;
      if (length < 0) throw new Error(`hangul wasm: error ${length}`);
      return decoder.decode(new Uint8Array(wasm.memory.buffer, out, length));
    });
  }

  return Object.freeze({
    /** Earliest match as UTF-8 byte offsets into `text` (not JS string indices), or null. */
    find(text, query) {
      const haystack = encode(text);
      const needle = encode(query);
      return withScratch([haystack, needle], 0, ([a, b]) => {
        const packed = wasm.hangul_find(a, haystack.length, b, needle.length);
        if (packed === -1n) return null;
        if (packed < 0n) throw new Error(`hangul wasm: error ${packed}`);
        return { start: Number(packed >> 32n), end: Number(packed & 0xffffffffn) };
      });
    },
    expandInitialClusters: (query) => transform(OPS.expand, query),
    initials: (text) => transform(OPS.initials, text),
    fromKeys: (text) => transform(OPS.fromKeys, text),
    toKeys: (text) => transform(OPS.toKeys, text),
    decompose: (text, style = 'compatibility') =>
      transform(OPS.decompose + variant(STYLES, style, 'style'), text),
    compose: (text, style = 'compatibility') =>
      transform(OPS.compose + variant(STYLES, style, 'style'), text),
    /** `text` plus the particle, or null when the last character's sound is unknown. */
    withParticle: (text, kind) =>
      transform(OPS.particle + variant(PARTICLES, kind, 'particle'), text),
  });
}
