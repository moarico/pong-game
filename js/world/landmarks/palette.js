// Colours and small matrix helpers shared by the landmarks.
import * as THREE from 'three';
import { lin } from '../shape.js';

export const WHITE = lin('#e9edf2'), RED = lin('#d8262c'), STEEL = lin('#8b95a1'), DARK = lin('#20252c'), BLUE = lin('#1f6fe0'), YEL = lin('#ffc21c'), TEAL = lin('#12b5a6'), CONC = lin('#a9a8a2'), ORG = lin('#f2701d');
export const NEON = [[1.6, 0.12, 0.9], [0.1, 1.1, 1.7], [1.7, 0.9, 0.08], [0.5, 0.25, 1.9], [0.2, 1.6, 0.5]], WARM = [1.7, 1.15, 0.5];
export const GLOW = { glow: 1 }, MET = { me: 1, ro: 0.4 };
export const M4 = () => new THREE.Matrix4(), mul = (...a) => a.reduce((m, x) => m.multiply(x), M4());
export const mv = (x, y, z) => M4().makeTranslation(x, y, z), rx = (a) => M4().makeRotationX(a), ry = (a) => M4().makeRotationY(a), rz = (a) => M4().makeRotationZ(a);
export const cat = (p, i, t, k) => { const n = p.length, a = p[(i - 1 + n) % n][k], b = p[i % n][k], c = p[(i + 1) % n][k], d = p[(i + 2) % n][k]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
