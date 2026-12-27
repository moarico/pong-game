import * as THREE from 'three';
import { MeshBuilder } from './meshbuilder.js';
import { makeCharacterMaterial } from './charmat.js';
import { REST } from './rig.js';
import { sculptSamurai } from './samurai.js';
import { sculptFoe } from './foes.js';

// ---------------------------------------------------------------------------
// Figures: a skeleton and one skinned, sculpted mesh per character (samurai.js,
// foes.js). Bind pose: standing at the origin, facing +Z, +X on his left. Figures of
// the same kind share one mesh in memory; each has a skeleton of his own.
// ---------------------------------------------------------------------------

// Outfits. Colours are sRGB hex.
export const OUTFITS = {
  samurai: {
    scale: 1,
    hero: true,
    kimono: '#36312d', hakama: '#282423', obi: '#33241b', collar: '#a89a84', trim: '#23201f',
    skin: '#b98665', hair: '#141110', gaiter: '#35302b', tabi: '#2b2624', glove: '#2c2320',
    scarf: '#403b36', strap: '#3b2216', cloak: '#262a37', hat: '#96744a', straw: '#725938',
    cord: '#3a2c20', accent: '#4c2019', plate: '#2b2a2b',
  },
  bandit: {
    scale: 1,
    kimono: '#2c3444', hakama: '#37312a', obi: '#4a2018', collar: '#8a8070', trim: '#1d222d',
    skin: '#a4775a', hair: '#141110', gaiter: '#453d32', tabi: '#423b31', glove: '#5a5042',
    scarf: '#4c3f33', strap: '#3f2818', cloak: '#3a342c', hat: '#96744a', straw: '#8f7443',
    cord: '#5d4a30', accent: '#6a2418', plate: '#2b2a2b',
    mask: '#1f2025', wrap: '#4d3a2a', band: '#9a917f', rag: '#5f5443', mino: '#7a653c', steel: '#a39c92',
  },
  ronin: {
    scale: 1.02,
    kimono: '#54231a', hakama: '#292624', obi: '#221d1a', collar: '#b0a48c', trim: '#33130e',
    skin: '#a07a5e', hair: '#181412', gaiter: '#3a332c', tabi: '#3a342e', glove: '#2a201b',
    scarf: '#3a2a24', strap: '#2e1c12', cloak: '#3a1c14', hat: '#96744a', straw: '#725938',
    cord: '#3a2c20', accent: '#6a4f24', plate: '#26262a',
    armorColor: '#20222a', lacquer: '#19171a', menpo: '#2b2726', cloth: 'damask',
  },
  brute: {
    scale: 1.13,
    kimono: '#2a2422', hakama: '#3a221c', obi: '#1a1412', collar: '#6a5e50', trim: '#141010',
    skin: '#9a6c4e', hair: '#0e0c0c', gaiter: '#2a2420', tabi: '#2e2823', glove: '#241814',
    scarf: '#2a2422', strap: '#2e1c12', cloak: '#1e1b1b', hat: '#96744a', straw: '#725938',
    cord: '#3a2c20', accent: '#8a2c16', plate: '#1d1a1b',
    armorColor: '#48110d', lacquer: '#1a1212', menpo: '#7a1810', cloth: 'damask',
  },
};

const sculpted = new Map(); // outfit -> { geometry, dims }

export function buildFigure(shared, outfitName) {
  const o = OUTFITS[outfitName];
  const bind = {};
  for (const [name, parent, x, y, z] of REST) {
    const p = new THREE.Vector3(x, y, z);
    if (parent) p.add(bind[parent]);
    bind[name] = p;
  }
  let model = sculpted.get(outfitName);
  if (!model) {
    const boneIndex = {};
    REST.forEach(([name], i) => { boneIndex[name] = i; });
    const at = (name, x = 0, y = 0, z = 0) => bind[name].clone().add(new THREE.Vector3(x, y, z));
    const T = (name, x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(bind[name].x + x, bind[name].y + y, bind[name].z + z);
    const B = new MeshBuilder(boneIndex);
    const ctx = { o, B, bind, at, T, dims: {} };
    if (o.hero) sculptSamurai(ctx);
    else sculptFoe(ctx, outfitName);
    model = { geometry: B.build(), dims: ctx.dims };
    sculpted.set(outfitName, model);
  }

  // Bones.
  const bones = {};
  const list = [];
  for (const [name, parent, x, y, z] of REST) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    bones[name] = b;
    list.push(b);
    if (parent) bones[parent].add(b);
  }
  const root = new THREE.Group();
  root.add(bones.hips, bones.sword);
  const material = makeCharacterMaterial(shared);
  if (o.hero) material.uniforms.uCrest.value = 1;
  else material.uniforms.uFill.value.set(1.35, 1.1, 0.86); // they come at you out of the sun
  const mesh = new THREE.SkinnedMesh(model.geometry, material);
  mesh.frustumCulled = false;
  mesh.layers.enable(1);
  root.add(mesh);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  mesh.bind(skeleton);
  root.scale.setScalar(o.scale);
  return { root, bones, mesh, material, skeleton, outfit: o, bind, scale: o.scale, dims: { ...model.dims } };
}
