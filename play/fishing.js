/* Great Outdoors Adventure: fishing.
   Equip the rod (Tab), face a river or lake and click (RT) to cast. Wait for the bobber to dip, click again to set the
   hook, then hold to reel. Watch the line tension: ease off when the fish runs or the line snaps. Catches go into your
   inventory (cook them at a fire) and the Field Journal. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
let T, api;
const FISH = {
  river: [['Rainbow Trout', 0.4, 2.8, 0.55], ['Brown Trout', 0.5, 3.5, 0.65], ['Smallmouth Bass', 0.4, 2.4, 0.7]],
  lake: [['Largemouth Bass', 0.6, 4.5, 0.7], ['Bluegill', 0.15, 0.6, 0.35], ['Channel Catfish', 1.2, 9, 0.85], ['Northern Pike', 1.5, 8, 0.9]],
  alpine: [['Arctic Char', 0.6, 4, 0.65], ['Lake Trout', 1.5, 10, 0.85], ['Cutthroat Trout', 0.4, 2.5, 0.55]],
};
// rare fish: mostly found where fish are rising (the rings and jumps on the water)
const RARE = { river: ['Steelhead', 2, 9, 0.95], lake: ['Muskellunge', 4, 18, 1], alpine: ['Golden Trout', 0.4, 2.4, 0.6] };
// points per fish (plus weight), and how each one looks: back, side, belly, accent colours; length:height; spots
const LOOK = {
  'Rainbow Trout': [22, '#4f6044', '#c4bca2', '#eee8dc', '#d4677a', 4.2, 1], 'Brown Trout': [24, '#5f4a28', '#c09a50', '#f0e2c0', '#8a3a24', 4.1, 1],
  'Smallmouth Bass': [25, '#4f4e28', '#9a8a4e', '#e8e0c0', '#3a3a1a', 3.3, 0], 'Largemouth Bass': [26, '#34502a', '#8fa15a', '#efeadb', '#26361a', 3.3, 0],
  'Bluegill': [12, '#2f4c4a', '#7f8a56', '#e8a040', '#2a3a40', 2.2, 0], 'Channel Catfish': [28, '#3e444c', '#858d96', '#e9e7e1', '#2a2e34', 4.6, 1],
  'Northern Pike': [32, '#34422a', '#6a8444', '#e8e6cc', '#d8dca8', 6, 1], 'Arctic Char': [30, '#34425a', '#8494a4', '#e8663a', '#f0d6a8', 4.2, 1],
  'Lake Trout': [30, '#3e443c', '#8c948a', '#eeeeea', '#d8dcd0', 4.4, 1], 'Cutthroat Trout': [24, '#525a38', '#bcae6e', '#e8d8b0', '#c83a2a', 4.2, 1],
  'Steelhead': [80, '#3e5466', '#c4ccd2', '#f2f2f0', '#c88a96', 4.4, 1], 'Muskellunge': [90, '#46542e', '#a4a46c', '#ece8d2', '#5a5a32', 6.2, 0],
  'Golden Trout': [85, '#5e6e32', '#e4b42c', '#e05030', '#d83a2a', 4, 1],
};
const STORE = 'goa-catch-log-v1';
let log = {};
try { log = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { log = {}; }
let streak = 0, hot = [], hotT = 0, shown = null, card = null;
const st = { phase: 'idle', hot: null, t: 0, bx: 0, bz: 0, by: 0, dist: 0, tension: 0, fish: null, pull: 0, surgeT: 0, sx: 0, sz: 0, sy: 0, fly: 0, session: 0 };
let rod = null, bobber = null, line = null, ui = null;

function rodModel() {
  T = window.THREE;
  const g = new T.Group(), cork = new T.MeshStandardMaterial({ color: '#b48b5e', roughness: 0.9 }), blank = new T.MeshStandardMaterial({ color: '#2c3b2e', roughness: 0.4, metalness: 0.2 }), reelM = new T.MeshStandardMaterial({ color: '#9aa1a5', metalness: 0.8, roughness: 0.3 });
  const h = new T.Mesh(new T.CylinderGeometry(0.016, 0.014, 0.32, 8).rotateX(Math.PI / 2).translate(0, 0, 0.12), cork); g.add(h);
  const b = new T.Mesh(new T.CylinderGeometry(0.004, 0.011, 1.9, 6).rotateX(Math.PI / 2).translate(0, 0, 1.2), blank); g.add(b);
  const r = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateZ(Math.PI / 2).translate(0, -0.04, 0.2), reelM); g.add(r);
  const tip = new T.Object3D(); tip.position.set(0, 0, 2.15); tip.name = 'rod-tip'; g.add(tip);
  g.rotation.x = -0.55; // rod held up
  g.userData = { muzzle: 2.15, tip }; rod = g; return g;
}
function ensureProps() {
  if (bobber) return;
  bobber = new T.Group();
  const top = new T.Mesh(new T.SphereGeometry(0.06, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: '#e0352b', roughness: 0.5 }));
  const bot = new T.Mesh(new T.SphereGeometry(0.06, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new T.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.5 }));
  bobber.add(top, bot); bobber.visible = false; api.scene.add(bobber);
  line = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), new T.LineBasicMaterial({ color: '#e8e4d8', transparent: true, opacity: 0.8 }));
  line.frustumCulled = false; line.visible = false; api.scene.add(line);
  ui = document.createElement('div'); ui.id = 'fish-ui';
  ui.innerHTML = '<b id="fish-title"></b><div id="fish-meter"><i id="fish-tension"></i><span></span></div><small id="fish-dist"></small>';
  document.body.append(ui);
}
function isWater(x, z) { return api.groundY(x, z) < api.WATER + 0.03; }
function waterKind(x, z) {
  if (api.snow?.() > 0.4 || Math.abs(x - (window.GOALocations?.list?.().find((p) => p.id === 'snowy-mountain')?.x ?? 1e9)) < 400 && Math.abs(z - (window.GOALocations?.list?.().find((p) => p.id === 'snowy-mountain')?.z ?? 1e9)) < 400) return 'alpine';
  const rv = window.GOALocations?.list?.().find((p) => p.id === 'river-valley');
  if (rv && Math.hypot(x - rv.x, z - rv.z) < 520) return 'river';
  return 'lake';
}
/** Where would a cast from here land? Scans ahead of the player for open water. */
function castTarget() {
  const p = window.GOAPlayer.position(), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  for (let d = 4; d <= 26; d += 1) { const x = p.x + fx * d, z = p.z + fz * d; if (isWater(x, z) && isWater(x + fx * 2, z + fz * 2)) return { x: x + fx * Math.min(6, 26 - d), z: z + fz * Math.min(6, 26 - d), d: d + Math.min(6, 26 - d) }; }
  return null;
}
function nearWater() { const p = window.GOAPlayer.position(); for (let a = 0; a < 8; a++) for (const d of [4, 9, 15]) if (isWater(p.x + Math.sin(a * 0.785) * d, p.z + Math.cos(a * 0.785) * d)) return true; return false; }

