/* ERG exercise figures: a jointed body that moves between the start and end position of each exercise.
 * Pure SVG with built-in animation, no images and no libraries. Exposed as globalThis.FIG.
 *
 * Canvas is 200 x 200, the floor is at y = 184. A pose is a set of joints:
 *   H head, N shoulder, P hip, E elbow, W wrist, K knee, A ankle, T toe   (near side, drawn solid)
 *   e, w, k, a, t                                                          (far side, drawn lighter)
 *   n, p                              far shoulder and hip, only in front views (there N/P is one side)
 * Knees and elbows are worked out from where the feet and hands are, so limb lengths stay the same.
 */
(function (root) {
  'use strict';
  const FLOOR = 184;
  const THIGH = 40, SHIN = 40, UPPER = 27, FORE = 25, TORSO = 46, NECK = 20;
  const GROUND = 178;                                   // ankle height of a standing foot

  const r1 = v => Math.round(v * 10) / 10;
  const add = (p, len, deg) => [r1(p[0] + len * Math.cos(deg * Math.PI / 180)), r1(p[1] - len * Math.sin(deg * Math.PI / 180))];   // 0 = right, 90 = up
  // The middle joint of a two-bone limb from a to b. side: +1 bends one way, -1 the other.
  function mid(a, b, l1, l2, side) {
    let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.001;
    const m = Math.min(d, l1 + l2 - 0.01), x = (l1 * l1 - l2 * l2 + m * m) / (2 * m), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    dx /= d; dy /= d;
    return [r1(a[0] + dx * x - dy * h * side), r1(a[1] + dy * x + dx * h * side)];
  }
  /* Build a pose. Give P and either N or lean (torso angle). For each leg give A (ankle) and it finds the knee,
   * or give K and A yourself. The same for arms with W (wrist). kb / eb choose which way the joint bends. */
  function body(o) {
    const q = {};
    q.P = o.P; q.N = o.N || add(o.P, o.torso || TORSO, o.lean === undefined ? 90 : o.lean);
    const c = o.n ? [(q.N[0] + o.n[0]) / 2, q.N[1]] : q.N;
    q.H = o.H || add(c, NECK, o.head === undefined ? (o.lean === undefined ? 90 : o.lean) : o.head);
    if (o.n) q.n = o.n;
    if (o.p) q.p = o.p;
    const leg = (K, A, T, kk, aa, tt, hip, kb, toe) => {
      q[aa] = o[A] || [q.P[0], GROUND];
      q[kk] = o[K] || mid(hip, q[aa], o.thigh || THIGH, o.shin || SHIN, kb);
      q[tt] = o[T] || add(q[aa], 14, toe);
    };
    const arm = (E, W, ee, ww, sh, eb) => {
      q[ww] = o[W] || [sh[0] + 3, sh[1] + UPPER + FORE - 1];
      q[ee] = o[E] || mid(sh, q[ww], o.upper || UPPER, o.fore || FORE, eb);
    };
    leg('K', 'A', 'T', 'K', 'A', 'T', q.P, o.kb === undefined ? -1 : o.kb, o.toe === undefined ? 0 : o.toe);
    arm('E', 'W', 'E', 'W', q.N, o.eb === undefined ? 1 : o.eb);
    if (!o.a) o.a = [q.A[0] + 6, q.A[1]];
    leg('k', 'a', 't', 'k', 'a', 't', q.p || q.P, o.kb2 === undefined ? (o.kb === undefined ? -1 : o.kb) : o.kb2, o.toe2 === undefined ? (o.toe === undefined ? 0 : o.toe) : o.toe2);
    if (!o.w) o.w = [q.W[0] + 6, q.W[1]];
    arm('e', 'w', 'e', 'w', q.n || q.N, o.eb2 === undefined ? (o.eb === undefined ? 1 : o.eb) : o.eb2);
    return q;
  }
  const pair = (base, b) => [body(Object.assign({}, base)), body(Object.assign({}, base, b))];

  // A point part of the way along a limb, e.g. just above the knee is ['P', 'K', 0.78].
  const along = (q, s) => (typeof s === 'string' ? q[s] : [q[s[0]][0] + (q[s[1]][0] - q[s[0]][0]) * s[2], q[s[0]][1] + (q[s[1]][1] - q[s[0]][1]) * s[2]]);

  // ---------------- poses ----------------
  // front view: N / P are the middle of the shoulders and hips; limbs start from the two sides
  const FRONT = { N: [100, 60], P: [100, 104], H: [100, 36], toe: 180, toe2: 0, kb: 1, kb2: -1 };

  const standing = { P: [96, 99], A: [96, GROUND], a: [102, GROUND] };
  const squatTop = Object.assign({}, standing, { W: [112, 70], w: [114, 70], eb: 1 });
  const squatLow = { P: [74, 137], lean: 70, A: [102, GROUND], a: [108, GROUND], W: [114, 108], w: [116, 108], eb: 1 };
  const hinge = { P: [76, 108], lean: 12, head: 22, A: [96, GROUND], a: [102, GROUND] };
  const lying = { P: [104, 171], N: [58, 173], H: [37, 172], A: [146, 176], a: [150, 176], kb: -1, E: [84, 179], W: [109, 179], e: [88, 179], w: [113, 179], toe: 0 };

  const FIGS = {
    bridge: { band: [['P', 'K', 0.8], ['P', 'k', 0.8]], ring: 1, arrow: [[103, 150], [103, 122]], p: pair(lying, { P: [101, 142] }) },
    slbridge: { arrow: [[100, 150], [100, 120]], p: pair(Object.assign({}, lying, { A: [142, 176], k: [134, 140], a: [170, 118], toe2: 45 }), { P: [100, 142], k: [139, 124], a: [176, 110] }) },
    clamshell: { front: 1, band: [['P', 'K', 0.72], ['p', 'k', 0.72]], arrow: [[150, 132], [142, 104]], p: (() => {
      // Lying on the side, seen from the front: shoulders (N over n) and hips (P over p) are stacked.
      const o = { N: [56, 138], n: [54, 174], P: [102, 146], p: [100, 176], H: [26, 158],
        e: [34, 180], w: [8, 178], E: [72, 158], W: [66, 179],
        k: [138, 179], a: [170, 178], t: [178, 170], K: [138, 158], A: [170, 168], T: [178, 160] };
      return [body(Object.assign({}, o)), body(Object.assign({}, o, { K: [130, 120] }))];
    })() },
    bandwalk: { front: 1, band: [['p', 'K', 0.76], ['P', 'k', 0.76]], arrow: [[150, 168], [182, 168]], p: (() => {
      const o = { N: [92, 66], H: [92, 43], P: [81, 112], p: [103, 112], n: [110, 66], A: [76, GROUND], a: [108, GROUND], K: [69, 145], k: [115, 145],
        toe: 180, toe2: 0, E: [66, 90], W: [84, 100], e: [136, 90], w: [118, 100] };
      o.N = [74, 66];
      const a = body(o), b = body(Object.assign({}, o, { N: [88, 66], n: [124, 66], H: [106, 43], P: [95, 112], p: [117, 112], a: [146, GROUND], K: [76, 145], k: [139, 145],
        E: [80, 90], W: [98, 100], e: [150, 90], w: [132, 100] }));
      a.H = [92, 43];
      return [a, b];
    })(), torso: [['N', 'n', 'p', 'P']] },
    goblet: { db: [{ at: 'W', dy: -7, v: 1, big: 1 }], arrow: [[46, 100], [46, 138]], p: [body(squatTop), body(squatLow)] },
    rdl: { db: [{ at: 'w', far: 1 }, { at: 'W' }], arrow: [[62, 88], [40, 96]], p: [
      body(Object.assign({}, standing, { W: [104, 104], w: [108, 104] })),
      body(Object.assign({}, hinge, { W: [118, 144], w: [123, 144] }))] },
    slrdl: { db: [{ at: 'W' }], arrow: [[44, 104], [24, 92]], p: [
      body(Object.assign({}, standing, { a: [84, 176], W: [104, 104] })),
      body({ P: [84, 104], lean: 6, head: 16, A: [98, GROUND], k: [46, 106], a: [8, 112], t: [2, 124], W: [128, 144], w: [140, 130], kb2: -1 })] },
    lunge: { db: [{ at: 'w', far: 1 }, { at: 'W' }], arrow: [[152, 104], [152, 140]], p: [
      body(Object.assign({}, standing, { W: [100, 104], w: [108, 104] })),
      body({ P: [96, 136], lean: 88, A: [132, GROUND], K: [133, 138], k: [82, 172], a: [46, 170], t: [40, 182], W: [98, 142], w: [108, 142] })] },
    legraise: { front: 1, band: [['K', 'A', 0.85], ['k', 'a', 0.85]], arrow: [[152, 116], [146, 90]], p: (() => {
      // Lying on the side, seen from the front: head on the lower arm, top hand on the floor in front of the chest.
      const o = { N: [56, 138], n: [54, 174], P: [102, 146], p: [100, 176], H: [26, 158],
        e: [34, 180], w: [8, 178], E: [72, 158], W: [66, 179],
        k: [138, 178], a: [176, 178], t: [184, 170], K: [138, 154], A: [176, 160], T: [184, 152] };
      return [body(Object.assign({}, o)), body(Object.assign({}, o, { K: [136, 136], A: [170, 120], T: [178, 112] }))];
    })() },
    calf: { db: [{ at: 'w', far: 1 }, { at: 'W' }], arrow: [[70, 178], [70, 148]], p: [
      body({ P: [96, 99], A: [96, GROUND], a: [102, GROUND], T: [112, 181], t: [118, 181], W: [101, 104], w: [108, 104] }),
      body({ P: [103, 82], A: [103, 161], a: [109, 161], T: [112, 181], t: [118, 181], W: [108, 87], w: [115, 87] })] },
    slcalf: { db: [{ at: 'W' }], wall: 150, arrow: [[66, 178], [66, 148]], p: [
      body({ P: [96, 99], A: [96, GROUND], T: [112, 181], k: [94, 138], a: [60, 146], t: [52, 156], W: [101, 104], w: [146, 70], eb2: 1 }),
      body({ P: [102, 85], A: [102, 164], T: [112, 181], k: [100, 124], a: [66, 132], t: [58, 142], W: [107, 90], w: [146, 70], eb2: 1 })] },
    deadbug: { arrow: [[168, 148], [180, 166]], p: (() => {
      const o = { P: [108, 171], N: [62, 173], H: [41, 171], W: [60, 122], w: [70, 123], K: [108, 131], A: [148, 131], T: [152, 118], k: [118, 131], a: [158, 131], t: [162, 118] };
      return pair(o, { W: [13, 162], E: [36, 165], H: [42, 172], k: [146, 156], a: [184, 166], t: [190, 154] });
    })() },
    birddog: { arrow: [[36, 112], [14, 112]], p: (() => {
      const o = { P: [74, 134], N: [120, 128], H: [141, 121], K: [74, 174], A: [36, 176], T: [24, 180], k: [82, 174], a: [44, 176], t: [32, 180], W: [120, 180], w: [130, 180], eb: -1 };
      return pair(o, { K: [35, 129], A: [6, 124], T: [0, 133], e: [150, 123], w: [180, 118] });
    })() },
    plank: { p: (() => {
      const o = { P: [94, 159], N: [138, 148], H: [159, 144], A: [22, 170], a: [27, 170], K: [58, 165], k: [62, 165], T: [22, 183], t: [29, 183], E: [140, 178], W: [165, 178], e: [146, 178], w: [171, 178] };
      return pair(o, { P: [94, 156], K: [58, 163], k: [62, 163] });
    })() },
    sideplank: { arrow: [[108, 142], [108, 118]], p: (() => {
      const o = { N: [56, 150], H: [36, 141], E: [56, 178], W: [80, 180], A: [172, 176], a: [174, 179], T: [178, 164], t: [180, 170], n: [58, 146] };
      return [body(Object.assign({}, o, { P: [102, 174], N: [58, 152], K: [138, 175], k: [139, 178], e: [58, 120], w: [58, 96] })),
        body(Object.assign({}, o, { P: [102, 158], N: [58, 142], H: [37, 134], E: [58, 176], W: [82, 179], K: [138, 167], k: [139, 170], e: [58, 116], w: [58, 92] }))];
    })() },
    pallof: { anchor: 66, band: [[66, 72], 'W'], arrow: [[128, 52], [166, 52]], note: 'anchor beside you, chest high', p: [
      body({ P: [96, 99], lean: 90, A: [102, GROUND], a: [90, GROUND], E: [90, 83], W: [110, 74], e: [94, 82], w: [113, 73] }),
      body({ P: [96, 99], lean: 90, A: [102, GROUND], a: [90, GROUND], E: [120, 66], W: [145, 70], e: [124, 66], w: [149, 69] })] },
    carry: { db: [{ at: 'W', big: 1 }], arrow: [[138, 56], [170, 56]], p: [
      body({ P: [96, 103], A: [124, GROUND], a: [70, 175], t: [80, 183], W: [100, 108], w: [122, 96], eb2: 1 }),
      body({ P: [96, 101], A: [90, GROUND], a: [112, 162], t: [123, 170], W: [100, 106], w: [88, 104] })] },
    march: { band: [['A', 'T', 0.5], ['a', 't', 0.5]], wall: 156, arrow: [[152, 140], [152, 108]], p: [
      body({ P: [96, 99], A: [102, GROUND], a: [94, GROUND], W: [96, 104], w: [150, 80], eb2: 1 }),
      body({ P: [96, 99], K: [136, 101], A: [132, 141], T: [146, 143], a: [94, GROUND], W: [94, 103], w: [150, 80], eb2: 1 })] },

    // ---- warm-up moves and hip stretches ----
    marchnb: { p: [
      body({ P: [96, 99], A: [102, GROUND], a: [94, GROUND], W: [84, 96], w: [118, 90] }),
      body({ P: [96, 99], K: [136, 101], A: [132, 141], T: [146, 143], a: [94, GROUND], W: [80, 90], w: [128, 66] })] },
    squat: { p: [
      body(Object.assign({}, standing, { W: [144, 60], w: [146, 60] })),
      body(Object.assign({}, squatLow, { W: [148, 100], w: [150, 100] }))] },
    hinge: { p: [
      body(Object.assign({}, standing, { E: [78, 78], W: [96, 96], e: [82, 78], w: [100, 96] })),
      body(Object.assign({}, hinge, { E: [90, 86], W: [80, 104], e: [96, 86], w: [86, 104] }))] },
    armcircles: { front: 1, torso: [['N', 'n', 'p', 'P']], p: [[[62, 110], [138, 110]], [[34, 66], [166, 66]], [[66, 14], [134, 14]], [[34, 66], [166, 66]]].map(h =>
      body({ N: [86, 55], n: [114, 55], P: [90, 99], p: [110, 99], A: [86, GROUND], a: [114, GROUND], toe: 180, toe2: 0, kb: 1, kb2: -1, W: h[0], w: h[1], eb: 1, eb2: -1 })) },
    hipflexor: { arrow: [[34, 130], [64, 130]], p: [
      body({ P: [84, 138], lean: 91, K: [84, 178], A: [46, 178], T: [34, 182], a: [130, GROUND], k: [124, 140], W: [110, 134], w: [114, 134] }),
      body({ P: [96, 140], lean: 93, K: [84, 178], A: [46, 178], T: [34, 182], a: [136, GROUND], k: [135, 142], W: [122, 136], w: [126, 136] })] },
    figure4: { arrow: [[166, 112], [142, 122]], p: (() => {
      const o = { P: [100, 172], N: [54, 174], H: [33, 172], eb: -1 };
      return [body(Object.assign({}, o, { k: [112, 134], a: [152, 136], t: [158, 124], K: [140, 146], A: [112, 127], T: [104, 118], E: [80, 156], W: [106, 150], e: [84, 154], w: [110, 146] })),
        body(Object.assign({}, o, { k: [92, 132], a: [132, 122], t: [135, 109], K: [124, 142], A: [92, 125], T: [82, 118], E: [68, 150], W: [90, 146], e: [74, 148], w: [94, 142] }))];
    })() }
  };

  // ---------------- drawing ----------------
  const reduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };

  /* svg(key)                 animated, or the working position if the device asks for less motion
   * svg(key, {pose: i})      one still position (used for review sheets) */
  function svg(key, opts) {
    const F = FIGS[key];
    if (!F) return '';
    let P = F.p;
    if (opts && opts.pose !== undefined) P = [P[opts.pose]];
    else if (reduced()) P = [P[1]];
    const n = P.length;
    const times = [], order = [];
    for (let i = 0; i <= n; i++) { order.push(i % n, i % n); times.push(i / n, Math.min(1, i / n + 0.3 / n)); }
    order.pop(); times.pop();
    const timing = ' keyTimes="' + times.map(t => t.toFixed(3)).join(';') + '" dur="' + (n * 1.6).toFixed(1) + 's" repeatCount="indefinite"';

    // an element whose attributes may change from pose to pose
    const el = (tag, fixed, attrs) => {
      let stat = '', kids = '';
      for (const name of Object.keys(attrs)) {
        const vals = order.map(i => attrs[name](P[i]));
        stat += ' ' + name + '="' + vals[0] + '"';
        if (vals.some(v => v !== vals[0])) kids += '<animate attributeName="' + name + '" values="' + vals.join(';') + '"' + timing + '/>';
      }
      return '<' + tag + ' ' + fixed + stat + (kids ? '>' + kids + '</' + tag + '>' : '/>');
    };
    const line = (a, b, cls, w) => el('line', 'class="' + cls + '" stroke-width="' + w + '"', {
      x1: q => r1(along(q, a)[0]), y1: q => r1(along(q, a)[1]), x2: q => r1(along(q, b)[0]), y2: q => r1(along(q, b)[1]) });
    const dot = (j, cls, r) => el('circle', 'class="' + cls + '" r="' + r + '"', { cx: q => q[j][0], cy: q => q[j][1] });
    // a group that moves with a joint (dumbbells)
    const carried = (joint, dy, inner, cls) => {
      const vals = order.map(i => r1(P[i][joint][0]) + ' ' + r1(P[i][joint][1] + dy));
      const moves = vals.some(v => v !== vals[0]);
      return '<g class="' + cls + '" transform="translate(' + vals[0] + ')">' +
        (moves ? '<animateTransform attributeName="transform" type="translate" values="' + vals.join(';') + '"' + timing + '/>' : '') + inner + '</g>';
    };
    const rect = (x, y, w, h) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="2"/>';
    const dumbbell = d => {
      const s = d.big ? 1.3 : 1;
      const inner = d.v ? rect(-3 * s, -9 * s, 6 * s, 18 * s) + rect(-9 * s, -14 * s, 18 * s, 8 * s) + rect(-9 * s, 6 * s, 18 * s, 8 * s)
        : rect(-9 * s, -2.5 * s, 18 * s, 5 * s) + rect(-13 * s, -8 * s, 7 * s, 16 * s) + rect(6 * s, -8 * s, 7 * s, 16 * s);
      return carried(d.at, d.dy || 0, inner, d.far ? 'db dbf' : 'db');
    };

    const leg = (hip, K, A, T, side) => line(hip, K, side + ' ol', 17) + line(K, A, side + ' ol', 14) + line(hip, K, side, 13) + line(K, A, side, 10) + line(A, T, side, 8) + dot(K, 'jt', 2.6);
    const arm = (sh, E, W, side) => line(sh, E, side + ' ol', 13) + line(E, W, side + ' ol', 12) + line(sh, E, side, 9) + line(E, W, side, 7.5) + dot(E, 'jt', 2) + dot(W, side === 'nr' ? 'hnd' : 'hndf', 4.6);
    const far = F.front ? 'nr' : 'fr';
    const has = k => P[0][k] !== undefined;
    const farHip = has('p') ? 'p' : 'P', farSh = has('n') ? 'n' : 'N';

    let h = '<line class="fl" x1="0" y1="' + (FLOOR + 1.5) + '" x2="200" y2="' + (FLOOR + 1.5) + '"/>';
    if (F.wall) h += '<line class="pp" x1="' + (F.wall + 6) + '" y1="20" x2="' + (F.wall + 6) + '" y2="' + FLOOR + '"/>';
    if (F.anchor) h += '<line class="pp" x1="' + F.anchor + '" y1="72" x2="' + F.anchor + '" y2="' + FLOOR + '"/><circle class="bdk" cx="' + F.anchor + '" cy="72" r="6"/>';
    for (const d of F.db || []) if (d.far) h += dumbbell(d);
    h += arm(farSh, 'e', 'w', far) + leg(farHip, 'k', 'a', 't', far);
    if (F.front) {                                               // front view: a chest, not a side-on trunk
      const pts = q => ['N', 'n', 'p', 'P'].map(j => q[j][0] + ',' + q[j][1]).join(' ');
      h += el('polygon', 'class="chest"', { points: pts }) + leg('P', 'K', 'A', 'T', 'nr') + el('polygon', 'class="chest"', { points: pts });
    } else h += line('N', 'P', 'nr ol', 25) + line('N', 'P', 'nr', 21);
    h += line(F.front ? ['N', 'n', 0.5] : 'N', 'H', 'nr', 9) + dot('H', 'hd', 13);
    if (!F.front) h += leg('P', 'K', 'A', 'T', 'nr');
    // bands: a strap between two places; on a side view of both legs together it wraps them as a loop
    if (F.band) {
      const pt = (s, i) => (Array.isArray(s) && s.length === 2 ? () => s[i] : q => r1(along(q, s)[i]));
      const a = F.band[0], b = F.band[1];
      if (F.ring) {                                              // a loop seen side-on: a short strap across the thighs
        const across = (q, sign, i) => {
          const c = along(q, a), d = q[a[1]], o = q[a[0]], len = Math.hypot(d[0] - o[0], d[1] - o[1]) || 1;
          const nx = -(d[1] - o[1]) / len, ny = (d[0] - o[0]) / len;
          return r1((i ? c[1] + ny * 11 * sign : c[0] + nx * 11 * sign));
        };
        h += el('line', 'class="bd" stroke-width="7"', { x1: q => across(q, 1, 0), y1: q => across(q, 1, 1), x2: q => across(q, -1, 0), y2: q => across(q, -1, 1) });
      } else {
        h += el('line', 'class="bd" stroke-width="5.5"', { x1: pt(a, 0), y1: pt(a, 1), x2: pt(b, 0), y2: pt(b, 1) });
        for (const s of [a, b]) if (Array.isArray(s) && s.length === 3) h += el('circle', 'class="bdk" r="5"', { cx: pt(s, 0), cy: pt(s, 1) });
      }
    }
    h += arm('N', 'E', 'W', 'nr');
    for (const d of F.db || []) if (!d.far) h += dumbbell(d);
    if (F.arrow) {
      const [a, b] = F.arrow, an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const tip = t => r1(b[0] - 9 * Math.cos(an + t)) + ',' + r1(b[1] - 9 * Math.sin(an + t));
      h += '<path class="ar" d="M' + a[0] + ',' + a[1] + 'L' + b[0] + ',' + b[1] + 'M' + tip(0.55) + 'L' + b[0] + ',' + b[1] + 'L' + tip(-0.55) + '"/>';
    }
    if (F.note) h += '<text class="nt" x="100" y="14">' + F.note + '</text>';
    return '<svg class="fig" viewBox="-6 0 212 196" role="img" aria-label="How the movement looks">' + h + '</svg>';
  }

  const FIG = { FIGS, svg, has: k => !!FIGS[k] };
  root.FIG = FIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = FIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
