/* Great Outdoors Adventure: adventure points.
   Points for good shots, clean harvests, fish landed and time spent at camp. The total and its rank show at the top of
   the screen, each award pops up under the crosshair, and the Field Journal keeps a breakdown with your best trip.
   Totals are kept in this browser. Other modules call GOAScore.add(category, points, label). */
(() => {
'use strict';
const KEY = 'goa-score-v1';
const CATS = { shooting: 'Shooting', hunting: 'Hunting', fishing: 'Fishing', camping: 'Camping' };
const RANKS = [[0, 'Greenhorn'], [400, 'Day Hiker'], [1200, 'Woodsman'], [3000, 'Tracker'], [7000, 'Outfitter'], [14000, 'Guide'], [28000, 'Legend of the Valley']];
let data = { total: 0, best: 0, cats: {}, counts: {} };
try { data = Object.assign(data, JSON.parse(localStorage.getItem(KEY) || '{}') || {}); } catch (e) { /* fresh start */ }
const trip = { total: 0, cats: {}, once: new Set() };
let saveT = 0, chip = null, pops = null;

const rankOf = (pts) => { let r = RANKS[0]; for (const k of RANKS) if (pts >= k[0]) r = k; return r; };
const nextRank = (pts) => RANKS.find((k) => k[0] > pts) || null;
const fmt = (n) => Math.round(n).toLocaleString('en-US');
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode */ } }, 400); }

function build() {
  const css = document.createElement('style');
  css.textContent = `
  #score-chip{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:34;display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:16px;border:1px solid #f2eee655;background:rgba(20,26,30,.62);color:#f2eee6;font:700 13px/1 Barlow,system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;backdrop-filter:blur(4px)}
  #score-chip small{font-weight:600;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#efc565}
  #score-chip.bump{animation:scoreBump .35s ease-out}
  @keyframes scoreBump{0%{transform:translateX(-50%) scale(1.18)}100%{transform:translateX(-50%) scale(1)}}
  #score-pops{position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:33;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:4px}
  #score-pops b{font:800 16px/1.1 Barlow,system-ui,sans-serif;color:#ffd88a;text-shadow:0 2px 6px #000a;letter-spacing:.03em;animation:scorePop 2.2s ease-out forwards;white-space:nowrap}
  #score-pops b.big{font-size:20px;color:#fff1b8}
  #score-pops b span{font-weight:600;font-size:12px;color:#f2eee6;margin-left:6px}
  @keyframes scorePop{0%{opacity:0;transform:translateY(10px)}12%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-26px)}}
  body.cardboard #score-chip,body.cardboard #score-pops,body.xr-active #score-chip{display:none}
  #score-chip[hidden]{display:none}
  .score-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:8px 0}
  .score-grid div{background:rgba(255,255,255,.06);border-radius:8px;padding:8px}
  .score-grid b{display:block;font-size:18px}`;
  document.head.append(css);
  chip = document.createElement('button'); chip.id = 'score-chip'; chip.type = 'button'; chip.setAttribute('aria-label', 'Adventure points: open the Field Journal');
  chip.onclick = () => window.GOAWildlife?.open?.(true);
  pops = document.createElement('div'); pops.id = 'score-pops'; pops.setAttribute('aria-live', 'polite');
  document.body.append(chip, pops);
  render(); chip.hidden = true;
  setInterval(() => { if (chip) chip.hidden = !window.GOAGame?.S?.started; }, 500);
  (window.GOAJournalSections = window.GOAJournalSections || []).unshift(section);
}
function render() {
  if (!chip) return;
  const r = rankOf(data.total);
  chip.innerHTML = `★ ${fmt(trip.total)} <small>${r[1]}</small>`;
  chip.title = `This trip ${fmt(trip.total)} · all-time ${fmt(data.total)} points`;
}
function pop(text, pts, big) {
  if (!pops) return;
  const b = document.createElement('b'); if (big) b.className = 'big';
  b.innerHTML = `+${fmt(pts)}<span></span>`; b.querySelector('span').textContent = text;
  pops.append(b); while (pops.children.length > 4) pops.firstChild.remove();
  setTimeout(() => b.remove(), 2300);
}

/** Award points. cat: shooting | hunting | fishing | camping. Returns the points given. */
function add(cat, pts, label, opts = {}) {
  pts = Math.max(0, Math.round(pts)); if (!pts) return 0;
  const before = rankOf(data.total);
  trip.total += pts; trip.cats[cat] = (trip.cats[cat] || 0) + pts;
  data.total += pts; data.cats[cat] = (data.cats[cat] || 0) + pts; data.counts[cat] = (data.counts[cat] || 0) + 1;
  data.best = Math.max(data.best || 0, trip.total);
  save(); render(); pop(label, pts, opts.big || pts >= 150);
  chip?.classList.remove('bump'); void chip?.offsetWidth; chip?.classList.add('bump');
  const after = rankOf(data.total);
  if (after !== before) setTimeout(() => window.GOAToast?.(`New rank · ${after[1]}!`, 3), 900);
  return pts;
}
/** Award once per key this trip (setting up camp in the same spot twice pays once). */
function once(key, cat, pts, label) { if (trip.once.has(key)) return 0; trip.once.add(key); return add(cat, pts, label); }

function section() {
  const s = document.createElement('section'); s.className = 'journal-section';
  const r = rankOf(data.total), n = nextRank(data.total);
  s.innerHTML = `<h3>Adventure points</h3>
    <p>This trip <b>${fmt(trip.total)}</b> · best trip ${fmt(data.best || 0)} · all-time <b>${fmt(data.total)}</b> · rank <b>${r[1]}</b>${n ? ` (${fmt(n[0] - data.total)} to ${n[1]})` : ''}</p>
    <div class="score-grid">${Object.entries(CATS).map(([k, v]) => `<div>${v}<b>${fmt(data.cats[k] || 0)}</b><small>${fmt(trip.cats[k] || 0)} this trip</small></div>`).join('')}</div>
    <p class="journal-note">Shooting: hits, vital and long shots, clean one-shot harvests. Hunting: tagging (bigger animals pay more). Fishing: every fish by weight, rare fish, personal bests and catch streaks. Camping: setting up camp, cooking, eating and resting.</p>`;
  return s;
}

window.GOAScore = { add, once, total: () => data.total, trip: () => trip.total, rank: () => rankOf(data.total)[1], cats: () => ({ ...data.cats }) };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
