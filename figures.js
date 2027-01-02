/* ERG exercise figures: a jointed mannequin that moves between the start and end position of each exercise.
 * Pure inline SVG with built-in (SMIL) animation, no images and no libraries. Exposed as globalThis.FIG.
 *
 * How it works: each pose is a small 3D skeleton. Limb lengths are fixed, so they can never change between poses;
 * elbows and knees are solved from where the hands and feet are. Every body part is the outline around a few balls
 * (thick at the thigh, thin at the ankle), seen by a camera that each exercise places for itself.
 *
 * World: x to the right, y up, z toward the viewer, floor at y = 0. A standing body is 150 tall (7.5 heads).
 * Angles in the x-y plane: 0 = right, 90 = up. Any direction can be an angle or a vector [x, y, z].
 *
 * A pose:  P hip centre (or S shoulder centre)   t / c / h  angle of pelvis, chest, head (c follows t, h follows c)
 *          u f uc fc uh fh                       the same as vectors, "up" and "front", for twisted or side-lying bodies
 *          R L   legs:  {g: [x, z, height], lift, turn}  foot flat on a surface, heel raised by lift degrees
 *                       {a: ankle, toe}                  ankle placed in space      {d: [thigh dir, shin dir], toe}
 *                       k = which way the knee points
 *          r l   arms:  {h: wrist}  or {hc: wrist relative to the chest: side, up, front}  or {d: [upper arm, forearm]}
 *                       k = which way the elbow points, hd = hand direction, fist
 */
