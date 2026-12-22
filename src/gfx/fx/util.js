// Small random and colour helpers for effects.

export const rand = (a, b) => a + Math.random() * (b - a);

export const mul = (c, k, a = 1) => [c[0] * k, c[1] * k, c[2] * k, a];

export const dir3 = (out, up = -1) => { do out.set(rand(-1, 1), rand(up, 1), rand(-1, 1)); while (out.lengthSq() > 1 || out.lengthSq() < 0.01); return out.normalize(); };
