// Mends two faults the car models came with. Some surfaces point the wrong way, so windows
// mirrored the grass and doors shaded unevenly. And the baked shade of a panel gap ran across the
// whole panel wherever the panel is made of a few large triangles.
const SMOOTH = 4; // the first few materials are paint, glass and trim

export function repair(pos, nrm, mat, idx) {
  const n = pos.length / 3, sum = new Float32Array(n * 3), area = new Float32Array(n), open = new Float32Array(n), count = new Uint16Array(n);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (mat[a * 4] >= SMOOTH) continue;
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, k = Math.hypot(x, y, z) / 2;
    if (!k) continue;
    const light = Math.max(mat[a * 4 + 1], mat[b * 4 + 1], mat[c * 4 + 1]);
    for (const i of [a, b, c]) {
      const s = x * nrm[i * 4] + y * nrm[i * 4 + 1] + z * nrm[i * 4 + 2] < 0 ? -1 : 1; // some panels are modelled inside out
      sum[i * 3] += x * s; sum[i * 3 + 1] += y * s; sum[i * 3 + 2] += z * s;
      area[i] += k; open[i] += k * light; count[i]++;
    }
  }
  for (let i = 0; i < n; i++) {
    if (!area[i]) continue;
    const l = Math.hypot(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]);
    if (l > 0) {
      const x = sum[i * 3] / l, y = sum[i * 3 + 1] / l, z = sum[i * 3 + 2] / l;
      if ((x * nrm[i * 4] + y * nrm[i * 4 + 1] + z * nrm[i * 4 + 2]) / 32767 < 0.94) { nrm[i * 4] = x * 32767; nrm[i * 4 + 1] = y * 32767; nrm[i * 4 + 2] = z * 32767; }
    }
    // small triangles sit in the gap itself and keep their shade
    const k = Math.min(1, Math.max(0, (area[i] / count[i] - 0.25) / 1.25)), o = mat[i * 4 + 1];
    mat[i * 4 + 1] = o + (Math.max(o, open[i] / area[i]) - o) * k;
  }
}
