/* ERG exercise figures: a stick figure that moves between the start and end position of each exercise.
 * Pure SVG with built-in animation, no images and no libraries. Exposed as globalThis.FIG.
 *
 * A pose is a set of joints on a 200 x 200 canvas, floor at y = 176, figure facing right:
 *   H head, N neck/shoulder, P hip, E elbow, W wrist, K knee, A ankle, T toe   (near side, drawn bright)
 *   e, w, k, a, t                                                             (far side, drawn dim)
 * Joints that are left out fall back to standing; far-side joints fall back to the near side.
 */
(function (root) {
  'use strict';
  const STAND = { H: [100, 28], N: [100, 44], P: [100, 96], E: [101, 70], W: [102, 94], K: [100, 136], A: [100, 176] };
  function pose(o) {
    const p = Object.assign({}, STAND, o);
    for (const pr of [['e', 'E'], ['w', 'W'], ['k', 'K'], ['a', 'A']]) if (!p[pr[0]]) p[pr[0]] = [p[pr[1]][0] + 5, p[pr[1]][1]];
    if (!p.T) p.T = [p.A[0] + 13, p.A[1]];
    if (!p.t) p.t = [p.a[0] + 13, p.a[1]];
    return p;
  }
  const up = (o, dy, keep) => { const r = {}; for (const k of Object.keys(o)) r[k] = keep && keep.includes(k) ? o[k] : [o[k][0], o[k][1] - dy]; return r; };
  const LYING = { H: [36, 166], N: [52, 168], P: [102, 170], K: [132, 140], A: [142, 174], E: [78, 174], W: [100, 174] };
  const FRONT = { H: [100, 28], N: [100, 46], P: [100, 98], K: [92, 138], A: [90, 176], k: [108, 138], a: [110, 176] };
  const SQ_A = { E: [106, 68], W: [114, 54] };
  const SQ_B = { H: [104, 66], N: [100, 82], P: [80, 130], K: [116, 134], A: [104, 176], E: [108, 104], W: [116, 90] };
  const HINGE_B = { H: [143, 74], N: [128, 82], P: [84, 100], K: [94, 138], A: [100, 176], E: [128, 106], W: [128, 130] };
  const CALF_A = pose({});
  const SOL_A = pose({ H: [98, 36], N: [98, 52], P: [94, 104], K: [112, 138], A: [100, 176], E: [99, 78], W: [100, 102] });
  const SLC_A = pose({ k: [106, 134], a: [90, 158], t: [84, 170] });
  const BR_A = Object.assign({}, LYING);
  const BR_B = Object.assign({}, LYING, { P: [104, 142], K: [134, 134] });

  // db: which wrists carry a dumbbell. band: the two joints a band runs between. nofoot: do not draw feet.
  const FIGS = {
    goblet: { p: [SQ_A, SQ_B], db: 'W' },
    squat: { p: [{ E: [112, 60], W: [136, 58] }, Object.assign({}, SQ_B, { E: [124, 96], W: [148, 92] })] },
    rdl: { p: [{ W: [104, 96] }, HINGE_B], db: 'Ww' },
    hinge: { p: [{ E: [88, 76], W: [98, 96] }, Object.assign({}, HINGE_B, { E: [104, 100], W: [88, 102] })] },
    row: { chair: 1, db: 'W', p: [
      { H: [136, 84], N: [122, 90], P: [72, 98], K: [78, 138], A: [74, 176], k: [70, 138], a: [66, 176], e: [124, 110], w: [126, 128], E: [122, 114], W: [122, 138] },
      { H: [136, 84], N: [122, 90], P: [72, 98], K: [78, 138], A: [74, 176], k: [70, 138], a: [66, 176], e: [124, 110], w: [126, 128], E: [104, 82], W: [116, 104] }] },
    press: { nofoot: 1, db: 'Ww', p: [Object.assign({}, LYING, { E: [60, 174], W: [60, 150] }), Object.assign({}, LYING, { E: [58, 146], W: [58, 122] })] },
    bridge: { nofoot: 1, p: [BR_A, BR_B] },
    slbridge: { nofoot: 1, p: [Object.assign({}, BR_A, { k: [112, 122], a: [138, 114] }), Object.assign({}, BR_B, { k: [114, 100], a: [140, 92] })] },
    deadbug: { nofoot: 1, p: [
      Object.assign({}, LYING, { E: [54, 144], W: [56, 120], K: [104, 130], A: [136, 130] }),
      Object.assign({}, LYING, { E: [34, 160], W: [12, 164], e: [59, 144], w: [61, 120], K: [104, 130], A: [136, 130], k: [136, 160], a: [168, 164] })] },
    calf: { p: [CALF_A, up(CALF_A, 9, ['T', 't'])] },
    slcalf: { p: [SLC_A, up(SLC_A, 9, ['T'])] },
    soleus: { p: [SOL_A, up(SOL_A, 9, ['T', 't'])] },
    pogo: { p: [CALF_A, up(CALF_A, 16)] },
    lunge: { db: 'Ww', p: [{}, { H: [100, 56], N: [100, 72], P: [100, 124], E: [101, 98], W: [102, 122], K: [132, 136], A: [130, 176], k: [92, 162], a: [62, 164], t: [58, 176] }] },
    slrdl: { db: 'W', p: [{}, { H: [146, 82], N: [132, 88], P: [90, 98], K: [96, 138], A: [100, 176], k: [52, 92], a: [14, 88], t: [6, 96], E: [132, 112], W: [132, 136], e: [140, 106], w: [152, 118] }] },
    ohp: { db: 'Ww', p: [{ E: [110, 68], W: [112, 46] }, { E: [106, 20], W: [106, -4] }] },
    pullapart: { nofoot: 1, front: 1, band: ['W', 'w'], p: [
      Object.assign({}, FRONT, { E: [84, 58], W: [94, 62], e: [116, 58], w: [106, 62] }),
      Object.assign({}, FRONT, { E: [70, 54], W: [42, 54], e: [130, 54], w: [158, 54] })] },
    armcircles: { nofoot: 1, front: 1, p: [
      Object.assign({}, FRONT, { E: [84, 72], W: [78, 96], e: [116, 72], w: [122, 96] }),
      Object.assign({}, FRONT, { E: [74, 48], W: [48, 46], e: [126, 48], w: [152, 46] }),
      Object.assign({}, FRONT, { E: [90, 22], W: [84, -2], e: [110, 22], w: [116, -2] }),
      Object.assign({}, FRONT, { E: [74, 48], W: [48, 46], e: [126, 48], w: [152, 46] })] },
    march: { band: ['A', 'a'], p: [{}, { K: [128, 100], A: [128, 138], T: [141, 141], k: [105, 136], a: [105, 176], t: [118, 176] }] },
    marchnb: { p: [{ E: [96, 70], W: [104, 90], e: [106, 70], w: [112, 90] }, { K: [128, 100], A: [128, 138], T: [141, 141], k: [105, 136], a: [105, 176], t: [118, 176], E: [110, 68], W: [124, 56], e: [94, 70], w: [86, 92] }] },
    sidesteps: { nofoot: 1, front: 1, band: ['A', 'a'], p: [
      { H: [100, 38], N: [100, 54], P: [100, 104], K: [90, 140], A: [88, 176], k: [110, 140], a: [112, 176], E: [84, 80], W: [94, 100], e: [116, 80], w: [106, 100] },
      { H: [92, 38], N: [92, 54], P: [92, 104], K: [72, 140], A: [62, 176], k: [108, 140], a: [112, 176], E: [76, 80], W: [86, 100], e: [108, 80], w: [98, 100] }] },
    plank: { nofoot: 1, p: [{ H: [40, 126], N: [54, 134], P: [104, 150], K: [132, 160], A: [162, 170], E: [54, 172], W: [78, 172] }, { H: [40, 125], N: [54, 133], P: [104, 148], K: [132, 159], A: [162, 170], E: [54, 172], W: [78, 172] }] },
    sideplank: { nofoot: 1, p: [
      { H: [44, 112], N: [58, 124], P: [104, 166], K: [132, 168], A: [162, 172], E: [58, 172], W: [82, 172], e: [78, 128], w: [100, 142] },
      { H: [44, 108], N: [58, 122], P: [104, 146], K: [134, 158], A: [162, 172], E: [58, 172], W: [82, 172], e: [78, 122], w: [100, 128] }] },
    hipflexor: { p: [
      { H: [90, 58], N: [90, 74], P: [88, 126], K: [84, 172], A: [46, 172], T: [38, 176], k: [128, 132], a: [130, 176], E: [98, 98], W: [92, 118] },
      { H: [102, 60], N: [102, 76], P: [100, 128], K: [84, 172], A: [46, 172], T: [38, 176], k: [136, 134], a: [130, 176], E: [110, 100], W: [104, 120] }] },
    figure4: { nofoot: 1, p: [
      { H: [36, 166], N: [52, 168], P: [102, 170], k: [126, 128], a: [152, 122], K: [132, 148], A: [114, 124], E: [80, 150], W: [112, 136] },
      { H: [36, 166], N: [52, 168], P: [102, 170], k: [118, 122], a: [144, 114], K: [126, 142], A: [106, 116], E: [78, 148], W: [106, 130] }] }
  };

  const f1 = v => (Math.round(v * 10) / 10).toString();
  function svg(key) {
    const F = FIGS[key];
    if (!F) return '';
    const P = F.p.map(pose), n = P.length;
    const dur = (n * 1.6).toFixed(1) + 's';
    // values: each pose is held for a moment, then the figure moves to the next, and back to the first
    const times = [], order = [];
    for (let i = 0; i <= n; i++) { order.push(i % n, i % n); times.push(i / n, Math.min(1, i / n + 0.25 / n)); }
    order.pop(); times.pop();
    const kt = times.map(t => t.toFixed(3)).join(';');
    const attr = (name, get) => {
      const vals = order.map(i => f1(get(P[i])));
      if (vals.every(v => v === vals[0])) return ' ' + name + '="' + vals[0] + '"';
      return ' ' + name + '="' + vals[0] + '">' + '<animate attributeName="' + name + '" values="' + vals.join(';') + '" keyTimes="' + kt + '" dur="' + dur + '" repeatCount="indefinite"/';
    };
    // an element with animated attributes: static ones go in the tag, animated ones become <animate> children
    const el = (tag, style, attrs) => {
      let stat = '', kids = '';
      for (const a of attrs) {
        const s = attr(a[0], a[1]);
        const cut = s.indexOf('>');
        if (cut < 0) stat += s; else { stat += s.slice(0, cut); kids += s.slice(cut + 1) + '>'; }
      }
      return '<' + tag + ' ' + style + stat + (kids ? '>' + kids + '</' + tag + '>' : '/>');
    };
    const line = (a, b, cls) => el('line', 'class="' + cls + '"', [['x1', p => p[a][0]], ['y1', p => p[a][1]], ['x2', p => p[b][0]], ['y2', p => p[b][1]]]);
    const far = F.front ? 'nr' : 'fr';
    let h = '<line class="fl" x1="4" y1="182" x2="196" y2="182"/>';
    if (F.chair) h += '<path class="pp" d="M114 176V130h40v46M114 130h40"/>';
    h += line('N', 'e', far) + line('e', 'w', far) + line('P', 'k', far) + line('k', 'a', far) + (F.nofoot ? '' : line('a', 't', far));
    if (F.band) h += line(F.band[0], F.band[1], 'bd');
    h += line('N', 'P', 'nr') + line('P', 'K', 'nr') + line('K', 'A', 'nr') + (F.nofoot ? '' : line('A', 'T', 'nr'));
    h += el('circle', 'class="hd" r="11"', [['cx', p => p.H[0]], ['cy', p => p.H[1]]]);
    h += line('N', 'E', 'nr') + line('E', 'W', 'nr');
    for (const j of (F.db || '')) h += el('rect', 'class="db" width="18" height="9" rx="3"', [['x', p => p[j][0] - 9], ['y', p => p[j][1] - 4.5]]);
    return '<svg class="fig" viewBox="0 -18 200 204" role="img" aria-label="How the movement looks">' + h + '</svg>';
  }

  const FIG = { FIGS, svg, has: k => !!FIGS[k] };
  root.FIG = FIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = FIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
