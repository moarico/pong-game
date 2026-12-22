// Floor plans. Even rows and columns are walls, the rest are rooms.
// walls: # solid  w window  W wide window  2 two windows  s small window  d door  D wide doorway  g garage  S shopfront
//        n inner wall  : inner door  A inner arch  h half wall  r railing
// rooms: l living k kitchen b bed t bath o office s shop g garage w store h hall r diner c bunks a arcade e empty
//        ^ > v < stairs going up that way   . outside   _ hole in the floor
export const PLANS = {
  house: { f: [`
+W+2+w+
2l l:k2
+ +A+n+
wh hnt#
+ + + +
#^nl l2
+#+d+W+`, `
+w+w+w+
wbnbnb2
+:+:+:+
#h h h#
+ +n+:+
#_nb tw
+#+2+w+`], roof: 'gable', along: 'x', yard: 1 },
  garage: { f: [`
+W+2+w+#+
2l l:kng#
+ + +n+ +
w^nh h:g#
+#+d+W+g+`, `
+2+w+2+
#b:hnb2
+n+ + +
#_ h:b#
+w+w+2+`], roof: 'gable', along: 'x', yard: 1 },
  bungalow: { f: [`
+w+W+
2bnk2
+:+ +
#h l2
+ + +
2t:l#
+w+d+`], roof: 'gable', along: 'z', yard: 1 },
  modern: { f: [`
+W+W+w+#+
Wl lAkng#
+ + + + +
W^ h l:g#
+#+d+W+g+`, `
+W+W+W+
Wb:hnb#
+n+ +:+
W_ h ow
+#+W+W+`], roof: 'flat', yard: 1 },
  twostory: { f: [`
+2+W+
#k:lW
+A+ +
wl l#
+ + +
#h ^#
+d+w+`, `
+2+w+
#b:tw
+n+n+
wb:h#
+ + +
#o _#
+w+w+`], roof: 'gable', along: 'z', yard: 1 },
  cabin: { f: [`
+w+#+
wl k#
+ + +
#b lw
+w+d+`], roof: 'gable', along: 'x' },
  lodge: { f: [`
+W+W+w+W+W+
Wl l l k k2
+ + +A+n+n+
wh h h h:t#
+n+ + + +n+
2o:h l lA^#
+w+w+d+W+#+`, `
+2+w+W+w+2+
#b:h h hnb#
+n+:+n+:+:+
2bnbnbnh h2
+n+:+:+ + +
#o:h h h _#
+w+2+W+2+w+`], roof: 'gable', along: 'x' },
  shop: { f: [`
+w+w+#+w+
#w wns s#
+n+:+n+ +
#s s s sS
+ + + + +
#s s s sS
+S+D+S+S+`], roof: 'flat' },
  gas: { f: [`
+w+#+s+
#w:snt#
+n+ +:+
Ws s sW
+S+D+S+`], roof: 'flat' },
  diner: { f: [`
+w+#+#+s+
#k k:rnt#
+A+n+ +:+
Wr r r rW
+S+S+D+S+`], roof: 'flat' },
  arcade: { f: [`
+w+w+#+
#w:a a#
+n+ + +
Sa a aS
+S+D+S+`, `
+2+2+2+
#o:h o2
+ + + +
2o h o#
+W+W+W+`], roof: 'flat', link: 1 },
  office: { f: [`
+2+W+W+2+
Wo:h h r2
+n+ + + +
W^ h l lW
+ + + + +
2_nw:t oW
+S+D+D+S+`, `
+W+2+2+W+
Wo:h:o oW
+n+ +n+n+
W_ h h^#
+ + +:+n+
Wo:h o oW
+W+W+W+W+`, `
+W+W+W+W+
Wo:h h oW
+n+ + + +
W^ h h_#
+n+ +:+n+
Wo:t o oW
+W+W+W+W+`, `
+W+2+2+W+
Wl l:b bW
+ + +n+n+
W_ h h^#
+ + +:+n+
Wk k:b tW
+W+W+W+W+`], roof: 'flat', ups: 1, h: 0 },
  flats: { f: [`
+w+2+2+
#k:h b2
+n+ +n+
2l:h^#
+W+D+w+`, `
+w+2+2+
#k:h:b2
+n+ +n+
2l:^_#
+W+W+w+`, `
+2+w+2+
#b:h:k2
+n+ +n+
2b:_^#
+W+W+w+`], roof: 'flat', ups: 1 },
  parking: { f: [`
+h+h+h+h+h+
De e e e eh
+ + + + + +
h> e e e eh
+ + + + + +
De e e e eD
+h+D+h+h+D+`, `
+h+h+h+h+h+
he e e e eh
+ + + + + +
h_ e e e<h
+ + + + + +
he e e e eh
+h+h+h+h+h+`], roof: 'flat', pillars: 1, ups: 1 },
  warehouse: { f: [`
+#+w+w+#+
gw w w w#
+ + + + +
#w w w wg
+ + + + +
#w^ wnow
+g+#+#+d+`, `
+w+w+w+w+
#_ _ _ _#
+ + + +r+
#_ _ _ w#
+r+ +r+ +
#w _ w w#
+w+w+w+w+`], roof: 'gable', along: 'x', tall: 1 },
  barn: { f: [`
+#+g+#+
#y e y#
+ + + +
wy e yw
+ + + +
#y e y#
+ + + +
#y^e y#
+#+g+#+`, `
+w+W+w+
#y y y#
+r+r+r+
#_ _ _#
+ + + +
#_ _ _#
+r+ +r+
#y _ y#
+w+W+w+`], roof: 'gable', along: 'z' },
  tower: { f: [`
+w+#+
#e e#
+ + +
#> ew
+d+#+`, `
+w+w+
#e ew
+ + +
w_<#
+w+w+`, `
+w+w+
#c cw
+ + +
#>_#
+w+w+`, `
+h+h+
he eh
+ + +
h_ eh
+h+h+`], roof: 'none' },
  keep: { f: [`
+#+s+s+#+
#h h h^#
+ + + + +
sh l l hs
+ + + + +
#w:h h:w#
+#+D+D+#+`, `
+s+W+W+s+
#b:h h_#
+n+ + + +
#o:l l^#
+n+ + + +
sb:h hnt#
+s+W+W+s+`, `
+h+h+h+h+
he e e eh
+ + + + +
he e e_h
+ + + + +
he e e eh
+h+h+h+h+`], roof: 'none' },
  bank: { f: [`
+s+#+#+s+
#wno:o o#
+:+n+n+n+
Wh h h hW
+ + + + +
W^ r l hW
+W+D+D+W+`, `
+2+W+W+2+
2o:h h:o2
+n+ + +n+
2_ h h:o2
+2+W+W+2+`], roof: 'flat' },
  factory: { f: [`
+g+w+w+g+w+
#w w w w w#
+ + + + + +
gw w e w wg
+ + + + + +
#w e e w^#
+ + + + + +
#o:w w w w#
+w+d+g+w+#+`, `
+w+w+w+w+w+
#w _ _ w w#
+ +r+r+ + +
#w _ _ w w#
+ +r+r+ + +
#w w w w_#
+r+r+r+r+n+
#_ _ _ _ _#
+w+w+w+w+w+`], roof: 'gable', along: 'x' },
  hut: { f: [`
+W+w+
Wl k#
+D+S+`], roof: 'gable', along: 'x' },
  boathouse: { f: [`
+g+w+
#w w#
+ + +
ww ld
+w+2+`], roof: 'gable', along: 'z' },
  ruin: { f: [`
+#+h+s+
#e . es
+ + + +
h. e .h
+ + + +
#e e ch
+h+d+#+`, `
+#+ +#+
#e . . 
+ + + +
 . . . 
+ + + +
#. . . 
+ + + +`], roof: 'none' },
};