function use() {
  ensureProps();
  if (st.phase === 'idle') {
    const tgt = castTarget();
    if (!tgt) { api.toast(nearWater() ? 'Turn to face the water to cast' : 'Find a river or lake to fish'); return; }
    Object.assign(st, { phase: 'cast', fly: 0, bx: tgt.x, bz: tgt.z, by: api.WATER + 0.02, dist: tgt.d, tension: 0, fish: null });
    const tip = tipPos(); st.sx = tip.x; st.sy = tip.y; st.sz = tip.z;
    bobber.visible = line.visible = true; window.GOAPlayer.sound('reload', 0.6);
    return;
  }
  if (st.phase === 'wait') { reelIn('You reel in an empty line'); return; }
  if (st.phase === 'bite') { // set the hook
    const kind = waterKind(st.bx, st.bz), table = FISH[kind], rare = Math.random() < (st.hot ? 0.22 : 0.03);
    const pick = rare ? RARE[kind] : table[Math.floor(Math.random() * table.length)];
    const kg = +(pick[1] + Math.pow(Math.random(), st.hot ? 1.3 : 2.2) * (pick[2] - pick[1])).toFixed(2);
    st.fish = { name: pick[0], kg, power: pick[3] * (0.6 + kg / pick[2] * 0.6), kind, rare, hot: !!st.hot };
    st.phase = 'fight'; st.tension = 0.35; st.surgeT = 1; api.toast('Fish on! Hold to reel · let go when the line strains', 2.2); return;
  }
}
function reelIn(msg) { st.phase = 'idle'; bobber.visible = line.visible = false; ui?.classList.remove('on'); if (msg) api.toast(msg, 1.6); }
function tipPos() { const v = new T.Vector3(); (rod?.userData.tip || rod || bobber).getWorldPosition(v); return v; }

