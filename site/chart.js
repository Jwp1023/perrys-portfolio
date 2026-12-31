// Interactive share price chart: hover for a day's price, drag to measure a move.
// rows: [{d:'YYYY-MM-DD', c:number}], events: [{date,title,kind:'pitch'|'catalyst'|'exit',note}]
const fmt = {
  date: (s, o = {month: 'short', day: 'numeric', year: 'numeric'}) => new Date(s + 'T12:00').toLocaleDateString('en-US', o),
  usd: n => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}),
  pct: n => { const a = Math.abs(n * 100).toFixed(1); return (a === '0.0' ? '' : n < 0 ? '−' : '+') + a + '%'; },
};
// Straight lines from one point to the next, like Yahoo Finance: every bend is a real daily close, nothing is smoothed.
const straight = pts => 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L');
const el = (tag, attrs = {}, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
// First trading day on or after a date (last row if none).
const rowAt = (rows, date) => { const i = rows.findIndex(r => r.d >= date); return i < 0 ? rows.length - 1 : i; };

// The part of a price history a range button stands for. Changes are measured from the first row returned:
// five trading days back, the last close of the year before, or the first close on or after the same date earlier.
const RANGES = [['5D', '5 days'], ['1M', '1 month'], ['6M', '6 months'], ['YTD', 'Year to date'], ['1Y', '1 year'], ['5Y', '5 years']];
function span(rows, key) {
  if (key === '5D') return rows.slice(-6);
  const s = new Date(rows.at(-1).d + 'T12:00'), day = s.getDate();
  if (key === 'YTD') s.setMonth(0, 1); else { s.setMonth(s.getMonth() - {'1M': 1, '6M': 6, '1Y': 12, '5Y': 60}[key]); if (s.getDate() !== day) s.setDate(0); }
  const iso = `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
  return rows.slice(Math.max(0, rows.findIndex(r => r.d >= iso) - (key === 'YTD' ? 1 : 0)));
}

function priceChart({svg, tip, read, rows, events, target, bench, since}) {
  let view = span(rows, '1Y'), W = 0, H = 0, hover = null, sel = null, dragging = false, showTarget = true, showBench = !!bench, x, y, over, fresh = true;
  const M = {t: 26, r: 58, b: 30, l: 6};
  const change = (a, b) => { const v = view[b].c - view[a].c; return {v, p: v / view[a].c}; };
  // The benchmark is scaled to start where the stock starts, so both lines share one axis and gaps are gaps in return.
  const level = i => bench.at[view[i].d] / bench.at[view[0].d] * view[0].c, benchMove = (a, b) => bench.at[view[b].d] / bench.at[view[a].d] - 1;
  const moveText = m => `${m.v < 0 ? '−' : '+'}${fmt.usd(Math.abs(m.v))} (${fmt.pct(m.p)})`;

  function draw() {
    W = svg.clientWidth; H = svg.clientHeight; if (!W) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren();
    const vals = view.map(r => r.c); if (showTarget) vals.push(target); if (showBench) vals.push(...view.map((r, i) => level(i)));
    let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * .08 || 1; lo -= pad; hi += pad;
    x = i => M.l + i / (view.length - 1) * (W - M.l - M.r);
    y = v => M.t + (hi - v) / (hi - lo) * (H - M.t - M.b);
    const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(s => s * mag >= raw) * mag;
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) {
      svg.append(el('line', {x1: M.l, x2: W - M.r, y1: y(v), y2: y(v), stroke: 'var(--line)'}),
        el('text', {x: W - M.r + 9, y: y(v) + 4}, '$' + (step < 1 ? v.toFixed(2) : Math.round(v))));
    }
    const n = Math.max(2, Math.min(6, view.length, Math.floor(W / 130))), short = view.length < 200;
    for (let k = 0; k < n; k++) {
      const i = Math.round((k + .5) / n * (view.length - 1));
      svg.append(el('text', {x: x(i), y: H - 8, 'text-anchor': 'middle'}, fmt.date(view[i].d, short ? {month: 'short', day: 'numeric'} : {month: 'short', year: 'numeric'})));
    }
    if (showTarget) svg.append(el('line', {x1: M.l, x2: W - M.r, y1: y(target), y2: y(target), stroke: 'var(--mute)', 'stroke-dasharray': '2 5', 'stroke-linecap': 'round'}));
    const base = H - M.b, line = straight(view.map((r, i) => [x(i), y(r.c)]));
    const defs = el('defs'), g = el('linearGradient', {id: 'under', x1: 0, x2: 0, y1: 0, y2: 1});
    g.append(el('stop', {offset: 0, 'stop-color': 'var(--c1)', 'stop-opacity': .2}), el('stop', {offset: 1, 'stop-color': 'var(--c1)', 'stop-opacity': 0}));
    defs.append(g);
    const still = fresh ? '' : 'still';
    svg.append(defs, el('path', {d: `${line}L${x(view.length - 1)} ${base}L${x(0)} ${base}Z`, fill: 'url(#under)', class: still || 'fade'}),
      el('path', {d: line, fill: 'none', stroke: 'var(--c1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(fresh && {pathLength: 1}), class: still || 'draw'}));
    if (showBench) { const e = view.length - 1; svg.append(el('path', {d: straight(view.map((r, i) => [x(i), y(level(i))])), fill: 'none', stroke: 'var(--c2)', 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: still || 'fade'}), el('text', {x: x(e) - 4, y: y(level(e)) - 9, 'text-anchor': 'end', style: 'fill:var(--ink);font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:4px'}, bench.name)); }
    for (const e of marks()) {
      const big = e.kind !== 'catalyst', cx = x(e.i), cy = y(view[e.i].c), d = el('g', {class: still || 'fade'});
      d.append(el('circle', {cx, cy, r: big ? 6.5 : 4.5, fill: big ? 'var(--ink)' : 'var(--card)', stroke: big ? 'var(--card)' : 'var(--c1)', 'stroke-width': 2}));
      if (big) d.append(el('text', {x: cx, y: cy + (e.kind === 'exit' ? 26 : -16), 'text-anchor': cx < 60 ? 'start' : cx > W - 110 ? 'end' : 'middle', style: 'fill:var(--ink);font-weight:600;font-size:14px;paint-order:stroke;stroke:var(--card);stroke-width:5px;stroke-linejoin:round'}, e.kind === 'pitch' ? 'Pitched' : 'Exit'));
      svg.append(d);
    }
    if (showTarget) svg.append(el('text', {x: M.l + 2, y: y(target) - 8, class: 'halo'}, 'Target ' + fmt.usd(target)));
    fresh = false;
    svg.append(over = el('g')); track();
  }
  // Only this layer changes as the pointer moves, so tracking stays smooth.
  function track() {
    if (!over) return; over.replaceChildren(); const base = H - M.b;
    if (sel && sel[0] !== sel[1]) {
      const [a, b] = [...sel].sort((p, q) => p - q), down = change(a, b).v < 0, c = down ? 'var(--down)' : 'var(--up)';
      const part = straight(view.slice(a, b + 1).map((r, i) => [x(a + i), y(r.c)]));
      over.append(el('path', {d: `${part}L${x(b)} ${base}L${x(a)} ${base}Z`, fill: down ? 'var(--downbg)' : 'var(--upbg)'}), el('path', {d: part, fill: 'none', stroke: c, 'stroke-width': 2.5, 'stroke-linejoin': 'round'}));
      for (const i of [a, b]) over.append(el('line', {x1: x(i), x2: x(i), y1: y(view[i].c), y2: base, stroke: c}), el('circle', {cx: x(i), cy: y(view[i].c), r: 5, fill: c, stroke: 'var(--card)', 'stroke-width': 2}));
    } else if (hover != null) over.append(el('line', {x1: x(hover), x2: x(hover), y1: M.t, y2: base, stroke: 'var(--line)', 'stroke-width': 1.5}),
      el('circle', {cx: x(hover), cy: y(view[hover].c), r: 11, fill: 'var(--c1)', opacity: .16}), el('circle', {cx: x(hover), cy: y(view[hover].c), r: 5, fill: 'var(--c1)', stroke: 'var(--card)', 'stroke-width': 2}));
    if (showBench && hover != null) over.append(el('circle', {cx: x(hover), cy: y(level(hover)), r: 4, fill: 'var(--c2)', stroke: 'var(--card)', 'stroke-width': 2}));
    label();
  }
  const marks = () => events.filter(e => e.date >= view[0].d && e.date <= view.at(-1).d).map(e => ({...e, i: rowAt(view, e.date)}));

  function line(parent, tag, text, cls) { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; parent.append(n); return n; }
  function label() {
    const picked = sel && sel[0] !== sel[1] ? [...sel].sort((p, q) => p - q) : null;
    const [a, b] = picked || [0, view.length - 1], m = change(a, b);
    read.replaceChildren();
    line(read, 'b', fmt.usd(view[b].c)); read.append(' ');
    line(read, 'span', moveText(m), m.v < 0 ? 'down' : 'up'); if (showBench) line(read, 'span', `${bench.name} ${fmt.pct(benchMove(a, b))}`, 'mute vs'); if (since) { const s = line(read, 'span', since.label + ' ', 'since'); line(s, 'b', fmt.pct(since.ret), since.ret < 0 ? 'down' : 'up'); } read.append(document.createElement('br'));
    line(read, 'span', `${fmt.date(view[a].d)} to ${fmt.date(view[b].d)}`, 'mute');
    tip.hidden = hover == null && !picked; if (tip.hidden) return;
    tip.replaceChildren();
    const at = hover ?? picked[1];
    if (picked && (dragging || hover == null)) { line(tip, 'b', moveText(m)); tip.append(`${fmt.date(view[a].d)}, ${fmt.usd(view[a].c)} to ${fmt.date(view[b].d)}, ${fmt.usd(view[b].c)}`); if (showBench) line(tip, 'em', `${bench.name} ${fmt.pct(benchMove(a, b))}`); }
    else {
      line(tip, 'b', fmt.usd(view[at].c)); tip.append(fmt.date(view[at].d, {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'}));
      if (showBench) line(tip, 'em', `${bench.name} ${fmt.usd(bench.at[view[at].d])}`);
      const near = marks().filter(e => Math.abs(x(e.i) - x(at)) < 9).sort((p, q) => Math.abs(p.i - at) - Math.abs(q.i - at))[0];
      if (near) line(tip, 'em', `${near.title}, ${fmt.date(near.date)}`);
    }
    const w = tip.offsetWidth, px = x(at);
    tip.style.transform = 'translateX(' + Math.max(0, Math.min(W - w, px + 14 + w > W - M.r ? px - w - 14 : px + 14)) + 'px)';
  }
  const index = e => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(view.length - 1, Math.round((e.clientX - r.left - M.l) / (W - M.l - M.r) * (view.length - 1)))); };
  svg.onpointerdown = e => { if (e.button) return; svg.classList.add('ptr'); dragging = true; hover = index(e); sel = [hover, hover]; svg.setPointerCapture(e.pointerId); track(); };
  svg.onpointermove = e => { hover = index(e); if (dragging) sel[1] = hover; track(); };
  svg.onpointerup = () => { dragging = false; if (sel && sel[0] === sel[1]) sel = null; track(); };
  svg.onpointercancel = () => { dragging = false; hover = sel = null; track(); };
  svg.onpointerleave = () => { if (!dragging) { hover = null; track(); } };
  svg.onkeydown = e => {
    svg.classList.remove('ptr');
    if (e.key === 'Escape') { sel = hover = null; return track(); }
    const d = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (!d) return; e.preventDefault();
    const from = hover ?? view.length - 1; hover = Math.max(0, Math.min(view.length - 1, from + d * (e.altKey ? 20 : 1)));
    if (e.shiftKey) { sel = [sel ? sel[0] : from, hover]; dragging = true; track(); dragging = false; } else { sel = null; track(); }
  };
  svg.onblur = () => { hover = null; track(); };
  const sizer = new ResizeObserver(draw); sizer.observe(svg);
  return {
    range(key) { view = span(rows, key); sel = hover = null; fresh = true; draw(); },
    target(on) { showTarget = on; draw(); },
    bench(on) { showBench = on; draw(); },
    stop() { sizer.disconnect(); },
  };
}