// Towers: the office and hotel floors stacked high behind glass
{
  const glass = (t) => t.replace(/^\+[^\n]*\+$/gm, (r) => r).split('\n').map((r, y, a) => { if (!r.length) return r; const edge = y <= 1 || y === a.length - 1; return edge ? r.replace(/[wW2#s]/g, 'S') : r.replace(/^[wW2#s]/, 'S').replace(/[wW2#s]$/, 'S'); }).join('\n');
  const O = PLANS.office.f, F = PLANS.flats.f, tall = (f, n, g) => [f[0], ...Array.from({ length: n - 1 }, (_, i) => g(f[1 + (i % 2) + (i > 3 && f[3] && i % 2 === 0 ? 2 : 0)] || f[1 + (i % 2)]))];
  PLANS.sky = { f: tall(O, 12, glass), roof: 'flat', ups: 1, h: 0, sky: 1 };
  PLANS.sky2 = { f: tall(O, 9, glass), roof: 'flat', ups: 1, h: 0, sky: 1 };
  PLANS.high = { f: tall(F, 7, (t) => t), roof: 'flat', ups: 1, sky: 1 };
}

const G = (v) => [v, v, v];
const C = { white: [1.02, 1.00, 0.95], cream: [1.02, 0.94, 0.80], blue: [0.60, 0.70, 0.80], teal: [0.52, 0.68, 0.66], yellow: [1.02, 0.86, 0.56], red: [0.74, 0.30, 0.24], brick: [0.88, 0.52, 0.42], green: [0.58, 0.67, 0.52], pink: [0.96, 0.78, 0.71], navy: [0.26, 0.33, 0.44], wood: [0.86, 0.63, 0.43], dark: [0.44, 0.33, 0.25], grey: G(0.76), char: [0.33, 0.34, 0.36], slate: [0.42, 0.46, 0.53], tan: [0.90, 0.78, 0.60], purple: [0.62, 0.58, 0.70], orange: [0.94, 0.62, 0.40], stone: [0.84, 0.81, 0.75] };
const S = (out, inn, trim, roof, mat, o = {}) => ({ out, in: inn, trim, roof, mat, floor: [4, [0.95, 0.66, 0.40]], under: [0, C.white], ...o });
export const STYLES = {
  blue: S([1, C.blue], [13, C.cream], C.white, [5, C.char], 'wood', { shut: C.navy, door: C.red }), yellow: S([1, C.yellow], [0, C.white], C.white, [5, C.brick], 'wood', { shut: C.dark, door: C.teal }),
  white: S([1, C.white], [13, [0.74, 0.88, 0.92]], C.white, [5, C.slate], 'wood', { shut: C.slate, door: C.red }), green: S([1, C.green], [0, C.cream], C.white, [5, C.dark], 'wood', { shut: C.dark, door: C.yellow }), pink: S([1, C.pink], [13, C.white], C.white, [5, C.slate], 'wood', { shut: C.white, door: C.navy }),
  brick: S([2, C.brick], [0, C.cream], C.white, [5, C.char], 'stone', { door: C.navy, shut: C.char }), tealB: S([1, C.teal], [0, C.white], C.white, [5, C.brick], 'wood', { shut: C.white, door: C.orange }),
  modern: S([0, C.white], [0, C.white], C.char, [7, C.grey], 'stone', { door: C.orange, edge: [4, C.wood] }), modern2: S([3, C.wood], [0, C.white], C.char, [7, C.char], 'wood', { door: C.white }),
  log: S([14, [1.0, 0.64, 0.38]], [3, C.wood], C.dark, [5, [0.34, 0.44, 0.32]], 'wood', { door: C.red, post: [14, C.dark] }), logRed: S([14, C.wood], [3, C.tan], C.dark, [5, C.brick], 'wood', { door: C.green, post: [14, C.dark] }),
  barn: S([3, C.red], [3, C.wood], C.white, [8, C.char], 'wood', { door: C.white, floor: [4, C.tan] }), hut: S([3, [0.52, 0.72, 0.72]], [3, C.tan], C.white, [3, C.tan], 'wood', { door: C.orange }), hut2: S([3, C.orange], [3, C.tan], C.white, [3, C.tan], 'wood', { door: C.teal }),
  city: S([2, C.brick], [0, C.cream], C.tan, [7, C.grey], 'stone', { door: C.char }), cityG: S([7, C.stone], [0, C.white], C.char, [7, C.grey], 'stone', { door: C.teal, floor: [12, C.slate] }), cityT: S([10, [0.60, 0.72, 0.80]], [0, C.white], C.white, [7, C.grey], 'metal', { door: C.orange, floor: [12, C.slate] }), cityO: S([0, C.orange], [13, C.white], C.white, [7, C.grey], 'stone', { door: C.navy }), cityP: S([0, C.purple], [0, C.white], C.yellow, [7, C.grey], 'stone', { door: C.yellow, floor: [11, C.white] }), cityB: S([2, C.stone], [13, C.tan], C.white, [7, C.char], 'stone', { door: C.red }),
  skyA: S([10, [0.20, 0.30, 0.42]], [0, C.white], [0.16, 0.20, 0.27], [7, C.grey], 'metal', { door: C.char, floor: [12, C.slate] }), skyB: S([7, [1.06, 1.04, 1.0]], [0, C.white], [0.92, 0.94, 0.98], [7, C.grey], 'metal', { door: C.teal, floor: [12, C.slate] }), skyC: S([2, [0.80, 0.42, 0.34]], [0, C.cream], C.cream, [7, C.grey], 'stone', { door: C.navy }),
  shop: S([0, C.white], [10, C.white], C.red, [7, C.grey], 'stone', { door: C.red, floor: [11, C.white] }), shopT: S([1, C.teal], [10, C.white], C.white, [7, C.grey], 'stone', { door: C.orange, floor: [11, C.white] }), diner: S([10, C.pink], [10, C.white], C.white, [7, C.grey], 'stone', { door: C.teal, floor: [11, C.pink] }),
  metal: S([8, [0.52, 0.66, 0.78]], [9, C.grey], C.char, [8, C.slate], 'metal', { door: C.yellow, floor: [7, C.grey] }), rust: S([8, [0.84, 0.56, 0.42]], [9, C.stone], C.char, [8, C.char], 'metal', { door: C.yellow, floor: [7, C.grey] }), park: S([7, C.grey], [7, C.grey], C.yellow, [15, C.grey], 'stone', { floor: [15, C.grey] }),
  castle: S([6, C.stone], [6, C.tan], C.dark, [5, C.navy], 'stone', { door: C.dark, floor: [6, C.stone], post: [6, C.stone], under: [4, C.dark] }), tower: S([4, C.wood], [4, C.tan], C.dark, [5, C.dark], 'wood', { door: C.dark, under: [4, C.dark] }),
};

// Furniture for each room: [prop, where]; where: t against a solid wall, s against any wall, c middle, x corner, o anywhere
const R = (...a) => a;
export const ROOMS = {
  l: R(R('sofa', 's'), R('tv', 't'), R('rug', 'c'), R('coffee', 'c'), R('sofa2', 's'), R('armchair', 's'), R('lounge', 's'), R('lamp', 'x'), R('bookshelf', 't'), R('plant', 'x'), R('clock', 't'), R('fireplace', 't'), R('nightstand', 'x')),
  k: R(R('fridge', 't'), R('stove', 's'), R('sink', 's'), R('counter', 's'), R('counter', 's'), R('cabinet', 't'), R('table', 'c'), R('chair', 'n'), R('chair', 'n'), R('chair', 'n'), R('plant', 'x')),
  b: R(R('bed', 't'), R('nightstand', 's'), R('drawer', 't'), R('desk', 's'), R('lamp', 'x'), R('rug', 'c'), R('bookshelf', 't'), R('plant', 'x'), R('armchair', 'x'), R('locker', 't')),
  t: R(R('bathtub', 's'), R('toilet', 's'), R('basin', 't'), R('plant', 'x'), R('drawer', 't')),
  o: R(R('desk', 's'), R('chair', 'n'), R('bookshelf', 't'), R('desk', 's'), R('drawer', 't'), R('plant', 'x'), R('lounge', 's'), R('cabinet', 't'), R('coffee', 'c'), R('lamp', 'x')),
  s: R(R('shelf', 'c'), R('counterlong', 's'), R('vending', 't'), R('shelf', 's'), R('boxes', 'x'), R('fridge', 't'), R('shelf', 's'), R('crate', 'x')),
  g: R(R('workbench', 't'), R('toolchest', 's'), R('shelf', 's'), R('tires', 'x'), R('boxes', 'x'), R('barrel', 'x'), R('generator', 's'), R('barrel', 'x')),
  w: R(R('crate', 'x'), R('pallet', 'c'), R('barrel', 'x'), R('shelf', 't'), R('boxes', 'x'), R('crate', 'o'), R('crate', 'o'), R('workbench', 't'), R('shelf', 't'), R('toolchest', 's')),
  h: R(R('plant', 'x'), R('cabinet', 't'), R('rug', 'c'), R('bookshelf', 't'), R('bench', 's'), R('clock', 't'), R('lamp', 'x'), R('drawer', 't')),
  r: R(R('table', 'c'), R('chair', 'n'), R('chair', 'n'), R('chair', 'n'), R('counterlong', 's'), R('vending', 't'), R('plant', 'x')),
  c: R(R('bunk', 't'), R('bunk', 't'), R('locker', 't'), R('crate', 'x'), R('lamp', 'x'), R('daybed', 's'), R('rug', 'c')),
  a: R(R('arcade', 's'), R('arcade', 's'), R('arcade', 's'), R('arcade', 's'), R('vending', 't'), R('arcade', 's'), R('arcade', 's')),
  y: R(R('haybale', 'x'), R('haysquare', 's'), R('haysquare', 'o'), R('trough', 's'), R('barrel', 'x'), R('crate', 'x'), R('crate', 'x'), R('barrel', 'x')),
  e: R(R('barrel', 'x'), R('crate', 'x'), R('boxes', 'x'), R('trashbag', 'x')),
};
