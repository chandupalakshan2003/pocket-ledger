/* Charts. Each function returns an HTML/SVG string. Sizes that depend on data use data-* hooks (applied by fx()) or SVG attributes,
   so the page can run under a strict Content-Security-Policy with no inline styles. */
import { esc, fmt, compact, D, day0 } from './core.js';

const dateName = t => new Date(t).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
const sel = (v, r = 1) => +v.toFixed(r);

/* Progress ring, 0..1 */
export function ring(p, size = 76, stroke = 8, cls = '') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.min(1, Math.max(0, p || 0)), m = size / 2;
  return '<svg class="ring ' + cls + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle class="rk" cx="' + m + '" cy="' + m + '" r="' + r + '" stroke-width="' + stroke + '" fill="none"/>' +
    (v > 0 ? '<circle class="rg" cx="' + m + '" cy="' + m + '" r="' + r + '" stroke-width="' + stroke + '" fill="none" stroke-linecap="round" stroke-dasharray="' + sel(c * v, 2) + ' ' + sel(c, 2) + '" transform="rotate(-90 ' + m + ' ' + m + ')"/>' : '') + '</svg>';
}

/* One bar per day of the period. The dashed line is the daily amount that would exactly use up the month's funds. */
export function strip(pd, selI) {
  const { days, plan } = pd, top = Math.max(...days.map(d => d.out), 0), mx = Math.max(plan * 1.35, plan > 0 ? Math.min(top, plan * 3) : top, 1);
  return '<div class="strip" role="group" aria-label="Spending by day">' + (plan > 0 ? '<span class="pl" data-b="' + sel(plan / mx * 100) + '"></span>' : '') +
    days.map(d => '<button type="button" class="sb' + (d.today ? ' today' : '') + (d.future ? ' future' : '') + (plan > 0 && d.out > plan ? ' over' : '') + (d.i === selI ? ' sel' : '') + '" data-act="stripDay" data-a="' + d.i + '" aria-label="' + esc(dateName(d.d)) + ': ' + esc(fmt(d.out)) + '"><i data-h="' + (d.future ? 0 : d.out > 0 ? Math.min(100, Math.max(sel(d.out / mx * 100), 4)) : 0) + '"></i></button>').join('') + '</div>';
}

/* Donut. rows: [{v,color}] */
export function donut(rows, total) {
  let off = 0; const gap = rows.length > 1 ? .8 : 0;
  const segs = rows.map(r => { const l = r.v / total * 100, s = '<circle class="sg" cx="60" cy="60" r="44" pathLength="100" fill="none" stroke-width="15" stroke="' + r.color + '" stroke-dasharray="' + Math.max(sel(l - gap, 2), .2) + ' 100" stroke-dashoffset="' + sel(-off, 2) + '"/>'; off += l; return s; }).join('');
  return '<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Spending by category"><circle cx="60" cy="60" r="44" fill="none" stroke-width="15" class="dt"/><g transform="rotate(-90 60 60)">' + segs + '</g></svg>';
}

