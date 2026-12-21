// Loads the game's art. Models live in small binary packs ("SDP1": a JSON header plus raw arrays); textures are
// plain images copied into GPU texture arrays. Hosts that only serve text files get the same packs as base64 JSON.
import * as THREE from 'three';

const PLAIN = !(typeof window !== 'undefined' && window.SD_TEXT_ASSETS);
export const progress = { loaded: 0, total: 1, onChange: null };

async function bytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    progress.loaded += value.length;
    progress.onChange?.();
  }
  const out = new Uint8Array(n);
  n = 0;
  for (const p of parts) {
    out.set(p, n);
    n += p.length;
  }
  return out;
}

function unbase64(u8) {
  // skips the JSON quotes; four characters make three bytes
  const T = new Uint8Array(256), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < 64; i++) T[A.charCodeAt(i)] = i;
  let a = 0, b = u8.length;
  while (u8[a] !== 34) a++;
  while (u8[b - 1] !== 34) b--;
  a++; b--;
  let pad = 0;
  while (u8[b - 1 - pad] === 61) pad++;
  const n = ((b - a) / 4) * 3 - pad, out = new Uint8Array(n);
  for (let i = a, o = 0; i < b; i += 4) {
    const v = (T[u8[i]] << 18) | (T[u8[i + 1]] << 12) | (T[u8[i + 2]] << 6) | T[u8[i + 3]];
    out[o++] = v >> 16;
    if (o < n) out[o++] = (v >> 8) & 255;
    if (o < n) out[o++] = v & 255;
  }
  return out;
}

export async function loadPack(name) {
  const raw = await bytes(`assets/models/${name}${PLAIN ? '.bin' : '.json'}`);
  const u8 = PLAIN ? raw : unbase64(raw);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const len = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + len)));
  return { ...head, buf: u8.buffer.slice(u8.byteOffset + 8 + len, u8.byteOffset + u8.byteLength) };
}

export function geometry(pack, name) {
  const d = pack.meshes[name];
  if (!d) return null;
  const g = new THREE.BufferGeometry(), B = pack.buf;
  const q = new Uint16Array(B, d.p, d.n * 4), pos = new Float32Array(d.n * 3);
  for (let i = 0; i < d.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = d.lo[k] + (q[i * 4 + k] / 65535) * (d.hi[k] - d.lo[k]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(B, d.nr, d.n * 4), 4, true));
  if (d.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(B, d.uv, d.n * 2), 2, true));
  else if (d.uvf !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(B, d.uvf, d.n * 2), 2));
  if (d.c !== undefined) g.setAttribute('acol', new THREE.BufferAttribute(new Uint8Array(B, d.c, d.n * 4), 4, true));
  if (d.j !== undefined) {
    g.setAttribute('aj', new THREE.BufferAttribute(new Uint8Array(B, d.j, d.n * 4), 4));
    g.setAttribute('aw', new THREE.BufferAttribute(new Uint8Array(B, d.w, d.n * 4), 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(d.i32 ? new Uint32Array(B, d.i, d.ni) : new Uint16Array(B, d.i, d.ni), 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...d.lo), new THREE.Vector3(...d.hi));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  g.info = d;
  return g;
}

let scratch = null;
export async function imagePixels(url, w, h) {
  const u8 = await bytes(url);
  const blob = new Blob([u8], { type: 'image/webp' });
  let img;
  if (typeof createImageBitmap === 'function') {
    try { img = await createImageBitmap(blob); } catch { img = null; }
  }
  if (!img) {
    img = new Image();
    const href = URL.createObjectURL(blob);
    img.src = href;
    await img.decode();
    URL.revokeObjectURL(href);
  }
  scratch ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const c = scratch.canvas;
  c.width = w || img.width;
  c.height = h || img.height;
  scratch.drawImage(img, 0, 0, c.width, c.height);
  const px = scratch.getImageData(0, 0, c.width, c.height);
  img.close?.();
  return px;
}

// layers: Uint8Array of RGBA, size*size*4 per layer
export function arrayTexture(data, size, layers, srgb, { aniso = 8, repeat = true } = {}) {
  const t = new THREE.DataArrayTexture(data, size, size, layers);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // the graphics card has its own copy now
  return t;
}