/** Called every frame while the rod is equipped: held = reel button down. */
function hold(held, dt) {
  if (!bobber || st.phase === 'idle') { ui?.classList.remove('on'); return; }
  const tip = tipPos(), t = performance.now() / 1000;
  if (st.phase === 'cast') {
    st.fly += dt / 0.9; const k = clamp(st.fly, 0, 1);
    bobber.position.set(st.sx + (st.bx - st.sx) * k, st.sy + (st.by - st.sy) * k + Math.sin(k * Math.PI) * (2 + st.dist * 0.15), st.sz + (st.bz - st.sz) * k);
    if (k >= 1) { st.phase = 'wait'; st.t = 3 + Math.random() * 10 * (api.P.tod === 'midday' ? 1.4 : 0.9); st.hot = hot.find((h) => Math.hypot(h.x - st.bx, h.z - st.bz) < 5.5) || null; if (st.hot) st.t *= 0.35; }
  } else if (st.phase === 'wait') {
    st.t -= dt; bobber.position.set(st.bx, st.by + Math.sin(t * 2.2) * 0.012, st.bz);
    if (st.t <= 0) { st.phase = 'bite'; st.t = 1.25; window.GOAPlayer.sound('click', 2); }
  } else if (st.phase === 'bite') {
    st.t -= dt; bobber.position.set(st.bx, st.by - 0.06 + Math.sin(t * 30) * 0.03, st.bz);
    if (st.t <= 0) { st.phase = 'wait'; st.t = 4 + Math.random() * 8; api.toast('It stole the bait · too slow on the hook', 1.6); }
  } else if (st.phase === 'fight') {
    const f = st.fish; st.surgeT -= dt;
    if (st.surgeT <= 0) { st.pull = Math.random() < f.power * 0.6 ? 0.7 + Math.random() * 0.5 : Math.random() * 0.35; st.surgeT = 0.6 + Math.random() * 1.4; }
    if (held) { st.dist -= (2.6 - st.pull * 1.6) * dt; st.tension += (0.25 + st.pull * f.power * 0.9) * dt; }
    else { st.dist += st.pull * 1.2 * dt; st.tension -= 0.55 * dt; }
    st.tension = clamp(st.tension, 0, 1.2); st.dist = Math.max(0, st.dist);
    // the fish swims about under the bobber
    const ang = t * 1.7; bobber.position.set(st.bx + Math.sin(ang) * 0.8 * st.pull, st.by - 0.05 * st.pull, st.bz + Math.cos(ang) * 0.8 * st.pull);
    const p = window.GOAPlayer.position(), dx = st.bx - p.x, dz = st.bz - p.z, d0 = Math.hypot(dx, dz);
    if (d0 > 0.1) { const k2 = Math.max(st.dist, 1.2) / d0; st.bx = p.x + dx * k2; st.bz = p.z + dz * k2; if (!isWater(st.bx, st.bz)) { st.by = api.groundY(st.bx, st.bz) + 0.06; } }
    if (st.tension >= 1) { streak = 0; reelIn(`Snap! The ${f.kg > 2 ? 'big one' : 'fish'} broke the line${f.rare ? ` · it was a ${f.name}!` : ''}`); return; }
    if (st.dist <= 1.3) { landed(f); return; }
    ui.classList.add('on'); $('fish-title').textContent = 'Fish on · hold to reel'; $('fish-tension').style.width = Math.min(100, st.tension * 100) + '%';
    $('fish-tension').style.background = st.tension > 0.8 ? '#e0644a' : st.tension > 0.55 ? '#e0b44a' : '#9cc46a';
    $('fish-dist').textContent = `${st.dist.toFixed(1)} m · ${held ? 'reeling' : 'line paying out'}`;
  }
  line.geometry.setFromPoints([tip, bobber.position.clone().add(new T.Vector3(0, 0.05, 0))]);
}
function landed(f) {
  reelIn(null);
  window.GOAPlayer.inv.food.rawFish++;
  const e = log[f.name] || (log[f.name] = { count: 0, best: 0 }); e.count++; const record = f.kg > e.best; e.best = Math.max(e.best, f.kg);
  try { localStorage.setItem(STORE, JSON.stringify(log)); } catch (err) { /* no storage */ }
  st.session++; streak++;
  const look = LOOK[f.name] || [20], mult = 1 + Math.min(streak - 1, 5) * 0.1;
  const pts = Math.round((look[0] + f.kg * 18) * mult + (record && e.count > 1 ? 50 : 0));
  window.GOAScore?.add('fishing', pts, `${f.rare ? 'Rare ' : ''}${f.name} · ${f.kg} kg${mult > 1 ? ` · streak ×${mult.toFixed(1)}` : ''}`, { big: f.rare || record });
  showCatch(f, pts, record && e.count > 1, mult);
  if (f.hot) hot = hot.filter((h) => h !== st.hot); st.hot = null;
  window.GOAModes?.onCatch?.(f, st.session); window.GOAWildlife?.refresh?.(); window.GOAPlayer.hud();
}
// ------------------------------------------------------------------ fish you can see: rising fish, jumps, your catch
function fishMesh(name, kg) {
  const L = LOOK[name] || LOOK['Rainbow Trout'], len = 0.22 + Math.cbrt(Math.max(0.1, kg)) * 0.3, ratio = L[5];
  const g = new T.Group(), body = new T.SphereGeometry(1, 18, 12), pos = body.attributes.position, col = [];
  const cB = new T.Color(L[1]), cS = new T.Color(L[2]), cU = new T.Color(L[3]), cA = new T.Color(L[4]), c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const zt = z < 0 ? 1 + z * 0.78 : 1 - z * z * 0.28; // tapers to a narrow tail, rounds at the head
    pos.setXYZ(i, x * 0.16 * zt, y * 0.5 * zt * (L[0] < 15 ? 1.25 : 1), z * ratio * 0.5);
    const v = (y + 1) / 2; // belly 0 .. back 1
    if (v > 0.68) c.copy(cS).lerp(cB, (v - 0.68) / 0.32); else if (v > 0.38) c.copy(cU).lerp(cS, (v - 0.38) / 0.3); else c.copy(cU);
    if (Math.abs(v - 0.55) < 0.06 && /Rainbow|Steelhead|Golden/.test(name)) c.lerp(cA, 0.7); // the lateral band
    if (L[6] && v > 0.45 && Math.sin(x * 40 + z * 23) * Math.sin(y * 31 + z * 17) > 0.78) c.lerp(cA.clone().multiplyScalar(0.45), 0.7); // spots
    col.push(c.r, c.g, c.b);
  }
  body.setAttribute('color', new T.Float32BufferAttribute(col, 3)); body.computeVertexNormals();
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.18 });
  g.add(new T.Mesh(body, skin));
  const finM = new T.MeshStandardMaterial({ color: cB.clone().lerp(cS, 0.4), roughness: 0.7, side: T.DoubleSide, transparent: true, opacity: 0.92 });
  const H = 0.5 * (L[0] < 15 ? 1.25 : 1), zl = ratio * 0.5;
  const tail = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, -zl * 0.92), new T.Vector3(0, H * 0.9, -zl * 1.32), new T.Vector3(0, 0.05, -zl * 1.18), new T.Vector3(0, -H * 0.9, -zl * 1.32)]);
  tail.setIndex([0, 1, 2, 0, 2, 3]); tail.computeVertexNormals(); g.add(new T.Mesh(tail, finM));
  const dors = new T.BufferGeometry().setFromPoints([new T.Vector3(0, H * 0.92, zl * 0.25), new T.Vector3(0, H * 1.45, -zl * 0.05), new T.Vector3(0, H * 0.8, -zl * 0.3)]);
  dors.setIndex([0, 1, 2]); dors.computeVertexNormals(); g.add(new T.Mesh(dors, finM));
  const eyeM = new T.MeshStandardMaterial({ color: '#0d0d0d', roughness: 0.2 });
  for (const sx of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(0.035, 8, 6), eyeM); e.position.set(sx * 0.1, H * 0.25, zl * 0.78); g.add(e); }
  g.scale.setScalar(len / (ratio * 0.5 * 2.3)); g.userData.len = len;
  return g;
}
// rising fish: rings spread on the water near you, and now and then a fish jumps. Cast within a few metres of them:
// bites come faster, fish run bigger and rare fish turn up.
const rings = [];
function ring(x, z, big) {
  let r = rings.find((q) => q.t >= 1);
  if (!r) { if (rings.length > 14) return; const m = new T.Mesh(new T.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#eef4f2', transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 2; api.scene.add(m); r = { m, t: 1 }; rings.push(r); }
  r.t = 0; r.big = big; r.m.position.set(x, api.WATER + 0.035, z); r.m.visible = true;
}
function placeHot(p) {
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2, d = 9 + Math.random() * 26, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
    if (isWater(x, z) && isWater(x + 2.5, z) && isWater(x - 2.5, z) && isWater(x, z + 2.5) && isWater(x, z - 2.5)) return { x, z, age: 0, ringT: Math.random(), jumpT: 3 + Math.random() * 6 };
  }
  return null;
}
function frame(dt) {
  if (!api || !T) return;
  const Pl = window.GOAPlayer, foot = !!Pl?.onFoot?.();
  hotT -= dt;
  if (foot && hotT <= 0) {
    hotT = 1.2; const p = Pl.position();
    hot = hot.filter((h) => h.age < 150 && Math.hypot(h.x - p.x, h.z - p.z) < 75);
    if (hot.length < 3 && nearWater()) { const h = placeHot(p); if (h) hot.push(h); }
  }
  if (!foot) hot.length = 0;
  for (const h of hot) {
    h.age += dt; h.ringT -= dt; h.jumpT -= dt;
    if (h.ringT <= 0) { ring(h.x + (Math.random() - 0.5) * 1.2, h.z + (Math.random() - 0.5) * 1.2, false); h.ringT = 0.9 + Math.random() * 1.6; }
    if (h.jumpT <= 0 && !h.jump) { const kind = waterKind(h.x, h.z), t = FISH[kind]; h.jump = { m: fishMesh(t[Math.floor(Math.random() * t.length)][0], 0.6 + Math.random()), t: 0, a: Math.random() * 6.28 }; api.scene.add(h.jump.m); ring(h.x, h.z, true); }
    if (h.jump) {
      const j = h.jump; j.t += dt / 0.75; const k = Math.min(1, j.t), dx = Math.sin(j.a), dz = Math.cos(j.a);
      j.m.position.set(h.x + dx * (k - 0.5) * 1.4, api.WATER - 0.1 + Math.sin(k * Math.PI) * 0.9, h.z + dz * (k - 0.5) * 1.4);
      j.m.rotation.set(-Math.cos(k * Math.PI) * 1.1, j.a, Math.sin(k * 9) * 0.2);
      if (k >= 1) { ring(j.m.position.x, j.m.position.z, true); api.scene.remove(j.m); h.jump = null; h.jumpT = 4 + Math.random() * 8; }
    }
  }
  for (const r of rings) {
    if (r.t >= 1) { r.m.visible = false; continue; }
    r.t = Math.min(1, r.t + dt / (r.big ? 1.6 : 2.2)); const s = 0.2 + r.t * (r.big ? 1.6 : 1.1);
    r.m.scale.set(s, 1, s); r.m.material.opacity = (1 - r.t) * (r.big ? 0.75 : 0.5);
  }
  // your catch hangs from the line for a moment
  if (shown) {
    shown.t += dt; const tip = tipPos(), L = shown.m.userData.len;
    shown.m.position.set(tip.x, tip.y - 0.25 - L * 0.5, tip.z);
    shown.m.rotation.set(Math.PI / 2 - 0.1, shown.t * 0.8, Math.sin(shown.t * 14) * 0.35 * Math.max(0, 1 - shown.t / 2));
    if (shown.t > 3.2 || window.GOAPlayer.current?.() !== 'rod') { api.scene.remove(shown.m); shown = null; }
  }
}
function showCatch(f, pts, best, mult) {
  if (shown) api.scene.remove(shown.m);
  shown = { m: fishMesh(f.name, f.kg), t: 0 }; api.scene.add(shown.m);
  if (!card) {
    card = document.createElement('div'); card.id = 'catch-card'; document.body.append(card);
    const css = document.createElement('style');
    css.textContent = `#catch-card{position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:35;min-width:220px;max-width:86vw;padding:12px 18px;border-radius:12px;background:rgba(20,30,26,.88);border:1px solid #f2eee655;color:#f2eee6;text-align:center;font:600 13px/1.35 Barlow,system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .3s}
    #catch-card.on{opacity:1}#catch-card b{display:block;font-size:20px;letter-spacing:.02em}#catch-card em{font-style:normal;color:#ffd88a;font-weight:800;font-size:16px}
    #catch-card i{font-style:normal;display:inline-block;margin:4px 3px 0;padding:2px 8px;border-radius:9px;background:#efc565;color:#1e2226;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
    body.cardboard #catch-card{display:none}`;
    document.head.append(css);
  }
  card.innerHTML = `<b></b>${f.kg} kg · <em>+${pts}</em><div>${f.rare ? '<i>Rare</i>' : ''}${best ? '<i>Personal best</i>' : ''}${f.hot ? '<i>Rising fish</i>' : ''}${mult > 1 ? `<i>Streak ×${mult.toFixed(1)}</i>` : ''}</div>`;
  card.querySelector('b').textContent = f.name;
  card.classList.add('on'); clearTimeout(card.t); card.t = setTimeout(() => card.classList.remove('on'), 3200);
}
function status() { return st.phase === 'idle' ? `${window.GOAPlayer.inv.food.rawFish} fish in creel` : st.phase === 'fight' ? 'Fish on!' : st.phase === 'bite' ? 'Bite! Click to hook' : 'Waiting for a bite…'; }
function journalSection() {
  const names = Object.keys(log); if (!names.length) return null;
  const s = document.createElement('section'); s.className = 'journal-section';
  s.innerHTML = '<h3>Catch log</h3>' + names.map((n) => `<p><b>${n}</b> · ${log[n].count} caught · best ${log[n].best} kg</p>`).join('');
  return s;
}
function init(hooks) { api = hooks; T = window.THREE; (window.GOAJournalSections = window.GOAJournalSections || []).push(journalSection); }
window.GOAFishing = { init, use, hold, frame, fishMesh, hotspots: () => hot, rodModel, status, log: () => log, isWater, waterKind, cancel: () => bobber && reelIn(null), debugBite() { if (st.phase === 'wait' || st.phase === 'cast') { bobber.position.set(st.bx, st.by, st.bz); st.phase = 'bite'; st.t = 1.25; use(); } }, session: () => st.session, reset() { st.session = 0; } };
})();