(function (root) {
  'use strict';
  const THIGH = 37, SHIN = 36, UPPER = 28, FORE = 23, LOW = 14, CHEST = 29, HIPW = 8.6, SHW = 16.5, SOLE = 6.3;
  const BALL = [11, -4], RAD = Math.PI / 180;

  // ---------------- vectors ----------------
  const add = (a, b, k) => { const s = k === undefined ? 1 : k; return [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, t) => add(a, sub(b, a), t);
  const V = d => (typeof d === 'number' ? [Math.cos(d * RAD), Math.sin(d * RAD), 0] : unit(d));
  const square = (a, axis) => unit(add(a, axis, -dot(a, axis)));          // the part of a at right angles to axis
  const at = (o, B, s, u, f) => add(add(add(o, B.r, s), B.u, u), B.f, f);  // a point in a body part's own frame
  const lerp = (a, b, t) => {
    if (b === undefined) return a;
    if (a === undefined) return b;
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    if (typeof a === 'boolean' || typeof a === 'string') return t < 0.5 ? a : b;
    if (typeof a === 'number') a = V(a);
    if (typeof b === 'number') b = V(b);
    if (Array.isArray(a)) return a.map((v, i) => lerp(v, b[i], t));
    const o = {};
    for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) o[k] = lerp(a[k], b[k], t);
    return o;
  };

  // ---------------- pose -> joints ----------------
  // The middle joint of a two-bone limb. Limbs never stretch: if the target is too far, the limb points straight at it.
  function reach(a, b, l1, l2, pole) {
    const ax = unit(sub(b, a)), d = Math.min(len(sub(b, a)), l1 + l2 - 0.05);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return [add(add(a, ax, x), square(pole, ax), y), add(a, ax, d)];
  }
  const basis = (u, f) => { const uu = V(u), ff = square(V(f), uu); return { u: uu, f: ff, r: cross(ff, uu) }; };   // r = the body's own right
  function solve(p) {
    const J = {};
    const t = p.t === undefined ? 90 : p.t, c = p.c === undefined ? t : p.c, h = p.h === undefined ? c : p.h;
    const pel = basis(p.u || t, p.f || t - 90);
    const che = p.uc || p.fc ? basis(p.uc || p.u || c, p.fc || p.f || c - 90) : p.u ? pel : basis(c, c - 90);
    const hed = p.uh || p.fh ? basis(p.uh || p.uc || p.u || h, p.fh || p.fc || p.f || h - 90) : p.u ? che : basis(h, h - 90);
    J.pel = pel; J.che = che; J.hed = hed;
    J.P = p.S ? add(add(p.S, pel.u, -LOW), che.u, -CHEST) : p.P;
    J.W = add(J.P, pel.u, LOW); J.S = add(J.W, che.u, CHEST);
    J.H = add(add(J.S, che.u, 6), hed.u, 13.2);
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? 1 : -1, q = p[s] || {}, hip = at(J.P, pel, sg * HIPW, 0, 0);
      let pole = q.k !== undefined ? V(q.k) : add(pel.f, pel.u, 0.25), K, A, toe, tip;
      if (q.d) {
        const td = V(q.d[0]), sd = V(q.d[1]);
        K = add(hip, td, THIGH); A = add(K, sd, SHIN);
        pole = add(sub(td, sd), q.k !== undefined ? V(q.k) : pel.f, 0.3);
        toe = q.toe !== undefined ? V(q.toe) : square(pole, sd);
      } else {
        let a = q.a;
        if (q.g) {                                             // foot on a surface, turning about the ball of the foot as the heel lifts
          const turn = (q.turn || 0) * RAD, fw = q.fw ? V(q.fw) : square(pel.f, [0, 1, 0]);
          const dir = unit([fw[0] * Math.cos(turn) + fw[2] * Math.sin(turn), 0, fw[2] * Math.cos(turn) - fw[0] * Math.sin(turn)]);
          const l = (q.lift || 0) * RAD;
          toe = [dir[0] * Math.cos(l), -Math.sin(l), dir[2] * Math.cos(l)];
          const up = [dir[0] * Math.sin(l), Math.cos(l), dir[2] * Math.sin(l)];
          const ball = add([q.g[0], (q.g[2] || 0) + SOLE + BALL[1], q.g[1]], dir, BALL[0]);
          a = add(add(ball, toe, -BALL[0]), up, -BALL[1]);
          tip = dir;
        }
        [K, A] = reach(hip, a, THIGH, SHIN, pole);
        if (!toe) toe = V(q.toe === undefined ? pel.f : q.toe);
      }
      const thigh = unit(sub(K, hip)), shin = unit(sub(A, K));
      pole = add(sub(thigh, shin), square(pole, unit(sub(A, hip))), 0.15);          // the way the knee really points
      const dn = Math.abs(dot(shin, toe)) > 0.97 ? square(sub([0, 0, 0], pole), toe) : square(shin, toe);
      J[s] = { hip, K, A, toe, tip: tip || (q.tip !== undefined ? V(q.tip) : toe), dn, th: thigh, sh: shin,
        tf: square(pole, thigh), sf: square(pole, shin) };
      const a = s.toLowerCase(), m = p[a] || { hc: [4, -24, 2] }, pro = p.pro || 0;
      const sho = at(J.S, che, sg * (SHW - (s === 'R' ? p.tuck || 0 : 0)), -2, pro);
      const ek = m.k !== undefined ? V(m.k) : add(add(che.f, che.r, -0.45 * sg), che.u, 0.2).map(v => -v);
      let E, W;
      if (m.d) { E = add(sho, V(m.d[0]), UPPER); W = add(E, V(m.d[1]), FORE); }
      else [E, W] = reach(sho, m.hc ? at(J.S, che, sg * m.hc[0], m.hc[1], m.hc[2]) : m.h, UPPER, FORE, ek);
      const fo = unit(sub(W, E));
      J[a] = { sho, E, W, hd: m.hd !== undefined ? V(m.hd) : fo, fist: !!m.fist, up: unit(sub(E, sho)), fo };
      J[a].grip = add(W, J[a].hd, 4.4);
    }
    return J;
  }

  // ---------------- body parts: each is a list of balls [centre, radius] per outline ----------------
  const along = (a, b, t, off, k) => add(mix(a, b, t), off, k || 0);
  const MUSCLES = {       // region -> [part it lies on, balls, which way it faces]
    glutes: (J, s, g) => ['short' + s, [[at(J.P, J.pel, g * 7, -2.5, -5.6), 6.6], [at(J.P, J.pel, g * 6, 3.5, -4.8), 5.4]], add(J.pel.f, J.pel.r, -0.35 * g).map(v => -v)],
    hipabd: (J, s, g) => ['short' + s, [[at(J.P, J.pel, g * 11.6, 5, -0.5), 4.6], [at(J.P, J.pel, g * 13.4, -4.5, 0), 4.3]], add(J.pel.r.map(v => v * g), J.pel.f, 0.35)],
    hipflex: (J, s, g) => ['short' + s, [[at(J.P, J.pel, g * 6, 5, 4.6), 3.6], [along(J[s].hip, J[s].K, 0.22, J[s].tf, 4.2), 4.2]], add(J.pel.f, J[s].tf)],
    quads: (J, s) => ['short' + s, [[along(J[s].hip, J[s].K, 0.3, J[s].tf, 3.4), 5.4], [along(J[s].hip, J[s].K, 0.58, J[s].tf, 3), 5], [along(J[s].hip, J[s].K, 0.86, J[s].tf, 2), 3.6]], J[s].tf],
    hams: (J, s) => ['short' + s, [[along(J[s].hip, J[s].K, 0.3, J[s].tf, -3.4), 5.2], [along(J[s].hip, J[s].K, 0.58, J[s].tf, -2.8), 4.8], [along(J[s].hip, J[s].K, 0.88, J[s].tf, -2), 3.2]], J[s].tf.map(v => -v)],
    adductors: (J, s, g) => { const m = cross(J[s].tf, J[s].th).map(v => v * g); return ['short' + s, [[along(J[s].hip, J[s].K, 0.2, m, 3.6), 4.8], [along(J[s].hip, J[s].K, 0.7, m, 2.6), 3.4]], m]; },
    calves: (J, s) => ['leg' + s, [[along(J[s].K, J[s].A, 0.16, J[s].sf, -2.2), 3.6], [along(J[s].K, J[s].A, 0.32, J[s].sf, -2.6), 4.6], [along(J[s].K, J[s].A, 0.62, J[s].sf, -1.6), 3]], J[s].sf.map(v => -v)],
    soleus: (J, s) => ['leg' + s, [[along(J[s].K, J[s].A, 0.42, J[s].sf, -2.2), 4.3], [along(J[s].K, J[s].A, 0.82, J[s].sf, -1), 2.5]], J[s].sf.map(v => -v)],
    abs: J => ['torso', [[at(J.W, J.che, 0, 15, 5.4), 4.6], [at(J.W, J.che, 0, 2, 5), 4.6], [at(J.P, J.pel, 0, 6, 4.6), 4.2]], J.che.f],
    obliques: (J, s, g) => ['torso', [[at(J.W, J.che, g * 9.5, 12, 1.5), 4.4], [at(J.P, J.pel, g * 8.5, 10, 1.5), 4.6]], add(J.che.r.map(v => v * g), J.che.f, 0.6)],
    chest: (J, s, g) => ['torso', [[at(J.W, J.che, g * 5.5, 22, 4.4), 5], [at(J.W, J.che, g * 11, 24, 2.6), 4]], J.che.f],
    lats: (J, s, g) => ['torso', [[at(J.W, J.che, g * 11, 20, -3), 5], [at(J.W, J.che, g * 6.5, 5, -3.5), 4]], add(J.che.r.map(v => v * g), J.che.f, -1)],
    upperback: (J, s, g) => ['torso', [[at(J.W, J.che, g * 4.5, 26, -3.5), 4.6], [at(J.W, J.che, g * 8, 19, -4), 4.6]], J.che.f.map(v => -v)],
    serratus: (J, s, g) => ['torso', [[at(J.W, J.che, g * 11.5, 19, 3), 4.4], [at(J.W, J.che, g * 11, 13, 3.4), 3.4]], add(J.che.r.map(v => v * g), J.che.f, 0.6)],
    cuff: (J, s, g) => ['arm' + s, [[at(J[s.toLowerCase()].sho, J.che, g * 0.5, 0, -1.2), 4.9], [along(J[s.toLowerCase()].sho, J[s.toLowerCase()].E, 0.24, J.che.f, 0), 4.4]], add(J.che.r.map(v => v * g), J.che.f, 0)],
    delts: (J, s, g) => ['arm' + s, [[J[s.toLowerCase()].sho, 5.4], [along(J[s.toLowerCase()].sho, J[s.toLowerCase()].E, 0.36, J.che.f, 0), 4]], J.che.r.map(v => v * g)],
    triceps: (J, s) => { const a = J[s.toLowerCase()], b = square(sub(a.up, a.fo), a.up); return ['arm' + s, [[along(a.sho, a.E, 0.35, b, 1.8), 3.6], [along(a.sho, a.E, 0.8, b, 1), 2.8]], b]; }
  };
  const ONCE = { abs: 1 };

  const near = (p, v) => p[2] * v[2] + p[1] * v[1] * 0.3;        // drawing order: what is closer to the viewer goes on top
  function parts(J, F, v) {
    const out = [], put = (name, tone, outlines, z) => out.push({ name, tone, o: outlines, z });
    const mus = {};
    for (const m of F.work || []) {
      const [region, side] = m.split(':');
      for (const s of side ? [side] : ONCE[region] ? ['R'] : ['R', 'L']) {
        const [part, balls, n] = MUSCLES[region](J, s, s === 'R' ? 1 : -1);
        (mus[part] = mus[part] || []).push({ name: 'm', hip: /glutes|hipabd|hipflex/.test(region), tone: 'work', o: [balls], show: F.crossed ? 1 : dot(unit(n), v) });
      }
    }
    const depth = (...p) => p.reduce((a, q) => a + near(q, v), 0) / p.length;
    const flush = (part, z) => { for (const m of mus[part] || []) out.push(Object.assign(m, { z: (F.front || F.crossed) && m.hip ? Math.max(z, depth(J.P, J.S) + 6.4) : z })); };
    for (const s of ['L', 'R']) {
      const g = s === 'R' ? 1 : -1, q = J[s], a = J[s.toLowerCase()], far = F.far && F.far.includes(s) ? 'F' : '';
      const zl = depth(q.hip, q.K, q.A), farA = F.farArm !== undefined ? (F.farArm.includes(s) ? 'F' : '') : far;
      const limb = [
        [[q.hip, 9], [along(q.hip, q.K, 0.34, q.tf, 0.9), 8.8], [along(q.hip, q.K, 0.75, q.tf, 0.6), 7], [q.K, 6]],
        [[q.K, 5.9], [along(q.K, q.A, 0.3, q.sf, -1.7), 6], [along(q.K, q.A, 0.65, q.sf, -0.6), 4.6], [q.A, 3.7]]];
      const over = F.crossed === s;                          // a leg laid across the other one: its shin and foot are drawn on top, its thigh behind
      put('leg' + s, 'skin' + far, over ? [limb[0]] : limb, zl);
      if (over) limb[1][0] = [q.K, 7.2];                       // the knee that points at us, drawn a little larger
      if (over) put('shin' + s, 'skin' + far, [limb[1]], zl + 0.1);
      flush('leg' + s, zl + 0.1);
      const w = unit(cross(q.toe, q.dn)), ball = add(add(q.A, q.toe, BALL[0]), q.dn, 3.3), toes = add(add(ball, q.dn, 0.7), q.tip, 5.5);
      put((over ? 'shin' : 'shoe') + s, 'shoe' + far, [[[add(q.A, q.sh, -1.5), 3.9], [add(add(q.A, q.toe, -4), q.dn, 2.6), 3.7], [add(add(q.A, q.toe, 3), q.dn, 0.8), 3.9],
        [add(ball, w, 2), 3], [add(ball, w, -2), 3], [add(toes, w, 1.6), 2.3], [add(toes, w, -1.6), 2.3]]], zl + 0.2);
      put('short' + s, 'short' + far, [[[at(q.hip, J.pel, -g * 1.5, 2, -0.5), 9.3], [q.hip, 9.5], [along(q.hip, q.K, 0.42, q.tf, 0.8), 8.9]]], zl + 0.3);
      flush('short' + s, zl + 0.4);
      const za = depth(a.sho, a.E, a.W);
      put('arm' + s, 'skin' + farA, [
        [[a.sho, 6], [mix(a.sho, a.E, 0.45), 5.4], [a.E, 4.3]],
        [[a.E, 4.3], [mix(a.E, a.W, 0.3), 4.6], [a.W, 3]]], za);
      put('sleeve' + s, 'shirt' + farA, [[[a.sho, 6.5], [mix(a.sho, a.E, 0.42), 6]]], za + 0.1);
      flush('arm' + s, za + 0.2);
      const side = square(Math.abs(dot(a.hd, J.che.f)) > 0.9 ? J.che.u : J.che.f, a.hd);
      put('hand' + s, 'skin' + farA, a.fist ? [[[add(a.W, a.hd, 1.5), 3.1], [add(a.W, a.hd, 4.6), 4.1]]]
        : [[[a.W, 2.9], [add(a.W, a.hd, 5), 3.3], [add(a.W, a.hd, 10.5), 2]], [[add(a.W, a.hd, 2), 2], [add(add(a.W, a.hd, 6), side, 3.6), 1.5]]], za + 1.5);
    }
    const zt = depth(J.P, J.S);
    put('pelvis', F.front ? 'short!' : 'short', [[[at(J.P, J.pel, 7, 4, 0), 8.6], [at(J.P, J.pel, -7, 4, 0), 8.6], [at(J.P, J.pel, 6.5, -1.5, -3.6), 8.4], [at(J.P, J.pel, -6.5, -1.5, -3.6), 8.4]]], zt - 0.2 + (F.front ? 6 : 0));
    put('torso', 'shirt', [
      [[at(J.W, J.che, 12.5, 26, 0), 6.4], [at(J.W, J.che, -12.5, 26, 0), 6.4], [at(J.W, J.che, 8.5, 18, 0.6), 8.8], [at(J.W, J.che, -8.5, 18, 0.6), 8.8], [at(J.W, J.che, 6, 4, 0), 8.3], [at(J.W, J.che, -6, 4, 0), 8.3], [at(J.S, J.che, 0, 2.5, -0.5), 5.4]],
      [[at(J.W, J.che, 6, 5, 0), 8.3], [at(J.W, J.che, -6, 5, 0), 8.3], [at(J.P, J.pel, 6.5, 7.5, 0), 8.6], [at(J.P, J.pel, -6.5, 7.5, 0), 8.6]]], zt + (F.front ? 6.2 : 0));
    flush('torso', zt + (F.front ? 6.3 : 0.1));
    const zh = depth(J.H) + (F.front ? 7 : 0), C = J.H, B = J.hed;
    put('neck', 'skin', [[[at(J.S, J.che, 0, 4, -0.5), 4.5], [at(C, B, 0, -5, -1.5), 4.5]]], Math.max(zt + (F.front ? 6.25 : 0.05), zh - 2));
    const back = dot(B.f, v) < -0.3;
    const hair = () => put('hair', 'hair', [[[at(C, B, 0, 2, -1.4), 9.1], [at(C, B, 0, -2.5, -3.6), 7.2]]], zh);
    const face = () => {
      put('face', 'skin', [[[at(C, B, 0, 0.3, 2.3), 7.5], [at(C, B, 1.2, -4.6, 2.8), 5], [at(C, B, -1.2, -4.6, 2.8), 5], [at(C, B, 0, -5.8, 4.2), 3.8]], [[at(C, B, 0, -2, 8.6), 2.1], [at(C, B, 0, 1, 7.6), 1.6]]], zh + 0.1);
      for (const g of [1, -1]) out.push({ name: 'eye', tone: 'eye', o: [[[at(C, B, g * 3.3, 0.6, 8.2), 1.05], [at(C, B, g * 3.3, 1.6, 8), 1.05]]], z: zh + 0.2, show: dot(unit(add(B.f, B.r, g * 0.55)), v) - 0.1, hard: 1 });
    };
    if (back) { face(); hair(); } else { hair(); face(); }
    for (const g of [1, -1]) out.push({ name: 'ear', tone: 'skin', o: [[[at(C, B, g * 8.2, -0.8, -0.8), 1.7], [at(C, B, g * 8, -2.6, -0.4), 1.4]]], z: zh + 0.3, show: dot(unit(add(B.r.map(x => x * g), B.f, 0.1)), v) - 0.25, hard: 1 });
    return out;
  }

  // ---------------- camera and outlines ----------------
  function camera(yaw, pitch) {
    const y = yaw * RAD, p = pitch * RAD;
    const v = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], s = [Math.cos(y), 0, -Math.sin(y)];
    return { v, s, n: cross(v, s), flat: Math.sin(p) };
  }
  // The outline round a few circles, as 8 to 14 smooth curves depending on how big it is (14 for the corners of a dumbbell). Always the same number of points, so it can be animated.
  function outline(balls, cam) {
    const c = balls.map(b => [dot(b[0], cam.s), -dot(b[0], cam.n), b[1]]), e = c[c.length - 1];
    const big = Math.max(...c.map(q => q[2])), N = big < 1 ? 14 : big < 2.5 ? 8 : big < 5 ? 10 : 12, out = 2 / (1 + Math.cos(Math.PI / N)) + 0.007;
    const a0 = Math.atan2(e[1] - c[0][1], e[0] - c[0][0]), pts = [];
    for (let i = 0; i < N; i++) {
      const a = a0 + (i + 0.5) * 2 * Math.PI / N, x = Math.cos(a), y = Math.sin(a);
      let best = -1e9, p = null;
      for (const q of c) { const h = q[0] * x + q[1] * y + q[2]; if (h > best) { best = h; p = q; } }
      pts.push([p[0] + x * p[2] * out, p[1] + y * p[2] * out]);
    }
    pts.a0 = a0;
    return pts;
  }

  // ---------------- furniture: simple solid boxes ----------------
  const box = (x0, x1, y0, y1, z0, z1, k) => ({ b: [x0, x1, y0, y1, z0, z1], k: k === undefined ? -60 : k });   // k = depth nudge
  const bench = (x0, x1, h, z0, z1, k) => [box(x0 + 1, x0 + 5, 0, h - 5, z0 + 1, z0 + 5, k), box(x1 - 5, x1 - 1, 0, h - 5, z0 + 1, z0 + 5, k),
    box(x0 + 1, x0 + 5, 0, h - 5, z1 - 5, z1 - 1, k), box(x1 - 5, x1 - 1, 0, h - 5, z1 - 5, z1 - 1, k), box(x0, x1, h - 5, h, z0, z1, k)];
  const chairBack = (x, h, z0, z1, k) => [box(x - 3, x, h, h + 12, z0, z0 + 4, k), box(x - 3, x, h, h + 12, z1 - 4, z1, k), box(x - 3, x, h + 12, h + 34, z0, z1, k)];

  // ---------------- exercises ----------------
  /* Each: must   what has to be visibly true          work  muscles to tint (":R" / ":L" = one side only)
   *       cam    [turn, tilt] of the camera            far   legs and arms drawn darker, as the far side (farArm if the arms differ)
   *       front  the body faces the viewer             z     depth nudges: LR/LL legs, AR/AL arms, T trunk, H head
   *       p      [start, end]; via = a position to pass through; cycle = seconds, for walking round and round
   *       hold   seconds at the end position           mat   the ends of the floor mat                                        */
  const WHERE = /^(g|a|d|h|hc)$/;
  const pose = (a, b) => { const o = Object.assign({}, a, b); for (const k of ['R', 'L', 'r', 'l']) if (a[k] && b && b[k] && !(Object.keys(b[k]).some(w => WHERE.test(w) && !a[k][w]))) o[k] = Object.assign({}, a[k], b[k]); return o; };      // a limb placed in a new way starts afresh
  const arms = (r, l) => ({ r, l });
  const flip = a => a.map((v, i) => (i === 2 ? -v : v));
  const flipx = a => a.map((v, i) => (i === 0 ? -v : v));
  const twin = (m, f) => { const o = Object.assign({}, m); for (const k of ['h', 'hd', 'k', 'a']) if (Array.isArray(o[k])) o[k] = (f || flip)(o[k]); if (o.d) o.d = o.d.map(d => (Array.isArray(d) ? (f || flip)(d) : d)); return o; };
  const two = m => arms(m, twin(m)), twoF = m => arms(m, twin(m, flipx));          // the same with both arms, side-on / facing us
  const HANG = { hc: [19, -50, 3], fist: true };
  const STAND = { P: [0, 78.6, 0], R: { g: [0, 8.5] }, L: { g: [0, -8.5] }, r: HANG, l: HANG };
  const FRONT = { P: [0, 78.6, 0], u: [0, 1, 0], f: [0, 0, 1], R: { g: [-9.5, 0], turn: -10 }, L: { g: [9.5, 0], turn: 10 } };
  const SUPINE = { S: [-42, 12, 0], t: 180, h: 180 };
  const SIDE = { u: [-1, 0, 0], f: [0, 0, 1], tuck: 7 };        // on the right side, front of the body toward the viewer, head to the left, lower shoulder tucked in
  const UNDERHEAD = { d: [[-1, 0.02, 0.12], [-1, -0.06, 0.1]] }, PROP = { h: [-26, 4, 27], hd: [-0.8, 0, 0.6], k: [0.4, 1, 0.3] };
  const HIPS = two({ hc: [15, -37, 3], k: [-1, 0, 0.5], hd: [0.8, -0.5, -0.4] });
  const HIPSF = twoF({ hc: [15.5, -36, 3], k: [-1, 0, -0.3], hd: [0.5, -0.5, 0.6] });
  const FLATARMS = two({ h: [4, 3.5, 24], hd: 0, k: [0, 0.4, 1] });
  const CLASP = twoF({ hc: [4, -14, 20], k: [-0.8, -1, 0], hd: [0.7, 0.6, 0.2], fist: true });
  const DB2 = [{ at: J => J.l.grip, by: 'L', far: 1 }, { at: J => J.r.grip, by: 'R' }];
  const wall = (x, h) => box(x, x + 5, 0, h || 132, -44, 14, -80);
  const onWall = (x, y) => ({ h: [x - 8, y || 112, -17], hd: [0.45, 0.9, 0], k: [-0.3, -1, -0.4] });
  const QUAD = { P: [0, 43, 0], t: 11, h: 4, R: { d: [270, 180], toe: 184 }, L: { d: [270, 180], toe: 184 }, r: { h: [43, 3.5, 17], hd: 0 }, l: { h: [43, 3.5, -17], hd: 0 } };
  const TOES = { R: { a: [-66, 13, 8], toe: -72, tip: 0 }, L: { a: [-66, 13, -8], toe: -72, tip: 0 } };
  const PSIDE = { S: [-40, 48.2, 0], u: 162.3, uc: 162.3, f: [0, 0, 1], R: { a: [69.5, 5, 0], toe: [0.25, 0.1, 1], k: [0, 0, 1] }, L: { a: [71, 14, 0], toe: [0.25, 0.1, 1], k: [0, 0, 1] },
    r: { d: [-90, [0.25, -0.02, 1]], hd: [0.25, 0, 1], fist: true } };
  const PDOWN = pose(PSIDE, { S: [-34, 44, 0], u: 180, uc: 133 });
  const UPARM = { d: [[0.05, 1, 0.05], [0.05, 1, 0.05]] }, HIPARM = { hc: [15, -36, 4], k: [-0.2, 1, 0.1], hd: [0.6, -0.5, 0.6] };
  const TUCK = { d: [-86, -165], toe: -75 };            // the idle foot tucked up behind
  const STEP = box(5, 38, 0, 15, -24, 24, -60);

  const FIGS = {
    bridge: { must: 'on the back, face up, knees bent, feet flat, band above the knees; hips lift until shoulder, hip and knee are in line', work: ['glutes', 'hams'], far: 'L', cam: [12, 15], mat: [-76, 64], loop: 'thigh',
      p: [pose(SUPINE, { S: [-41, 12, 0], R: { g: [36, 9] }, L: { g: [36, -9] }, ...FLATARMS }), pose(SUPINE, { S: [-41, 13, 0], t: 205, c: 203, R: { g: [36, 9] }, L: { g: [36, -9] }, ...FLATARMS })] },
    slbridge: { must: 'on the back, face up, one foot on the floor, the other leg held off the floor with the knee bent toward the chest; hips lift level', work: ['glutes:R', 'hams:R'], far: 'L', cam: [12, 15], mat: [-76, 64],
      p: [pose(SUPINE, { S: [-41, 12, 0], R: { g: [34, 9] }, L: { d: [106, 12], toe: 90 }, ...FLATARMS }), pose(SUPINE, { S: [-41, 13, 0], t: 205, c: 203, R: { g: [34, 9] }, L: { d: [106, 12], toe: 90 }, ...FLATARMS })] },
    clamshell: { must: 'lying on the right side facing the viewer, hips stacked, knees bent, feet together; only the top knee opens, band above the knees', work: ['glutes:L', 'hipabd:L'], front: 1, far: 'R', farArm: '', cam: [0, 24], mat: [-94, 66], loop: 'thigh',
      p: [[0.1, 0.05, 1], [0.1, 1, 0.55]].map(k => pose(SIDE, { P: [0, 18, 0], uh: [-1, 0.12, 0], R: { a: [51, 6, 4], toe: [0.5, 0, 0.9], k: [0, 0, 1] }, L: { a: [51, 15, 4], toe: [0.5, 0.05, 0.9], k }, r: UNDERHEAD, l: PROP })) },
    bandwalk: { must: 'facing the viewer in a half squat, band around the forefeet, toes forward, one foot steps out to the side and stretches the band', work: ['hipabd', 'glutes'], front: 1, cam: [16, 24], loop: 'foot', z: { AR: 20, AL: 20 }, arrow: [[44, 46, 0], [64, 46, 0]],
      ...(() => { const at = (x, l, up) => pose(FRONT, { P: [x, 67, -8], u: [0, 1, 0.28], uh: [0, 1, 0.05], R: { g: [-12, 0], turn: 0, k: [-0.15, 0.2, 1] }, L: { g: [l, 0, up], turn: 0, k: [0.15, 0.2, 1] }, ...CLASP }); return { p: [at(0, 12, 0), at(11, 35, 0)], via: at(5, 23, 5) }; })() },
    goblet: { must: 'standing side-on, one dumbbell held upright at the chest, squats until the thighs are level', work: ['quads', 'glutes'], far: 'L', cam: [26, 9],
      db: [{ at: J => at(J.S, J.che, 0, -19, 19), ax: J => J.che.u, by: 'R', z: -2, k: 1.05 }],
      p: [pose(STAND, two({ hc: [6, -14, 17], k: [-0.3, -1, 0.5], hd: [0.2, 0.5, -1] })), pose(STAND, { P: [-19, 41, 0], t: 62, h: 78, ...two({ hc: [6, -14, 17], k: [-0.3, -1, 0.5], hd: [0.2, 0.5, -1] }) })] },
    rdl: { must: 'standing side-on, two dumbbells, hips pushed back, flat back, knees only slightly bent, weights close to the shins', work: ['hams', 'glutes'], far: 'L', cam: [20, 8], z: { AL: 30 },
      db: [{ at: J => J.l.grip, ax: () => [0.5, 0, 1], by: 'L', far: 1 }, { at: J => J.r.grip, ax: () => [0.5, 0, 1], by: 'R' }],
      p: [pose(STAND, two({ h: [11, 73, 13], hd: -90, fist: true })), pose(STAND, { P: [-17, 73, 0], t: 14, h: 30, ...two({ h: [15, 37, 13], hd: -90, fist: true }) })] },
    slrdl: { must: 'standing side-on on one leg, body tips forward to level with a flat back as the free leg reaches straight behind, dumbbell hangs', work: ['hams:R', 'glutes:R'], far: 'L', cam: [14, 8], db: [{ at: J => J.r.grip, by: 'R' }],
      p: [pose(STAND, { L: { d: [-94, -122], toe: -50, tip: 0 }, r: { h: [8, 72, 17], hd: -90, fist: true }, l: { h: [8, 72, -17], hd: -90, fist: true } }),
        pose(STAND, { P: [-11, 74, 0], t: 8, h: 22, L: { d: [-185, -183], toe: -100, tip: -100 }, r: { h: [24, 32, 15], hd: -90, fist: true }, l: { h: [34, 34, -16], hd: -90, fist: true } })] },
    lunge: { must: 'side-on, dumbbells at the sides, one foot steps back, back knee just off the floor, front shin near vertical', work: ['quads:R', 'glutes:R'], far: 'L', cam: [16, 8], db: DB2,
      p: [pose(STAND, { L: { lift: 0, k: [1, 0.1, 0] } }), pose(STAND, { P: [-31, 45.5, 0], t: 88, L: { g: [-80, -8.5, 0], lift: 62, k: [1, -0.9, 0] } })], via: pose(STAND, { P: [-14, 66, 0], t: 86, L: { g: [-44, -8.5, 5], lift: 50, k: [1, -0.3, 0] } }) },
    legraise: { must: 'lying on the right side facing the viewer, head on the lower arm, legs straight and stacked, toes pointing forward; top leg lifts about 40 degrees and slightly behind the body, band at the ankles', work: ['hipabd:L', 'glutes:L'], front: 1, far: 'R', farArm: '', cam: [0, 20], mat: [-94, 94], loop: 'ankle',
      p: [[-3, 0], [40, -0.2]].map(([a, z]) => pose(SIDE, { P: [0, 18, 0], uh: [-1, 0.12, 0], R: { d: [-3, -2], toe: [0.15, 0, 1] }, L: { d: [[Math.cos(a * RAD), Math.sin(a * RAD), z], [Math.cos(a * RAD), Math.sin(a * RAD), z]], toe: [0.2, -0.12, 1] }, r: UNDERHEAD, l: PROP })) },
    calf: { must: 'standing side-on, dumbbells at the sides, heels rise high off the floor, weight on the balls of both feet', work: ['calves'], far: 'L', cam: [18, 8], db: DB2, arrow: [[-26, 4, 9], [-26, 26, 9]],
      p: [pose(STAND, { R: { lift: 0 }, L: { lift: 0 } }), pose(STAND, { P: [6, 86, 0], R: { lift: 52 }, L: { lift: 52 } })] },
    slcalf: { must: 'standing side-on on one straight leg, forefoot on a step edge, heel drops below the step then rises high; dumbbell in one hand, the other on a wall', work: ['calves:R'], far: 'L', cam: [18, 8], db: [DB2[1]], box: [STEP, wall(52, 146)], arrow: [[-48, 10, 9], [-48, 36, 9]],
      p: [[-22, -4, 88.2], [46, 5, 99.8]].map(([lift, x, y]) => pose(STAND, { P: [x, y, 0], R: { g: [0, 8.5, 15], lift }, L: TUCK, l: onWall(52, 124) })) },
    deadbug: { must: 'on the back, face up, arms up, knees over hips; one arm lowers overhead while the opposite leg straightens', work: ['abs', 'obliques:R'], far: 'L', cam: [10, 14], mat: [-100, 84],
      p: [pose(SUPINE, { R: { d: [90, 0], toe: 80 }, L: { d: [90, 0], toe: 80 }, ...two({ d: [88, 88] }) }), pose(SUPINE, { R: { d: [14, 4], toe: 75 }, L: { d: [90, 0], toe: 80 }, r: { d: [88, 88] }, l: { d: [170, 176] } })] },
    birddog: { must: 'on hands and knees, face down; one arm reaches forward and the opposite leg straight back, both level with the trunk', work: ['glutes:R', 'upperback', 'hams:R'], far: 'L', cam: [14, 10], mat: [-82, 96], hold: 1,
      p: [pose(QUAD, { l: { d: [-70, -112], hd: 0 } }), pose(QUAD, { R: { d: [182, 180], toe: 255 }, l: { d: [6, 8], hd: 8 } })] },
    plank: { must: 'face down on the forearms, elbows under shoulders, body one straight line from head to heels, on the toes', work: ['abs', 'glutes'], far: 'L', cam: [12, 10], mat: [-92, 76], move: 0.8, hold: 4, rest: 0.4,
      p: [{ S: [45, 33, 0], t: 24, c: 20, h: 14, leg: [194, 169], toe: 284 }, { S: [47, 34, 0], t: 10, h: 4, leg: [190, 190], toe: 288 }].map(o => pose(o, { R: { d: o.leg, toe: o.toe, tip: 0 }, L: { d: o.leg, toe: o.toe, tip: 0 }, ...two({ d: [-90, 0], hd: 0, fist: true }) })) },
    sideplank: { must: 'on the right forearm facing the viewer, elbow under shoulder, feet stacked, hips lift until the body is one straight line, top arm up', work: ['obliques:R', 'hipabd:R'], front: 1, far: '', cam: [0, 14], mat: [-72, 90], move: 0.8, hold: 4, rest: 0.4, z: { AR: 40, AL: 10 },
      p: [pose(PDOWN, { l: UPARM }), pose(PSIDE, { l: UPARM })] },
    pallof: { must: 'standing side-on to a band anchored at chest height, both hands press straight out from the chest, trunk does not turn', work: ['abs', 'obliques'], front: 1, cam: [-40, 12], z: { AR: 20, AL: 20 }, hold: 0.9, handle: ['r'],
      box: [box(-74, -66, 0, 138, -8, 4, -60)], strap: [{ p: J => [[-66, 110, 2], J.r.grip], z: 70 }, { p: () => [[-70, 110, 4], [-64, 110, 2]], w: 8, z: -20 }],
      p: [[5, -14, 15], [3, -12, 47]].map(hc => pose(FRONT, { P: [0, 76, 0], R: { g: [-13, 0], turn: -10 }, L: { g: [13, 0], turn: 10 }, ...twoF({ hc, k: [-0.8, -0.8, -0.2], hd: [0.5, 0.2, 0.9], fist: true }) })) },
    carry: { must: 'walking side-on, one heavy dumbbell hanging in one hand, trunk upright, shoulders level', work: ['obliques:R', 'abs'], far: 'L', cam: [30, 8], cycle: 2.6, db: [{ at: J => J.r.grip, by: 'R', k: 1.35 }],
      p: (() => { const fwd = { d: [-68, -78], toe: 12, tip: 12 }, back = { d: [-106, -131], toe: -42, tip: -5 }, st = { d: [-89, -92], toe: 0, tip: 0 }, sw = { d: [-66, -122], toe: -18, tip: -10 }, l = f => ({ hc: [19, -45, f] });
        return [pose(STAND, { P: [0, 76.6, 0], R: fwd, L: back, l: l(18) }), pose(STAND, { P: [0, 79.2, 0], R: st, L: sw, l: l(3) }), pose(STAND, { P: [0, 76.6, 0], R: back, L: fwd, l: l(-14) }), pose(STAND, { P: [0, 79.2, 0], R: sw, L: st, l: l(3) })]; })() },
    march: { must: 'standing side-on, loop band around both feet, one knee drives up to hip height and stretches the band, standing leg straight', work: ['hipflex:R', 'quads:R'], far: 'L', cam: [22, 8], loop: 'foot',
      p: [pose(STAND, { P: [0, 79.2, 0], R: { d: [-90, -90], toe: 0 }, ...HIPS }), pose(STAND, { P: [0, 79.2, 0], R: { d: [4, -86], toe: 4 }, ...HIPS })] },

    // ---- warm-up moves and hip stretches ----
    marchnb: { must: 'standing side-on, marching on the spot, knee to hip height, opposite arm swings forward', work: ['hipflex', 'quads'], far: 'L', cam: [20, 8], cycle: 2.4, smooth: 1,
      p: [0, 1, 0, 2].map(i => pose(STAND, { P: [0, 79.2, 0], R: { d: i === 1 ? [2, -88] : [-90, -90], toe: 0 }, L: { d: i === 2 ? [2, -88] : [-90, -90], toe: 0 },
        r: { d: i === 0 ? [-95, -30] : i === 1 ? [-128, -40] : [-60, 30], fist: true }, l: { d: i === 0 ? [-95, -30] : i === 2 ? [-128, -40] : [-60, 30], fist: true } })) },
    squat: { must: 'standing side-on, no weight, arms reach forward as the hips sit back and down until the thighs are level', work: ['quads', 'glutes'], far: 'L', cam: [18, 8],
      p: [[90, 90, 0, 78.6, 50, 102], [60, 76, -20, 41, 52, 82]].map(([t, h, x, y, a, b]) => pose(STAND, { P: [x, y, 0], t, h, r: { h: [a, b, 16], hd: 0 }, l: { h: [a, b, -16], hd: 0 } })) },
    hinge: { must: 'standing side-on, hands on hips, no weight, hips push back, flat back tips forward, knees only slightly bent', work: ['hams', 'glutes'], far: 'L', cam: [18, 8],
      p: [pose(STAND, HIPS), pose(STAND, { P: [-17, 73, 0], t: 16, h: 30, ...two({ hc: [15, -37, 3], k: [-0.3, 1, 0.6], hd: [0.4, -0.8, -0.3], fist: false }) })] },
    armcircles: { must: 'standing facing the viewer, straight arms sweep down, out and overhead in big circles', work: ['delts'], front: 1, cam: [0, 7], cycle: 3.2, z: { AR: 10, AL: 10 },
      p: [-78, -5, 78, -5].map((a, i) => { const z = [0.25, 0.5, 0.1, -0.45][i], c = Math.cos(a * RAD), s = Math.sin(a * RAD); return pose(FRONT, twoF({ d: [[-c, s, z], [-c, s, z]] })); }) },
    hipflexor: { must: 'half-kneeling side-on, back knee on the floor, front foot flat, tall chest, hips shift forward', work: ['hipflex:R', 'quads:R'], far: 'L', cam: [16, 9], mat: [-56, 66], hold: 1.6, arrow: [[-58, 58, 0], [-38, 58, 0]],
      p: [pose({ P: [-3, 42.6, 0], t: 88, R: { d: [275, 181], toe: 184 }, L: { g: [33, -9] } }, HIPS), pose({ P: [11, 41.5, 0], t: 94, R: { d: [253, 181], toe: 184 }, L: { g: [33, -9] } }, HIPS)] },
    figure4: { must: 'side view, on the back, face up, head and shoulders on the floor; near ankle rests across the far thigh just above the knee, near knee points out toward the viewer, so the near shin crosses in front of the far thigh; hands clasped behind the far thigh lift that foot off the floor and draw the thigh in', work: ['glutes:R'], far: 'L', crossed: 'R', cam: [0, 10], mat: [-76, 52], hold: 1.6, z: { SR: 80, LR: 40, AR: 20, AL: 10 },
      p: [[54, -73, 0, 0.76, 8, [1, 0.25, 0.3]], [106, 15, 99, 0.68, 8.5, [1, -0.85, 0.35]]].map(([a, b, toe, t, off, kn]) => { const f = [-Math.sin(a * RAD), Math.cos(a * RAD), 0], on = (t, o, z) => add([37 * t * Math.cos(a * RAD), 12 + 37 * t * Math.sin(a * RAD), z - 8.6], f, o);
        return pose(SUPINE, { S: [-43, 12, 0], h: 180, L: { d: [a, b], toe }, R: { a: on(t, off, 6), toe: [-0.45, 0.85, 0.1], k: kn },
          r: { h: on(0.4, a > 90 ? 4.5 : 0.5, 13), k: [0, -0.6, 1], hd: [0.7, 0.5, -0.5], fist: true }, l: { h: on(0.42, -7, -5), k: [0, -0.5, -1], hd: [0.5, 0.3, 0.8], fist: true } }); }) },

    // ---- more strength moves ----
    bkcalf: { must: 'standing side-on on one leg with that knee bent the whole time, forefoot on a low step, heel drops below the step then rises; dumbbell in one hand, the other on a wall', work: ['soleus:R'], far: 'L', cam: [18, 8], db: [DB2[1]], box: [STEP, wall(52, 146)], arrow: [[-52, 10, 9], [-52, 34, 9]],
      p: [[-20, -9, 83], [44, -1, 92]].map(([lift, x, y]) => pose(STAND, { P: [x, y, 0], t: 84, h: 88, R: { g: [0, 8.5, 15], lift }, L: { d: [-72, -160], toe: -75 }, l: onWall(52, 120) })) },
    slsquat: { must: 'side-on on one leg in front of a chair, free leg held straight out in front, hips sit back to touch the chair, arms reach forward', work: ['quads:R', 'glutes:R'], far: 'L', cam: [18, 9], box: bench(-50, -16, 32, -20, 20, -70).concat(chairBack(-47, 32, -20, 20, -70)),
      p: [[88, 90, -2, 78.4, -58, 48, 100], [58, 74, -25, 42, -7, 52, 80]].map(([t, h, x, y, a, hx, hy]) => pose(STAND, { P: [x, y, 0], t, h, L: { d: [a, a - 3], toe: a + 75 }, r: { h: [hx, hy, 15], hd: 0 }, l: { h: [hx, hy, -15], hd: 0 } })) },
    splitsquat0: { must: 'side-on, long stance with both feet on the floor, back heel up, dumbbells at the sides, body drops straight down until the back knee is just off the floor', work: ['quads:R', 'glutes:R'], far: 'L', cam: [16, 8], db: DB2, arrow: [[-52, 96, 0], [-52, 70, 0]],
      p: [[69, 1, -0.5], [45.5, 0.7, -1]].map(([y, kx, ky]) => pose(STAND, { P: [-14, y, 0], t: 88, R: { g: [20, 8.5] }, L: { g: [-62, -8.5], lift: 58, k: [kx, ky, 0] } })) },
    splitsquat: { must: 'side-on, back foot up on a chair behind, dumbbells at the sides, front thigh lowers to level', work: ['quads:R', 'glutes:R'], far: 'L', cam: [16, 8], db: DB2, box: bench(-78, -46, 30, -26, 8, -70),
      p: [pose(STAND, { P: [-20, 72, 0], t: 84, L: { a: [-58, 34, -8.5], toe: 196, k: [1, -0.7, 0] } }), pose(STAND, { P: [-29, 46, 0], t: 78, L: { a: [-58, 34, -8.5], toe: 196, k: [0.5, -1, 0] } })] },
    stepup: { must: 'side-on, whole foot on a step, dumbbell in hand, stands up tall on top of the step', work: ['quads:R', 'glutes:R'], far: 'L', cam: [18, 9], db: [DB2[1]], box: [box(2, 44, 0, 28, -26, 24, -60)],
      p: [pose(STAND, { P: [-10, 76, 0], t: 80, h: 86, R: { g: [14, 8.5, 28] }, L: { a: [-15, 7.5, -8.5], toe: -6, k: [1, 0.2, 0] } }), pose(STAND, { P: [16, 106.8, 0], h: 90, R: { g: [14, 8.5, 28] }, L: { a: [18, 34.3, -8.5], toe: 0, k: [1, 0.2, 0] } })],
      via: pose(STAND, { P: [6, 92, 0], t: 80, h: 86, R: { g: [14, 8.5, 28] }, L: { a: [-12, 44, -8.5], toe: -35, k: [1, 0.2, 0] } }) },
    hipthrust: { must: 'upper back on the edge of a bench, face up, dumbbell on the hips, feet flat; hips lift until the trunk is level', work: ['glutes', 'hams'], far: 'L', cam: [14, 9], box: bench(-74, -40, 34, -26, 26, -70), z: { AL: 30 },
      db: [{ at: J => at(J.P, J.pel, 0, 3, 14), ax: () => [0.25, 0, 1], by: 'R', z: -1.2 }],
      p: [[138, 128, -36, 41], [180, 158, -38, 45]].map(([t, h, x, y]) => ({ S: [x, y, 0], t, h, R: { g: [39, 9] }, L: { g: [39, -9] }, ...two({ hc: [13, -37, 13], k: [0, 0, 1], hd: [0.9, 0, -0.5], fist: true }) })) },
    slhipthrust: { must: 'upper back on the edge of a bench, face up, one foot on the floor, the other leg held up with the knee bent toward the chest; hips lift until the trunk is level', work: ['glutes:R', 'hams:R'], far: 'L', cam: [14, 9], box: bench(-74, -40, 34, -26, 26, -70),
      p: [[138, 128, -36, 41, 84], [180, 158, -38, 45, 104]].map(([t, h, x, y, a]) => ({ S: [x, y, 0], t, h, R: { g: [39, 9] }, L: { d: [a, 8], toe: 86 }, ...HIPS })) },
    copenhagen: { must: 'side plank on the forearm facing the viewer, top foot on a bench, bottom leg hangs free and lifts to meet it', work: ['adductors:L', 'obliques:R'], front: 1, far: 'R', farArm: '', cam: [0, 12], z: { AR: 40, AL: 10, LR: -90, LL: 10 }, box: bench(54, 90, 42, -18, 18, -60), hold: 2, move: 0.9,
      p: [[166, 47.5, -19], [181, 48, -5]].map(([u, y, a]) => ({ S: [-41, y, 0], u, f: [0, 0, 1], uh: 176, R: { d: [a, a], toe: [0.25, 0, 1] }, L: { a: [74, 47, 0], toe: [0.25, 0.1, 1], k: [0, 0, 1] }, r: PSIDE.r, l: HIPARM })) },
    sideplankabd: { must: 'side plank on the right elbow facing the viewer, body straight, top leg lifted about 30 degrees and held', work: ['hipabd', 'obliques:R'], front: 1, far: '', cam: [0, 14], mat: [-72, 90], z: { AR: 40, AL: 10 }, move: 0.9, hold: 2.5,
      p: [-24, 13].map(a => pose(PSIDE, { L: { d: [a, a], toe: [0.25, 0.1, 1] }, l: HIPARM })) },
    sideER: { must: 'lying on the side facing the viewer, top elbow pinned to the ribs and bent 90 degrees, light dumbbell rotates from in front of the belly up toward the ceiling', work: ['cuff:L'], front: 1, far: 'R', farArm: '', cam: [0, 20], mat: [-94, 84], z: { AL: 30 },
      db: [{ at: J => J.l.grip, ax: () => [1, 0, 0.12], by: 'L', k: 0.72 }],
      p: [[0, -0.5, 0.87], [0, 0.92, 0.4]].map(f => pose(SIDE, { P: [0, 18, 0], uh: [-1, 0.12, 0], R: { d: [[0.94, -0.06, 0.34], [0.9, -0.02, -0.43]], toe: [0.3, 0, 1] }, L: { d: [[0.94, -0.06, 0.34], [0.9, -0.06, -0.43]], toe: [0.3, 0, 1] }, r: UNDERHEAD, l: { d: [[1, 0.06, -0.02], f], hd: f, fist: true } })),
      via: pose(SIDE, { P: [0, 18, 0], uh: [-1, 0.12, 0], R: { d: [[0.94, -0.06, 0.34], [0.9, -0.02, -0.43]], toe: [0.3, 0, 1] }, L: { d: [[0.94, -0.06, 0.34], [0.9, -0.06, -0.43]], toe: [0.3, 0, 1] }, r: UNDERHEAD, l: { d: [[1, 0.06, -0.02], [0, 0.3, 0.95]], hd: [0, 0.3, 0.95], fist: true } }) },
    soleusraise: { must: 'sitting side-on on a chair, knees bent, dumbbell resting on the knee, heels rise off the floor', work: ['soleus'], far: 'L', cam: [18, 9], box: bench(-30, 6, 36, -18, 18, -50).concat(chairBack(-27, 36, -18, 18, -50)), arrow: [[6, 3, 24], [6, 20, 24]],
      db: [{ at: J => add(J.R.K, [-4, 10.5, -1]), ax: () => [1, 0, 0.25], by: 'R' }],
      p: [0, 38].map(l => ({ P: [-13, 46, 0], t: 90, R: { g: [23, 9], lift: l }, L: { g: [23, -9], lift: l }, r: { h: [11, l ? 65 : 59, 15], k: [-1, -0.4, 0.3], hd: [0.9, -0.5, -0.2], fist: true }, l: { h: [10, 55, -12], k: [-1, -0.4, -0.3], hd: [0.9, -0.3, 0] } })) },
    isocalf: { must: 'side-on on one leg, ball of the foot on the edge of a step, heel held high off the edge, hand on a wall', work: ['calves:R'], far: 'L', cam: [18, 8], box: [STEP, wall(52, 146)], move: 0.8, hold: 4, rest: 0.3,
      p: [[-14, -3, 90], [46, 5, 99.8]].map(([lift, x, y]) => pose(STAND, { P: [x, y, 0], R: { g: [0, 8.5, 15], lift }, L: TUCK, l: onWall(52, 124) })) },
    pogo: { must: 'standing side-on, feet touch the floor then just clear it in a small stiff-ankle two-foot hop, knees nearly straight', work: ['calves'], far: 'L', cam: [18, 8], move: 0.3, hold: 0.06, rest: 0.1, arrow: [[-36, 8, 0], [-36, 32, 0]],
      p: [[0, 79, 0, 10, -112, -12], [3, 92.5, 8, 44, -100, 8]].map(([x, y, h, lift, a, b]) => pose(STAND, { P: [x, y, 0], R: { g: [0, 8.5, h], lift }, L: { g: [0, -8.5, h], lift }, r: { d: [a, b], fist: true }, l: { d: [a, b], fist: true } })) },
    bandER: { must: 'standing facing the viewer, elbow bent and pinned to the side, forearm swings outward against a band', work: ['cuff:R'], front: 1, cam: [6, 18], z: { AR: 12, AL: 12 }, handle: ['r'],
      box: [box(62, 70, 0, 128, -6, 6, -60)], strap: [{ p: J => [[62, 97, 6], J.r.grip], z: 40 }, { p: () => [[59, 97, 6], [67, 97, 6]], w: 8, z: 39 }],
      p: [[0.8, 0, 0.6], [-0.85, 0, 0.55]].map(f => pose(FRONT, { r: { d: [[-0.06, -1, 0.02], f], hd: f, fist: true } })), via: pose(FRONT, { r: { d: [[-0.06, -1, 0.02], [0, 0, 1]], hd: [0, 0, 1], fist: true } }) },
    bandpullapart: { must: 'standing facing the viewer, band held in both hands at shoulder height, straight arms pull apart until they are out to the sides', work: ['cuff', 'upperback'], front: 1, cam: [-24, 13], z: { AR: 20, AL: 20 },
      strap: [{ p: J => [J.r.grip, J.l.grip], z: 90, w: 4 }],
      p: [[-0.05, 0, 1], [-1, 0.02, 0.22]].map(d => pose(FRONT, twoF({ d: [d, d], fist: true }))), via: pose(FRONT, twoF({ d: [[-0.7, 0, 0.75], [-0.7, 0, 0.75]], fist: true })) },
    ytw: { must: 'lying face down on the floor, straight arms overhead in a Y, arms and chest lift a little off the floor', work: ['upperback', 'cuff'], far: 'L', farArm: '', cam: [-22, 36], mat: [-84, 90], hold: 1,
      p: [[0, -2, -0.1], [8, 2, 0.34]].map(([c, h, y]) => ({ P: [-6, 10.5, 0], t: 0, c, h, R: { d: [180, 181], toe: 186 }, L: { d: [180, 181], toe: 186 }, ...two({ d: [[0.82, y, 0.6], [0.82, y, 0.6]] }) })) },
    row: { must: 'one hand and one knee on a bench, flat back, face down, dumbbell pulled from hanging up to the hip', work: ['lats:R', 'upperback:R'], far: 'L', cam: [14, 9], box: bench(-42, 52, 28, -24, 2, -70), db: [DB2[1]],
      p: [[-90, -90], [-192, -92]].map(d => ({ P: [-6, 71.5, 0], t: 13, h: 22, R: { g: [-16, 13], k: [1, 0, 0.1] }, L: { d: [268, 180], toe: 184 }, r: { d, hd: -90, fist: true }, l: { h: [37, 31.5, -15], hd: 0 } })) },
    pulldown: { must: 'standing side-on facing a high anchor, slight forward hinge, straight arms pull the band from overhead down to the thighs', work: ['lats', 'triceps'], far: 'L', cam: [16, 8], z: { AL: 20 }, handle: ['l', 'r'], grip: [0.5, 0, 1],
      box: [box(74, 81, 0, 172, -5, 5, -60)], strap: [{ p: J => [[74, 164, 0], J.l.grip], z: 8 }, { p: J => [[74, 164, 0], J.r.grip], z: 12 }, { p: () => [[71, 164, 2], [79, 164, 2]], w: 8, z: 8 }],
      ...(() => { const at = (a, t) => pose(STAND, { P: [-9, 75, 0], t, h: 84, r: { d: [a, a], fist: true }, l: { d: [a, a], fist: true } }); return { p: [at(38, 68), at(-72, 72)] }; })() },
    pushupplus: { must: 'push-up position, face down, body straight; arms straighten and the upper back pushes up between the shoulder blades at the top', work: ['serratus', 'chest', 'triceps'], far: 'L', cam: [14, 10], mat: [-84, 82], arrow: [[16, 66, 0], [16, 84, 0]],
      p: [{ S: [48, 25, 0], t: 5.5, h: 0, pro: 0, ...TOES, ...two({ h: [44, 3.5, 21], hd: 0, k: [-1, 0.8, 0.5] }) }, { S: [40, 58.5, 0], t: 22, c: 24, h: 8, pro: 5, ...TOES, ...two({ h: [44, 3.5, 21], hd: 0, k: [-1, 0.2, 0.4] }) }] },
    floorpress: { must: 'on the back, face up, knees bent; dumbbells pressed from elbows on the floor to straight arms over the chest', work: ['chest', 'triceps'], far: 'L', cam: [18, 20], mat: [-76, 60], z: { AL: 30 },
      db: [{ at: J => J.l.grip, ax: () => [0.6, 0, -1], by: 'L', far: 1 }, { at: J => J.r.grip, ax: () => [0.6, 0, -1], by: 'R' }],
      p: [[[0.78, -0.18, 0.55], [0.05, 1, 0]], [[0.04, 1, 0.06], [0, 1, 0]]].map(d => pose(SUPINE, { R: { g: [34, 9] }, L: { g: [34, -9] }, ...two({ d, hd: 90, fist: true }) })) },
    firehydrant: { must: 'on hands and knees, band above the knees, one bent knee lifts out to the side toward the viewer', work: ['hipabd:R', 'glutes:R'], far: 'L', cam: [-40, 9], mat: [-56, 74], loop: 'thigh', wide: 1,
      p: [[0, -1, 0], [-0.05, -0.02, 1]].map((d, i) => pose(QUAD, { R: { d: [d, [-1, i ? -0.1 : 0, i ? 0.05 : 0]], toe: [-1, 0, 0] } })) },
    hiphike: { must: 'facing the viewer, standing on one leg on a step, free leg hanging off the edge; the free hip drops and then lifts', work: ['hipabd:R'], front: 1, cam: [0, 9], box: [box(-44, -1.5, 0, 20, -14, 22, -60)], arrow: [[36, 74, 0], [36, 98, 0]],
      p: [[0.32, -2.8], [-0.28, 2.4]].map(([x, y]) => pose(FRONT, { P: [0, 98.5 + y, 0], u: [x, 1, 0], uc: [x * 0.12, 1, 0], R: { g: [-9.5, 0, 20], turn: -6 }, L: { d: [-90, -90], toe: [0.1, -0.1, 1] }, ...HIPSF })) },
    monsterwalk: { must: 'facing the viewer in a half squat, band around the forefeet, feet wide, toes forward, stepping forward and out on a diagonal', work: ['hipabd', 'quads'], front: 1, cam: [22, 16], loop: 'foot', cycle: 3, z: { AR: 20, AL: 20 },
      p: [[18, -14, 0, 0], [4, 4, 0, 7], [-14, 18, 0, 0], [4, 4, 7, 0]].map(([r, l, hr, hl]) => pose(FRONT, { P: [0, 66, -6], u: [0, 1, 0.24], uh: [0, 1, 0.05], R: { g: [-19, r, hr], turn: 0, k: [-0.2, 0.2, 1] }, L: { g: [19, l, hl], turn: 0, k: [0.2, 0.2, 1] }, ...CLASP })) },
    thoracic: { must: 'lying on the right side facing the viewer, knees bent and stacked; top arm opens like a book and the chest turns to face up while the knees stay down', work: ['obliques', 'chest'], front: 1, far: 'R', farArm: '', cam: [0, 34], mat: [-72, 48], hold: 1, z: { AL: 30 },
      ...(() => { const at = (f, l) => pose(SIDE, { P: [0, 18, 0], uc: [-1, 0, 0], fc: f, fh: f, uh: [-1, 0.05, 0], R: { d: [[0.3, -0.05, 1], [1, 0, -0.3]], toe: [0.4, 0, 1] }, L: { d: [[0.3, -0.06, 1], [1, 0, -0.3]], toe: [0.4, 0, 1] }, r: { h: [-46, 4, 50], hd: [0, 0, 1], k: [0.3, 1, 0] }, l });
        return { p: [at([0, 0, 1], { h: [-43, 13, 52], hd: [0, 0, 1], k: [0.3, 1, 0] }), at([0, 1, 0.35], { h: [-50, 8, -58], hd: [0, 0, -1], k: [0.3, -1, 0] })], via: at([0, 0.5, 0.9], { h: [-46, 82, 4], hd: [0, 1, 0], k: [0.3, 0, 1] }) }; })() }
  };

  // ---------------- equipment ----------------
  const LOOP = {          // where a mini band sits: centre, leg direction, leg thickness
    thigh: q => [mix(q.hip, q.K, 0.8), q.th, 7.9], ankle: q => [mix(q.K, q.A, 0.86), q.sh, 5.2], foot: q => [add(add(q.A, q.toe, 7), q.dn, 1.6), q.toe, 5.6]
  };
  // A loop band round both legs: [the part behind, the part in front], as points
  function loopBand(J, kind, cam, near) {
    const [a, da, r] = LOOP[kind](J.R), [b, db] = LOOP[kind](J.L), ax = unit(add(da, db));
    const c = square(sub(b, a), ax), m = cross(ax, c);
    const f0 = near ? (near === 'R' ? Math.PI : 0) : Math.atan2(dot(cam.v, m), dot(cam.v, c));      // seen side-on, the front part is what wraps the near leg
    const side = o => { const pts = []; for (let i = 0; i <= 12; i++) {
      const t = f0 + o + (i / 12 - 0.5) * Math.PI, n = add([c[0] * Math.cos(t), c[1] * Math.cos(t), c[2] * Math.cos(t)], m, Math.sin(t));
      pts.push(add(dot(sub(b, a), n) > 0 ? b : a, n, r)); } return pts; };
    return [side(Math.PI), side(0)];
  }
  // A dumbbell: two six-sided heads on a handle
  function dumbbell(c, axis, k) {
    const ax = unit(axis), p = square(Math.abs(ax[1]) > 0.8 ? [0.3, 0, 1] : [0, 1, 0], ax), q = cross(ax, p), R = 6.6 * k, heads = [], faces = [];
    const hex = (x, r) => [0, 1, 2, 3, 4, 5].map(i => [add(add(add(c, ax, x), p, r * Math.cos(i * Math.PI / 3 + 0.52)), q, r * Math.sin(i * Math.PI / 3 + 0.52)), 0.7]);
    for (const s of [-1, 1]) { heads.push(hex(s * 5.6 * k, R).concat(hex(s * 12 * k, R))); faces.push(hex(s * 12.3 * k, R * 0.72)); }
    return { bar: [[add(c, ax, -6 * k), 1.7], [add(c, ax, 6 * k), 1.7]], heads, faces, ax };
  }

  // ---------------- drawing ----------------
  const W = 212, HT = 196, TAU = 1.15;
  const reduced = () => { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  // Colours are shades between two of the app's own colours, lit from above: [from, to, shade at the top, shade at the bottom]
  const TONES = {
    skin: ['--text', '--line', 0, 0.3], skinF: ['--text', '--line', 0.5, 0.66], shirt: ['--text', '--line', 0.3, 0.55], shirtF: ['--text', '--line', 0.66, 0.76],
    short: ['--muted', '--line', 0.25, 0.65], shortF: ['--muted', '--line', 0.72, 0.92], shoe: ['--text', '--line', 0.12, 0.6], shoeF: ['--text', '--line', 0.58, 0.8],
    hair: ['--muted', '--line', 0.3, 0.9], iron: ['--muted', '--line', 0, 0.55], ironF: ['--muted', '--line', 0.5, 0.85], face: ['--text', '--muted', 0.2, 0.9], bar: ['--text', '--line', 0.1, 0.5],
    top: ['--muted', '--line', 0.42, 0.52], front: ['--muted', '--line', 0.66, 0.8], side: ['--muted', '--line', 0.84, 0.96]
  };
  const HEX = { '--text': '#e9edf1', '--muted': '#8a94a0', '--line': '#2a323b', '--accent': '#4da3ff', '--z5': '#f28c28', '--z4': '#e8c23a', '--bg': '#0b0d10' };
  const col = n => 'var(' + n + ',' + HEX[n] + ')';
  const GROUP = n => (/^shin/.test(n) ? 'S' : /^(leg|shoe|short)/.test(n) ? 'L' : /^(arm|sleeve|hand)/.test(n) ? 'A' : /^(pelvis|torso)/.test(n) ? 'T' : 'H') + (/^(shin|leg|shoe|short|arm|sleeve|hand)/.test(n) ? n.slice(-1) : '');
  let uid = 0;

  // Everything in one frame, in a fixed order, as shapes in flat coordinates.
  function frame(F, pose, cam) {
    const J = solve(pose), sh = [], out = [];
    const flat = p => [dot(p, cam.s), -dot(p, cam.n)];
    const shadow = (p, r, max) => { const c = flat([p[0], 0, p[2]]), k = Math.max(0, 1 - p[1] / (max || 30)); sh.push({ c, rx: r, ry: Math.max(1.6, r * cam.flat * 0.9), op: 0.8 * k }); };
    for (const s of ['R', 'L']) {
      shadow(sub(add(J[s].A, J[s].toe, 4), [0, 5, 0]), 13, 26); shadow(sub(J[s].K, [0, 4, 0]), 11, 22);
      shadow(J[s.toLowerCase()].W, 9, 18); shadow(J[s.toLowerCase()].E, 8, 14);
    }
    shadow(J.P, 20, 44); shadow(J.W, 20, 44); shadow(add(J.S, J.che.u, -4), 20, 44); shadow(J.H, 11, 34);
    const ps = parts(J, F, cam.v), zOf = {};
    let last = '';
    for (const p of ps) {
      const g = p.tone === 'work' ? last : GROUP(p.name); last = g;
      const z = p.z + ((F.z || {})[g] || 0);
      zOf[p.name] = z;
      out.push({ t: 'path', tone: p.tone.replace('!', ''), z, d: p.o.map(b => outline(b, cam)), op: p.show === undefined ? 1 : Math.max(0, Math.min(1, p.hard ? p.show * 5 : p.show * 3 + 2)), line: !/work|eye|ear|!/.test(p.tone + p.name) });
    }
    for (const d of F.db || []) {
      const c = d.at(J), b = dumbbell(c, d.ax ? d.ax(J) : [1, 0, 0], d.k || 1), z = (d.by ? zOf['arm' + d.by] + 1 : near(c, cam.v)) + (d.z || 0), t = d.far ? 'ironF' : 'iron';
      const order = dot(b.ax, cam.v) > 0 ? [0, 1] : [1, 0];
      const part = (i) => { out.push({ t: 'path', tone: t, db: 1, z, d: [outline(b.heads[i], cam)], op: 1, line: 1 });
        out.push({ t: 'path', tone: d.far ? 'shortF' : 'face', z, d: [outline(b.faces[i], cam)], op: dot(b.ax, cam.v) * (i ? 1 : -1) > 0.12 ? 1 : 0 }); };
      part(order[0]); out.push({ t: 'path', tone: 'bar', z, d: [outline(b.bar, cam)], op: 1, line: 1 }); part(order[1]);
    }
    if (F.loop) {
      const sideOn = F.far && !F.front && !F.wide && F.loop !== 'foot', w = F.loop === 'foot' ? 4 : 5.4;
      const [back, front] = loopBand(J, F.loop, cam, sideOn ? (F.far.includes('L') ? 'R' : 'L') : ''), zl = ['R', 'L'].map(s => zOf['short' + s]);
      if (F.loop !== 'foot' || !F.front) out.push({ t: 'line', w: sideOn ? 5 : 4.2, edge: sideOn, dim: !sideOn, z: Math.min(...zl) + (sideOn ? 0.6 : -2), pts: back.map(flat) });
      out.push({ t: 'line', w, edge: 1, z: Math.max(...zl) + 0.5 + (F.loopz || 0), pts: front.map(flat) });
    }
    for (const s of F.strap || []) out.push({ t: 'line', w: s.w || 3.4, edge: 1, z: s.z === undefined ? 90 : s.z, pts: s.p(J).map(flat) });
    for (const s of F.handle || []) {                          // the grip at the end of a long band
      const g = J[s].grip, a = unit(F.grip || [0, 1, 0]);
      out.push({ t: 'path', tone: 'bar', z: 95, d: [outline([[add(g, a, -6.5), 1.9], [add(g, a, 6.5), 1.9]], cam)], op: 1, line: 1 });
    }
    return { sh, out };
  }

  const ease = t => (1 - Math.cos(Math.PI * t)) / 2;
  // Fill in the unsaid parts of each pose and make sure every limb is described the same way in all of them, so they can be blended.
  function ready(F) {
    if (F.ready) return F.ready;
    const ps = F.p.concat(F.via ? [F.via] : []).map(q => Object.assign({}, q)), kind = m => (m.d ? 'd' : m.hc ? 'hc' : m.g ? 'g' : m.a ? 'a' : 'h');
    for (const q of ps) if (!q.u) { if (q.t === undefined) q.t = 90; if (q.c === undefined) q.c = q.t; if (q.h === undefined) q.h = q.c; }
    for (const s of ['R', 'L', 'r', 'l']) {
      for (const q of ps) { q[s] = Object.assign({}, q[s] || { hc: [19, -50, 3] }); if (q[s].g) { q[s].g = [q[s].g[0], q[s].g[1], q[s].g[2] || 0]; q[s].lift = q[s].lift || 0; q[s].turn = q[s].turn || 0; } }
      if (ps.some(q => kind(q[s]) !== kind(ps[0][s]))) for (const q of ps) {
        const j = solve(q)[s];
        q[s] = /[RL]/.test(s) ? { d: [j.th, j.sh], toe: j.toe, tip: j.tip, k: q[s].k } : { d: [j.up, j.fo], hd: j.hd, fist: q[s].fist };
      }
    }
    return (F.ready = { p: ps.slice(0, F.p.length), via: F.via ? ps[F.p.length] : null });
  }
  // The ease of every move is one cubic curve: x = time, y = how far along. Any stretch of it is again such a curve, so each
  // part can have its own few key positions and all parts still run exactly together.
  const EX = [0, 0.37, 0.63, 1], EY = [0, 0, 1, 1];
  const blossom = (p, u, v, w) => { const m = (a, b, t) => a + (b - a) * t, a = m(p[0], p[1], u), b = m(p[1], p[2], u), c = m(p[2], p[3], u); return m(m(a, b, v), m(b, c, v), w); };
  const GO = 12;
  function timeline(F) {                                       // -> { frames: [pose], at: [0..1], dur, ... }
    const { p, via } = ready(F), frames = [], at = [];
    if (F.cycle) {                                             // walking: round and round
      const M = F.smooth ? 6 : 4, n = p.length;
      for (let i = 0; i <= n * M; i++) { const k = Math.floor(i / M) % n; frames.push(lerp(p[k], p[(k + 1) % n], F.smooth ? ease((i % M) / M) : (i % M) / M)); at.push(i / (n * M)); }
      return { frames, at, dur: F.cycle, cycle: 1 };
    }
    const mv = F.move || TAU, hold = F.hold || 0.5, rest = F.rest || 0.2, dur = 2 * mv + hold + rest;
    for (let i = 0; i <= GO; i++) {
      const s = i / GO, e = blossom(EY, s, s, s);
      frames.push(!via ? lerp(p[0], p[1], e) : e < 0.5 ? lerp(p[0], via, e * 2) : lerp(via, p[1], e * 2 - 1)); at.push(e);
    }
    return { frames, at, dur, mv, hold, glow: [0, mv / dur, (mv + hold / 2) / dur, (mv + hold) / dur, 1] };
  }
  // Which key positions are needed: drop every one that lies within tol of the straight line between its neighbours.
  // For outlines only the distance at right angles to the edge counts (norm): points may slide along an edge unseen.
  function keep(rows, at, tol, norm) {
    const out = [0, rows.length - 1];
    const split = (a, b) => {
      let worst = tol, w = -1;
      for (let i = a + 1; i < b; i++) { const t = (at[i] - at[a]) / (at[b] - at[a] || 1);
        const off = j => rows[a][j] + (rows[b][j] - rows[a][j]) * t - rows[i][j];
        for (let j = 0; j < rows[i].length; j += norm ? 2 : 1) { const d = Math.abs(norm ? off(j) * norm[i][j] + off(j + 1) * norm[i][j + 1] : off(j)); if (d > worst) { worst = d; w = i; } } }
      if (w > 0) { out.push(w); split(a, w); split(w, b); }
    };
    split(0, rows.length - 1);
    return out.sort((a, b) => a - b);
  }
  // keyTimes, easing and the order of the values for a set of key positions: there, hold, back, rest
  function timing(T, ks) {
    const n3 = v => String(Math.round(v * 1e3) / 1e3).replace(/^0\./, '.'), n2 = v => String(Math.round(v * 100) / 100).replace(/^0\./, '.'), end = ' dur="' + n2(T.dur) + 's" repeatCount="indefinite"';
    if (T.cycle) return { order: ks, attr: ' keyTimes="' + ks.map(i => n3(T.at[i])).join(';') + '"' + end };
    const x = ks.map(i => blossom(EX, i / GO, i / GO, i / GO) * T.mv), go = [], back = [];
    for (let i = 1; i < ks.length; i++) {
      const a = ks[i - 1] / GO, b = ks[i] / GO, part = (p, u, v) => { const lo = blossom(p, a, a, a), hi = blossom(p, b, b, b); return Math.max(0, Math.min(1, (blossom(p, a, u, v) - lo) / (hi - lo))); };
      const c = [part(EX, a, b), part(EY, a, b), part(EX, b, b), part(EY, b, b)];
      go.push(c.map(n2).join(' ')); back.unshift([1 - c[2], 1 - c[3], 1 - c[0], 1 - c[1]].map(n2).join(' '));
    }
    const rev = ks.slice().reverse(), t = x.concat(rev.map((k, i) => 2 * T.mv + T.hold - x[ks.length - 1 - i]), [T.dur]).map(v => n3(v / T.dur));
    return { order: ks.concat(rev, [0]), attr: ' calcMode="spline" keyTimes="' + t.join(';') + '" keySplines="' + go.concat(['0 0 1 1'], back, ['0 0 1 1']).join(';') + '"' + end };
  }

  /* svg(key)                 animated; with "reduce motion" on, the end position with a faint ghost of the start
   * svg(key, {pose: i})      one still position (used for review sheets)
   * svg(key, {still: 1})     the "reduce motion" picture */
  function svg(key, opts) {
    const F = FIGS[key];
    if (!F) return '';
    const o = opts || {}, one = o.pose !== undefined, still = !one && (o.still || reduced());
    const cam = camera(F.cam ? F.cam[0] : 18, F.cam ? F.cam[1] : 9), T = timeline(F), id = 'fg' + (++uid) + '-';
    const all = T.frames.map(p => frame(F, p, cam)), key0 = frame(F, ready(F).p[1], cam), ends = ready(F).p.map(p => frame(F, p, cam));
    const flat = p => [dot(p, cam.s), -dot(p, cam.n)];

    // boxes, floor and the size of the picture
    const quads = [];
    for (const b of F.box || []) {
      const [x0, x1, y0, y1, z0, z1] = b.b, sx = cam.v[0] >= 0 ? x1 : x0;
      const z = near([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], cam.v) + b.k;
      quads.push({ tone: 'side', z, p: [[sx, y0, z0], [sx, y1, z0], [sx, y1, z1], [sx, y0, z1]] }, { tone: 'front', z, p: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] }, { tone: 'top', z, p: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] });
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, gx0 = 1e9, gx1 = -1e9;
    const see = (p, m) => { x0 = Math.min(x0, p[0] - m); x1 = Math.max(x1, p[0] + m); y0 = Math.min(y0, p[1] - m); y1 = Math.max(y1, p[1] + m); };
    for (const f of all) for (const i of f.out) for (const l of i.d || [i.pts]) for (const p of l) { see(p, 1); gx0 = Math.min(gx0, p[0]); gx1 = Math.max(gx1, p[0]); }
    for (const q of quads) if (!F.crop) for (const p of q.p) see(flat(p), 1);
    for (const a of F.arrow || []) see(flat(a), 4);
    if (F.mat) for (const x of F.mat) for (const z of [-28, 28]) see(flat([x, -3, z]), 2);
    const mid = (gx0 + gx1) / 2, half = Math.max(44, (gx1 - gx0) / 2 + 8);
    y1 = Math.max(y1, half * 0.06 + (F.mat ? 24 * cam.flat : 6));
    const k = Math.min(198 / (x1 - x0), 182 / (y1 - y0), F.zoom || 1.5), ox = W / 2 - k * (x0 + x1) / 2, oy = Math.min(HT - 6 - k * y1, HT / 2 + 8 - k * (y0 + y1) / 2);
    const X = p => [Math.round((ox + k * p[0]) * 10), Math.round((oy + k * p[1]) * 10)];
    const R = v => Math.round(v * k * 10), r2 = v => Math.round(v * 100) / 100;

    // Shapes as numbers first (whole tenths), so they can be compared, then as text. An outline is a smooth closed curve that only
    // needs the points half-way between its corners ("t" works out the rest); corners are kept even so those are exact.
    const nums = it => (it.d || [it.pts]).map(l => l.map(p => (it.d ? [Math.round((ox + k * p[0]) * 5) * 2, Math.round((oy + k * p[1]) * 5) * 2] : X(p))).flat());
    const list = a => a.map((v, i) => (i && v >= 0 ? ' ' : '') + v).join('');
    const text = (it, ls) => ls.map(q => {
      const n = q.length / 2;
      if (!it.d) { const o = []; for (let i = 1; i < n; i++) o.push(q[2 * i] - q[2 * i - 2], q[2 * i + 1] - q[2 * i - 1]); return 'M' + list([q[0], q[1]]) + 'l' + list(o); }
      const m = i => [(q[2 * (i % n)] + q[2 * ((i + 1) % n)]) / 2, (q[2 * (i % n) + 1] + q[2 * ((i + 1) % n) + 1]) / 2], s0 = m(n - 1), a = m(0), o = [];
      let c = a;
      for (let i = 1; i < n; i++) { const b = m(i); o.push(b[0] - c[0], b[1] - c[1]); c = b; }
      return 'M' + list(s0) + 'q' + list([q[0] - s0[0], q[1] - s0[1], a[0] - s0[0], a[1] - s0[1]]) + 't' + list(o) + 'z';
    }).join('');
    const poly = pts => 'M' + pts.map(p => X(p).join(' ')).join('L');
    const TOL = 13;                                            // tenths of a unit: about a pixel on the screen, and only in passing
    const known = {}, when = ks => known[ks.join()] || (known[ks.join()] = timing(T, ks));
    const anim = (attr, rows, tol, say, norm) => { const w = when(keep(rows, T.at, tol, norm)); return '<animate attributeName="' + attr + '" values="' + w.order.map(say).join(';') + '"' + w.attr + '/>'; };
    const slide = mv => { const w = when(keep(mv, T.at, 10)); return '<animateTransform attributeName="transform" type="translate" values="' + w.order.map(i => list(mv[i])).join(';') + '"' + w.attr + '/>'; };
    const same = (a, b, tol) => a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) <= tol));

    // draw one set of frames: a single frame gives a still, several give an animation
    const scene = fs => {
      const items = [];
      key0.out.forEach((it, i) => {
        const g = f => f.out[i];
        if (fs.every(f => g(f).op === 0)) return;
        const sh = fs.map(f => nums(g(f))), rows = sh.map(q => q.flat()), mv = rows.map(q => [q[0] - rows[0][0], q[1] - rows[0][1]]);
        // does the part only slide along? then it moves as one piece with its neighbours instead of being drawn again and again
        const rigid = rows.every((q, f) => q.every((v, j) => Math.abs(v - rows[0][j] - mv[f][j % 2]) <= 5));
        if (rigid) for (const m of mv.map((_, f) => f)) { let x = 0, y = 0; const n = rows[m].length / 2; for (let j = 0; j < rows[m].length; j++) (j % 2 ? (y += rows[m][j] - rows[0][j]) : (x += rows[m][j] - rows[0][j])); mv[m] = [Math.round(x / n), Math.round(y / n)]; }
        const draw = style => {
          let kids = rigid ? '' : anim('d', rows, TOL, f => text(it, sh[f]), it.d ? fs.map(f => g(f).d.map(l => l.map((_, i) => [Math.cos(l.a0 + (i + 0.5) * 2 * Math.PI / l.length), Math.sin(l.a0 + (i + 0.5) * 2 * Math.PI / l.length)]).flat()).flat()) : null);
          let op = '';
          if (it.op !== undefined) { const o = fs.map(f => [g(f).op]); if (o.some(v => v[0] !== 1)) op = ' opacity="' + r2(o[0][0]) + '"'; if (!same(o, o.map(() => o[0]), 0.08)) kids += anim('opacity', o, 0.08, f => r2(o[f][0])); }
          return '<path style="' + style + '"' + op + ' d="' + text(it, sh[0]) + '"' + (kids ? '>' + kids + '</path>' : '/>');
        };
        let h;
        if (it.t === 'line') {
          const st = (c, w, x) => 'fill:none;stroke:' + c + ';stroke-width:' + R(w) + ';stroke-linejoin:round' + (x || '');
          h = (it.edge ? draw(st(col('--bg'), it.w + 2.2)) : '') + draw(st(col('--z5'), it.w, it.dim ? ';opacity:.55' : ''));
        } else if (it.tone === 'work') h = draw('fill:' + col('--accent') + ';stroke:none');
        else h = draw('fill:' + (it.tone === 'eye' ? col('--bg') : 'url(#' + id + it.tone + ')') + (it.line ? '' : ';stroke:none'));
        items.push({ z: it.z, h, mv: rigid ? mv : null, work: it.tone === 'work', db: it.db });
      });
      const still0 = fs.map(() => [0, 0]);
      for (const q of quads) items.push({ z: q.z, mv: still0, h: '<path d="' + poly(q.p.map(flat)) + 'z" style="fill:url(#' + id + q.tone + ');stroke:' + col('--bg') + ';stroke-width:6;stroke-linejoin:round"/>' });
      items.sort((a, b) => a.z - b.z);
      // neighbours that share a movement go in one group with one animation
      const wrap = (open, kids) => '<g' + open + '>' + kids + '</g>';
      let body = '', i = 0;
      while (i < items.length) {
        const a = items[i]; let j = i, h = '';
        while (j < items.length && (a.mv ? items[j].mv && same(items[j].mv, a.mv, 2) : !items[j].mv) && !!items[j].db === !!a.db) {
          let m = j, w = '';
          while (m < items.length && items[m].work && (a.mv ? items[m].mv && same(items[m].mv, a.mv, 2) : !items[m].mv)) w += items[m++].h;
          if (m > j) { h += fs.length > 1 && T.glow ? wrap('', '<animate attributeName="opacity" values=".6;1;.72;1;.6" keyTimes="' + T.glow.map(r2).join(';') + '" dur="' + r2(T.dur) + 's" repeatCount="indefinite"/>' + w) : wrap(' opacity="' + (fs.length > 1 ? 1 : fs[0].lit ? 1 : 0.6) + '"', w); j = m; } else h += items[j++].h;
        }
        body += a.db || (a.mv && !same(a.mv, still0, 2)) ? wrap(a.db ? ' class="db" style="stroke:inherit;stroke-width:inherit"' : '', (a.mv && !same(a.mv, still0, 2) ? slide(a.mv) : '') + h) : h;
        i = j;
      }
      let sh = '';
      fs[0].sh.forEach((s, i) => {
        if (fs.every(f => f.sh[i].op < 0.05)) return;
        const c = fs.map(f => X(f.sh[i].c)), mv = c.map(q => [q[0] - c[0][0], q[1] - c[0][1]]), o = fs.map(f => [f.sh[i].op]);
        const kids = (same(mv, still0, 8) ? '' : slide(mv)) + (same(o, o.map(() => o[0]), 0.06) ? '' : anim('opacity', o, 0.06, f => r2(o[f][0])));
        sh += '<ellipse fill="url(#' + id + 'sh)" cx="' + c[0][0] + '" cy="' + c[0][1] + '" rx="' + R(s.rx) + '" ry="' + R(s.ry) + '" opacity="' + r2(s.op) + '"' + (kids ? '>' + kids + '</ellipse>' : '/>');
      });
      return [sh, '<g style="stroke:' + col('--bg') + ';stroke-width:' + R(1.9) + ';stroke-linejoin:round;paint-order:stroke">' + body + '</g>'];     // the dark outline every part shares
    };

    // the floor: a mat for moves on the ground, a soft disc for standing ones
    let fl;
    const c0 = flat([0, 0, 0])[1];
    if (F.mat) {
      const a = F.mat, e = [[a[0], 0, -28], [a[1], 0, -28], [a[1], 0, 28], [a[0], 0, 28]], lo = [[a[0], 0, 28], [a[1], 0, 28], [a[1], -3, 28], [a[0], -3, 28]];
      fl = '<path d="' + poly(lo.map(flat)) + 'z" style="fill:' + col('--line') + ';opacity:.6"/><path d="' + poly(e.map(flat)) + 'z" style="fill:' + col('--line') + ';stroke:' + col('--line') + ';stroke-width:14;stroke-linejoin:round"/>';
    } else {
      const c = X([mid, c0]);
      fl = '<ellipse cx="' + c[0] + '" cy="' + c[1] + '" rx="' + R(half + 12) + '" ry="' + R((half + 12) * Math.max(0.1, cam.flat * 0.62)) + '" fill="url(#' + id + 'fl)"/>';
    }
    const end = one ? ends[Math.min(o.pose, ends.length - 1)] : still ? key0 : null;
    if (end && (still || o.pose > 0)) end.lit = 1;
    const main = scene(end ? [end] : all);
    let h = fl + main[0];
    if (still) h += '<g opacity=".26">' + scene([ends[0]])[1] + '</g>';
    h += main[1];
    if (F.arrow) {
      const q = F.arrow.map(p => X(flat(p))), b = q[q.length - 1], a = q[q.length - 2], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const tip = t => Math.round(b[0] - 95 * Math.cos(an + t)) + ' ' + Math.round(b[1] - 95 * Math.sin(an + t));
      const c = q.length === 3 ? 'M' + q[0].join(' ') + 'Q' + a.join(' ') + ' ' + b.join(' ') : 'M' + q[0].join(' ') + 'L' + b.join(' ');
      h += '<path d="' + c + 'M' + tip(0.6) + 'L' + b.join(' ') + 'L' + tip(-0.6) + '" style="fill:none;stroke:' + col('--z4') + ';stroke-width:36;stroke-linecap:round;stroke-linejoin:round"/>';
    }
    // only the shades this figure uses
    let defs = '<radialGradient id="' + id + 'sh"><stop offset="0" style="stop-color:' + col('--bg') + '"/><stop offset=".5" style="stop-color:' + col('--bg') + ';stop-opacity:.75"/><stop offset="1" style="stop-color:' + col('--bg') + ';stop-opacity:0"/></radialGradient>' +
      '<radialGradient id="' + id + 'fl"><stop offset=".3" style="stop-color:' + col('--line') + '"/><stop offset="1" style="stop-color:' + col('--line') + ';stop-opacity:0"/></radialGradient>';
    for (const n of Object.keys(TONES)) if (h.includes('#' + id + n + ')')) {
      const [a, b, s, e] = TONES[n];
      defs += '<linearGradient id="' + id + n + '" x1="0" x2="0" y1="' + r2(-s / (e - s)) + '" y2="' + r2((1 - s) / (e - s)) + '"><stop offset="0" style="stop-color:' + col(a) + '"/><stop offset="1" style="stop-color:' + col(b) + '"/></linearGradient>';
    }
    const label = (F.must || 'How the movement looks').replace(/[<>&"]/g, '');
    return '<svg class="fig" viewBox="0 0 ' + W * 10 + ' ' + HT * 10 + '" role="img" aria-label="' + label + '"><defs>' + defs + '</defs>' + h + '</svg>';
  }

  const FIG = { FIGS, svg, has: k => !!FIGS[k] };
  root.FIG = FIG;
  if (typeof module !== 'undefined' && module.exports) module.exports = FIG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