/* Income vs spent per month. */
export function flowBars(ms, selI) {
  const W = 320, H = 118, L = 30, n = ms.length, gw = (W - L) / n, bw = Math.min(15, gw / 2 - 3), mx = Math.max(...ms.flatMap(m => [m.inc, m.out]), 1);
  let s = '<svg viewBox="0 0 ' + W + ' ' + (H + 22) + '" class="chart" role="img" aria-label="Income and spending by month">';
  [0, .5, 1].forEach(g => { const y = H - g * (H - 8); s += '<line class="gl" x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (L - 5) + '" y="' + (y + 3.5) + '" text-anchor="end">' + (g ? compact(mx * g) : '0') + '</text>'; });
  ms.forEach((m, i) => {
    const cx = L + gw * i + gw / 2, h1 = m.inc / mx * (H - 8), h2 = m.out / mx * (H - 8);
    s += '<g data-act="flowSel" data-a="' + i + '" class="fg' + (i === selI ? ' sel' : '') + '"><rect class="hit" x="' + (cx - gw / 2) + '" y="0" width="' + gw + '" height="' + (H + 22) + '"/>' +
      '<rect class="bi" x="' + sel(cx - bw - 1, 1) + '" y="' + sel(H - h1, 1) + '" width="' + bw + '" height="' + Math.max(sel(h1, 1), m.inc > 0 ? 1.5 : 0) + '" rx="3"/>' +
      '<rect class="bo" x="' + sel(cx + 1, 1) + '" y="' + sel(H - h2, 1) + '" width="' + bw + '" height="' + Math.max(sel(h2, 1), m.out > 0 ? 1.5 : 0) + '" rx="3"/>' +
      '<text class="ax" x="' + cx + '" y="' + (H + 15) + '" text-anchor="middle">' + esc(m.label) + '</text></g>';
  });
  return s + '</svg>';
}

/* Cumulative spending against last period, with a forecast to the end of this one. */
export function pace({ cur, prev, total, budget, forecast, a, b }) {
  const W = 320, H = 124, L = 34, R = 6, T = 8, B = 18, pw = W - L - R, ph = H - T - B;
  const mx = Math.max(cur[cur.length - 1] || 0, prev[prev.length - 1] || 0, forecast || 0, budget || 0, 1) * 1.06;
  const X = i => L + (total <= 1 ? 0 : i / (total - 1)) * pw, Y = v => T + ph - v / mx * ph;
  const path = (arr, from = 0) => arr.map((v, i) => (i ? 'L' : 'M') + sel(X(i + from), 1) + ' ' + sel(Y(v), 1)).join('');
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Cumulative spending this month compared with last month">';
  [0, .5, 1].forEach(g => { const y = T + ph - g * ph * (1 / 1.06); s += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + sel(y, 1) + '" y2="' + sel(y, 1) + '"/><text class="ax" x="' + (L - 5) + '" y="' + sel(y + 3.5, 1) + '" text-anchor="end">' + (g ? compact(mx / 1.06 * g) : '0') + '</text>'; });
  if (budget > 0) s += '<line class="bl" x1="' + L + '" x2="' + (W - R) + '" y1="' + sel(Y(budget), 1) + '" y2="' + sel(Y(budget), 1) + '"/>';
  if (prev.length) s += '<path class="pv" d="' + path(prev) + '"/>';
  if (cur.length) {
    const last = cur.length - 1;
    s += '<path class="ar" d="' + path(cur) + 'L' + sel(X(last), 1) + ' ' + sel(Y(0), 1) + 'L' + L + ' ' + sel(Y(0), 1) + 'Z"/><path class="cu" d="' + path(cur) + '"/>';
    if (forecast != null && last < total - 1) s += '<path class="fc" d="M' + sel(X(last), 1) + ' ' + sel(Y(cur[last]), 1) + 'L' + sel(X(total - 1), 1) + ' ' + sel(Y(forecast), 1) + '"/><circle class="fe" cx="' + sel(X(total - 1), 1) + '" cy="' + sel(Y(forecast), 1) + '" r="3.2"/>';
    s += '<circle class="cd" cx="' + sel(X(last), 1) + '" cy="' + sel(Y(cur[last]), 1) + '" r="4"/>';
  }
  s += '<text class="ax" x="' + L + '" y="' + (H - 3) + '">' + esc(a) + '</text><text class="ax" x="' + (W - R) + '" y="' + (H - 3) + '" text-anchor="end">' + esc(b) + '</text></svg>';
  return s;
}

export function weekdayBars(wd) {
  const mx = Math.max(...wd.map(x => x.avg), 1), top = wd.reduce((m, x) => x.avg > m.avg ? x : m, wd[0]);
  return '<div class="wd" role="img" aria-label="Average spending by weekday">' + wd.map(x => '<div class="' + (x.i === top.i && x.avg > 0 ? 'top' : '') + '"><i data-h="' + Math.max(sel(x.avg / mx * 100), x.avg > 0 ? 4 : 0) + '"></i><span>' + x.label + '</span></div>').join('') + '</div>';
}

/* Calendar heat map for one period, Monday first. */
export function heat(pd) {
  const { days, plan } = pd, first = new Date(days[0].d).getDay(), lead = (first + 6) % 7;
  const vals = days.filter(d => !d.future && d.out > 0).map(d => d.out).sort((a, b) => a - b);
  const q = p => vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 0;
  const t1 = plan > 0 ? plan * .5 : q(.25), t2 = plan > 0 ? plan : q(.5), t3 = plan > 0 ? plan * 1.5 : q(.8);
  const lvl = d => d.future ? -1 : d.out <= 0 ? 0 : d.out < t1 ? 1 : d.out < t2 ? 2 : d.out < t3 ? 3 : 4;
  return '<div class="heat" role="group" aria-label="Spending calendar">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(l => '<b>' + l + '</b>').join('') +
    Array.from({ length: lead }, () => '<span></span>').join('') +
    days.map(d => { const l = lvl(d); return '<button type="button" class="hc ' + (l < 0 ? 'f' : 'h' + l) + (d.today ? ' today' : '') + '" data-act="heatDay" data-a="' + d.i + '" aria-label="' + esc(dateName(d.d)) + ': ' + esc(fmt(d.out)) + '">' + new Date(d.d).getDate() + '</button>'; }).join('') + '</div>';
}

export function spark(pts) {
  if (pts.length < 2) return '';
  const W = 320, H = 86, P = 6, vs = pts.map(p => p.v), mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
  const X = i => P + i / (pts.length - 1) * (W - 2 * P), Y = v => P + (1 - (v - mn) / rg) * (H - 2 * P - 12);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + sel(X(i), 1) + ' ' + sel(Y(p.v), 1)).join('');
  const last = pts[pts.length - 1];
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Balance trend"><path class="ar" d="' + line + 'L' + sel(X(pts.length - 1), 1) + ' ' + (H - 12) + 'L' + P + ' ' + (H - 12) + 'Z"/><path class="cu" d="' + line + '"/><circle class="cd" cx="' + sel(X(pts.length - 1), 1) + '" cy="' + sel(Y(last.v), 1) + '" r="4"/>' +
    '<text class="ax" x="' + P + '" y="' + (H - 1) + '">' + esc(new Date(pts[0].d).toLocaleDateString('en', { day: 'numeric', month: 'short' })) + '</text><text class="ax" x="' + (W - P) + '" y="' + (H - 1) + '" text-anchor="end">Today</text></svg>';
}

/* Guilloché rosette: the fine curve work that banknotes use. Built from a few overlapping hypotrochoids. */
let rosetteCache = '';
export function rosette() {
  if (rosetteCache) return rosetteCache;
  const curves = [[8, 3, 5.2, 1], [8, 3, 4.1, .9], [11, 4, 6.4, .8], [11, 4, 3.8, .7]];
  const mk = (R, r, d, k) => {
    const turns = r / gcd(R, r) , steps = 520 * turns, pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps * Math.PI * 2 * turns, x = (R - r) * Math.cos(t) + d * Math.cos((R - r) / r * t), y = (R - r) * Math.sin(t) - d * Math.sin((R - r) / r * t);
      pts.push(sel(x * 10 * k, 1) + ' ' + sel(y * 10 * k, 1));
    }
    return 'M' + pts.join('L') + 'Z';
  };
  rosetteCache = '<svg class="rosette" viewBox="-150 -150 300 300" aria-hidden="true">' + curves.map(c => '<path d="' + mk(...c) + '"/>').join('') + '</svg>';
  return rosetteCache;
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
/* Parallel wave lines, the other banknote motif. */
export function waves(w = 360, h = 150) {
  let s = '<svg class="waves" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">';
  for (let k = 0; k < 14; k++) {
    let d = ''; const y0 = 12 + k * 9;
    for (let x = 0; x <= w; x += 6) d += (x ? 'L' : 'M') + x + ' ' + sel(y0 + Math.sin(x / 38 + k * .35) * 5 + Math.sin(x / 15) * 1.6, 1);
    s += '<path d="' + d + '"/>';
  }
  return s + '</svg>';
}
