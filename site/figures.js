// The write-up's figures. Each one is drawn from the data in the pitch file, and answers the pointer:
// hover or tap for the values, arrow keys when focused. "Numbers" shows the data, "PNG" the picture to save.
const color = k => `var(--c${k})`;
const num = (v, f = '') => {
  if (v == null) return '';
  const [pre, post, d = 0] = {usdM: ['$', 'M'], usdM1: ['$', 'M', 1], usd: ['$', '', 2], one: ['', '', 1], x1: ['', 'x', 1], bps: ['', ' bps'], mo: ['', ' months'], mm: ['', 'M', 1], usd1: ['$', '', 1], usd0: ['$', ''], usdB: ['$', 'B', 1], usdBn: ['$', 'B'], pct2: ['', '%', 2],  pct1: ['', '%', 1], pct: ['', '%'], pct0: ['', '%'], ms: ['', ' ms'], int: ['', ''], mw: ['', ' MW']}[f] || ['', ''];
  const a = Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
  return (v < 0 ? '−' : '') + pre + a + post;
};
const html = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const ticks = (lo, hi, n) => { const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * mag >= raw) * mag, o = []; for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) o.push(+v.toFixed(6)); return o; };

function figure(spec, extra) {
  const root = html('figure', 'fig fig-' + spec.type), plot = html('div', 'plot'), tip = html('div', 'tip'), foot = html('figcaption', 'src');
  root.append(html('h4', '', spec.title)); if (spec.sub) root.append(html('p', 'sub', spec.sub));
  if (spec.legend) { const l = html('p', 'legend'); for (const [name, c, kind] of spec.legend) { const s = html('span'), i = html('i', kind || ''); i.style.background = c; s.append(i, name); l.append(s); } root.append(l); }
  tip.hidden = true; plot.append(tip); root.append(plot, foot);
  // tip lines: first is bold, the rest plain; a [name, value, color] line gets a colour key.
  const show = (lines, x) => {
    tip.replaceChildren(); lines.filter(Boolean).forEach((l, i) => {
      if (Array.isArray(l)) { const r = html('span', 'kv'), k = html('i'); k.style.background = l[2] || 'none'; r.append(k, html('span', '', l[0]), html('b', '', l[1])); tip.append(r); }
      else tip.append(html(i ? 'span' : 'b', i ? 'ln' : '', l));
    });
    tip.hidden = false; const w = tip.offsetWidth, W = plot.clientWidth;
    tip.style.transform = `translateX(${Math.max(0, Math.min(W - w, x + 14 + w > W ? x - w - 14 : x + 14))}px)`;
  };
  const hide = () => { tip.hidden = true; };
  let table, stop = () => {};
  if (spec.type === 'heat') table = heat(plot, spec, show, hide);
  else {
    const svg = el('svg', {tabindex: 0, role: 'img', 'aria-label': `${spec.title}. Use the arrow keys to read values, or the Numbers button for a table.`}); plot.prepend(svg);
    const api = {svg, spec, show, hide, extra}, kind = {map, box, bars, hbars, scatter, lines, pie}[spec.type];
    // Every chart returns its hover stops; the same list drives the pointer, the arrow keys and the table.
    let at = -1, stops = [];
    const draw = () => { const W = svg.clientWidth, H = svg.clientHeight; if (!W) return; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren(); hide(); stops = kind(api, W, H) || []; at = -1; };
    const go = i => { stops[at]?.off?.(); at = i; if (i < 0) return hide(); stops[i].on?.(); show(stops[i].tip, stops[i].x); };
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), i = stops.findIndex(s => s.hit(e.clientX - r.left, e.clientY - r.top)); if (i !== at) go(i); });
    svg.addEventListener('pointerdown', e => { svg.classList.add('ptr'); const r = svg.getBoundingClientRect(); go(stops.findIndex(s => s.hit(e.clientX - r.left, e.clientY - r.top))); });
    svg.addEventListener('pointerleave', () => go(-1)); svg.addEventListener('blur', () => go(-1));
    svg.addEventListener('keydown', e => { svg.classList.remove('ptr'); const d = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (d && stops.length) { e.preventDefault(); go(Math.max(0, Math.min(stops.length - 1, at + d * (e.shiftKey ? 10 : 1)))); } if (e.key === 'Escape') go(-1); });
    const ro = new ResizeObserver(draw); ro.observe(svg); stop = () => ro.disconnect();
    table = spec.table;
  }
  if (spec.note) foot.append(html('span', '', spec.note));
  const tools = html('span', 'tools'); foot.append(tools);
  const swap = (name, make) => {
    const b = html('button', '', name); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); let node;
    b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; foot.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', 'false')); root.querySelectorAll('.alt').forEach(n => n.hidden = true);
      if (on) { node ??= root.insertBefore(make(), foot); node.hidden = false; b.setAttribute('aria-pressed', 'true'); } plot.hidden = on; const lg = root.querySelector('.legend'); if (lg) lg.hidden = on; };
    tools.append(b);
  };
  if (table) swap('Numbers', () => { const d = html('div', 'alt scroll'), t = html('table'); table.forEach((r, i) => { const tr = html('tr'); r.forEach(c => tr.append(html(i ? 'td' : 'th', '', c))); t.append(tr); }); d.append(t); return d; });
  if (spec.png) swap('PNG', () => { const d = html('div', 'alt'), i = html('img'); i.src = spec.png; i.alt = spec.title; d.append(i); return d; });
  return {root, stop};
}

const label = (svg, x, y, text, anchor = 'middle', cls = '') => { const t = el('text', {x, y, 'text-anchor': anchor, class: cls}, text); svg.append(t); return t; };
function yaxis(svg, lo, hi, W, H, M, f, n = 5) {
  const y = v => M.t + (hi - v) / (hi - lo) * (H - M.t - M.b);
  for (const v of ticks(lo, hi, n)) { svg.append(el('line', {x1: M.l, x2: W - M.r, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--mute)' : 'var(--line)'})); label(svg, M.l - 8, y(v) + 4, num(v, f === 'ms' || f === 'mw' || !f ? (v % 1 ? 'one' : '') : f).replace(/\.0+(?=[x%]?$)/, ''), 'end'); }
  return y;
}
// Bar with a rounded data end and a square foot.
const bar = (x, y, w, h, fill, down) => { const r = Math.min(3, h, w / 2); if (down) return el('path', {d: `M${x} ${y}V${y + h - r}Q${x} ${y + h} ${x + r} ${y + h}H${x + w - r}Q${x + w} ${y + h} ${x + w} ${y + h - r}V${y}Z`, fill}); return el('path', {d: `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`, fill}); };
const lift = nodes => ({on: () => nodes.forEach(n => n.classList.add('hot')), off: () => nodes.forEach(n => n.classList.remove('hot'))});

function map({svg, spec, extra}, W, H) {
  const k = Math.min(W / 975, H / 610), g = el('g', {transform: `translate(${(W - 975 * k) / 2} ${(H - 610 * k) / 2}) scale(${k})`}), stops = []; svg.append(g);
  for (const s of extra.states) g.append(el('path', {d: s.d, fill: 'var(--land)', stroke: 'var(--card)', 'stroke-width': 1 / k, 'stroke-linejoin': 'round'}));
  for (const s of spec.sites) {
    const shape = extra.states.find(q => q.n === s.state), n = el('path', {d: shape.d, fill: s.color, stroke: 'var(--card)', 'stroke-width': 1 / k, 'stroke-linejoin': 'round'}); g.append(n);
    const b = n.getBBox(), q = k => k, x0 = (W - 975 * k) / 2, y0 = (H - 610 * k) / 2;
    stops.push({x: x0 + (b.x + b.width) * k, tip: s.tip ? [s.state, ...s.tip] : [s.state, `${s.n}, opened in ${s.year}`], ...lift([n]),
      hit: (x, y) => { const p = svg.createSVGPoint(); p.x = (x - x0) / k; p.y = (y - y0) / k; return n.isPointInFill(p); }});
  }
  return stops;
}
function box({svg, spec}, W, H) {
  const M = {l: 46, r: 8, t: 10, b: 30}, y = yaxis(svg, spec.lo, spec.hi, W, H, M, 'usd', 6), slot = (W - M.l - M.r) / spec.items.length, bw = Math.min(74, slot * .5);
  return spec.items.map((b, i) => {
    const cx = M.l + slot * (i + .5), g = el('g'); svg.append(g);
    for (const [a, z] of [[b.min, b.q1], [b.q3, b.max]]) g.append(el('line', {x1: cx, x2: cx, y1: y(a), y2: y(z), stroke: color(1), 'stroke-width': 1.5}));
    for (const v of [b.min, b.max]) g.append(el('line', {x1: cx - bw * .25, x2: cx + bw * .25, y1: y(v), y2: y(v), stroke: color(1), 'stroke-width': 1.5}));
    g.append(el('rect', {x: cx - bw / 2, y: y(b.q3), width: bw, height: y(b.q1) - y(b.q3), fill: color(1)}), el('line', {x1: cx - bw / 2, x2: cx + bw / 2, y1: y(b.med), y2: y(b.med), stroke: 'var(--card)', 'stroke-width': 2}));
    for (const v of b.out || []) g.append(el('circle', {cx, cy: y(v), r: 4, fill: color(1)}));
    g.append(el('circle', {cx, cy: y(b.docn), r: 7, fill: color(2), stroke: 'var(--card)', 'stroke-width': 2}));
    label(svg, cx, H - 8, W < 380 ? b.name.split(' ').pop() : b.name);
    return {x: cx + bw / 2, hit: x => Math.abs(x - cx) < slot / 2, ...lift([g]), tip: [b.name, ['DigitalOcean', '$' + b.docn.toFixed(2), color(2)], ['Competitor median', '$' + b.med.toFixed(2), color(1)], ['Middle half', `$${b.q1.toFixed(2)} to $${b.q3.toFixed(2)}`], b.out && ['Outliers', b.out.map(v => '$' + v.toFixed(2)).join(', ')], `${b.n} competitor prices, per GPU-hour`]};
  });
}
// Grouped bars. A series with kind "tick" is drawn as a marker over the bars; "from" floats a bar for bridges.
function bars({svg, spec}, W, H) {
  const M = {l: 46, r: 4, t: 22, b: 30}, max = spec.hi ?? Math.max(...spec.series.flatMap(s => s.v.filter(v => v != null))) * 1.04, lo = spec.lo || 0, y = yaxis(svg, lo, max, W, H, M, spec.fmt?.startsWith('usdM') || spec.fmt?.startsWith('usdB') || spec.fmt === 'mo' || spec.fmt === 'mm' ? '' : spec.fmt, 5);
  if (lo < 0) svg.append(el('line', {x1: M.l, x2: W - M.r, y1: y(0), y2: y(0), stroke: 'var(--ink)'}));
  const rule = () => { if (!spec.rule) return; const ry = y(spec.rule.v); svg.append(el('line', {x1: M.l, x2: W - M.r, y1: ry, y2: ry, stroke: color(2), 'stroke-width': 2, 'stroke-dasharray': '6 4'})); if (spec.rule.label) label(svg, spec.rule.right ? W - M.r : M.l + 6, ry - 7, spec.rule.label, spec.rule.right ? 'end' : 'start', 'n halo'); };
  const solid = spec.series.filter(s => s.kind !== 'tick'), n = spec.x.length, slot = (W - M.l - M.r) / n, gap = 2, bw = Math.min(56, (slot * .72 - gap * (solid.length - 1)) / solid.length), every = Math.ceil(Math.min(52, Math.max(...spec.x.map((n, i) => (spec.short?.[i] || n).length)) * 8 + 8) / slot);
  const out = spec.x.map((name, i) => {
    const cx = M.l + slot * (i + .5), made = [], total = bw * solid.length + gap * (solid.length - 1);
    solid.forEach((s, k) => {
      const v = s.v[i]; if (v == null) return; const from = spec.from?.[i] || 0, x = cx - total / 2 + k * (bw + gap), top = Math.max(from, from + v), low = Math.min(from, from + v), node = bar(x, y(top), bw, y(low) - y(top), spec.colors?.[i] || s.color, v < 0);
      if (s.est && i >= s.est) node.setAttribute('fill', 'var(--e1)'); svg.append(node); made.push(node);
      const tick = spec.series.find(q => q.kind === 'tick')?.v[i], under = y(low) + 16, tk = tick == null ? -99 : y(tick);
      if (spec.values) label(svg, x + bw / 2, v < 0 && !spec.from ? (tk > y(low) - 2 && tk < under + 5 ? tk + 18 : under) : y(top) - 7, spec.labels?.[i] ?? num(v, {usdM1: 'one', usdB: 'one', usd: 'usd', usd1: 'usd1', usd0: 'usd0', x1: 'x1', mm: 'one', one: 'one', pct: 'pct', pct1: 'pct1', pct2: 'pct2'}[spec.fmt] || ''), 'middle', 'n');
    });
    for (const s of spec.series.filter(s => s.kind === 'tick')) if (s.v[i] != null) { const t = el('line', {x1: cx - total / 2 - 3, x2: cx + total / 2 + 3, y1: y(s.v[i]), y2: y(s.v[i]), stroke: s.color, 'stroke-width': 3, 'stroke-linecap': 'round'}); svg.append(t); made.push(t); }
    if (i < n - 1 && spec.from) { const lv = y(spec.level[i]); svg.append(el('line', {x1: cx + total / 2, x2: cx + slot - total / 2, y1: lv, y2: lv, stroke: 'var(--mute)', 'stroke-dasharray': '2 3'})); }
    if ((n - 1 - i) % every === 0) label(svg, cx > W - 26 ? W : cx, H - 8, spec.short?.[i] && spec.x.some(q => q.length * 7 > slot) ? spec.short[i] : name, cx > W - 26 ? 'end' : 'middle');
    return {x: cx + total / 2, hit: x => Math.abs(x - cx) <= slot / 2, ...lift(made), tip: [name, ...spec.series.filter(s => s.v[i] != null).map(s => [s.est && i < s.est ? 'Actual' : s.name, num(s.v[i], spec.fmt), spec.colors?.[i] || (s.est && i >= s.est ? 'var(--e1)' : s.color)]), spec.notes?.[i]]};
  });
  rule(); return out;
}
// Bars laid on their side, for long names. A row may carry its own colour.
function hbars({svg, spec}, W, H) {
  const tag = q => W < 400 ? q.short || q.name : q.name, l = Math.min(W * .52, Math.max(...spec.items.map(q => tag(q).length)) * 7.4 + 12), r = spec.items.some(q => q.v >= 1e4) ? 72 : 62, max = Math.max(...spec.items.map(q => q.v)), row = (H - 8) / spec.items.length, h = Math.min(26, row * .68);
  return spec.items.map((q, i) => {
    const cy = 4 + row * (i + .5), w = Math.max(3, q.v / max * (W - l - r)), n = el('path', {d: `M${l} ${cy - h / 2}H${l + w - 3}Q${l + w} ${cy - h / 2} ${l + w} ${cy - h / 2 + 3}V${cy + h / 2 - 3}Q${l + w} ${cy + h / 2} ${l + w - 3} ${cy + h / 2}H${l}Z`, fill: q.color}); svg.append(n);
    label(svg, l - 10, cy + 5, tag(q), 'end'); label(svg, l + w + 7, cy + 5, num(q.v, spec.fmt === 'bps' ? '' : spec.fmt), 'start', 'n');
    return {x: l + w * .5, hit: (x, y) => Math.abs(y - cy) <= row / 2, ...lift([n]), tip: [q.name, [q.kind, num(q.v, spec.fmt), q.color], q.note]};
  });
}
// Dots on two axes. Open dots mark the second kind, a diamond the subject; "same" draws the line where both axes agree.
function scatter({svg, spec}, W, H) {
  const M = {l: 46, r: 14, t: 12, b: 48}, [x0, x1] = spec.xr, [y0, y1] = spec.yr, y = yaxis(svg, y0, y1, W, H, M, 'pct', 5), x = v => M.l + (v - x0) / (x1 - x0) * (W - M.l - M.r);
  for (const v of ticks(x0, x1, W < 420 ? 4 : 6)) label(svg, x(v), H - 28, v + '%'); label(svg, (M.l + W - M.r) / 2, H - 6, spec.xl);
  const a = Math.max(x0, y0), b = Math.min(x1, y1); svg.append(el('line', {x1: x(a), y1: y(a), x2: x(b), y2: y(b), stroke: 'var(--mute)', 'stroke-dasharray': '2 4'})); label(svg, x(b) - 14, y(b) + 12, spec.same, 'end');
  return spec.items.map(q => {
    const cx = x(q.x), cy = y(q.y), n = q.me ? el('path', {d: `M${cx} ${cy - 10}L${cx + 10} ${cy}L${cx} ${cy + 10}L${cx - 10} ${cy}Z`, fill: color(2), stroke: 'var(--card)', 'stroke-width': 2}) : el('circle', {cx, cy, r: 6, fill: q.open ? 'var(--card)' : color(1), stroke: q.open ? color(1) : 'var(--card)', 'stroke-width': 2}); svg.append(n);
    if (q.label) label(svg, cx, cy + (q.below ? 24 : -14), q.label, cx > W * .8 ? 'end' : 'middle', 'n');
    return {x: cx, hit: (px, py) => Math.hypot(px - cx, py - cy) < 11, ...lift([n]), tip: [q.name, ['Old bond yield', num(q.x, 'pct1'), ''], ['New coupon', q.y + '%', '']]};
  });
}
// Lines on one axis, named at their ends. x is a list of labels; marks are dots on the first series.
function lines({svg, spec}, W, H) {
  const all = spec.series.flatMap(s => s.v.filter(v => v != null)), pad = (Math.max(...all) - Math.min(...all)) * .06, names = spec.series.map(s => spec.ends ? `${s.name} ${num(s.v.at(-1), spec.fmt)}` : s.name);
  const M = {l: 48, r: Math.min(W * .4, Math.max(...names.map(n => n.length)) * 8.2 + 18), t: 14, b: 30}, n = spec.x.length, y = yaxis(svg, spec.lo ?? Math.min(...all) - pad, spec.hi ?? Math.max(...all) + pad, W, H, M, spec.fmt, 8), x = i => M.l + i / (n - 1) * (W - M.l - M.r);
  const want = Math.max(2, Math.min(n, Math.floor((W - M.l - M.r) / 78)));
  if (n <= 12) for (let i = 0; i < n; i += Math.ceil(n / want)) label(svg, x(i), H - 8, spec.x[i]);
  else { const c = Math.min(6, want); for (let k = 0; k < c; k++) { const i = Math.round((k + .5) / c * (n - 1)); label(svg, x(i), H - 8, spec.dates ? fmt.date(spec.x[i], spec.xf || {month: 'short'}) : spec.x[i]); } }
  [...spec.series].reverse().forEach(s => { const pts = s.v.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean); svg.append(el('path', {d: straight(pts), fill: 'none', stroke: s.color, 'stroke-width': s === spec.series[0] ? 2.5 : 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'})); });
  let prev = -99; spec.series.map((s, k) => ({s, name: names[k], ey: y(s.v.at(-1))})).sort((a, b) => a.ey - b.ey).forEach(q => { const ly = Math.max(q.ey, prev + 18); prev = ly; svg.append(el('circle', {cx: x(n - 1), cy: q.ey, r: 3.5, fill: q.s.color})); label(svg, x(n - 1) + 10, ly + 4, q.name, 'start', 'n'); });
  for (const m of spec.marks || []) { const cx = x(m.i), cy = y(spec.series[m.s || 0].v[m.i]); svg.append(el('circle', {cx, cy, r: 6, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2})); label(svg, cx, cy + (m.above ? -14 : 26), m.label, cx > W * .6 ? 'end' : cx < 90 ? 'start' : 'middle', 'n halo'); }
  const over = el('g'); svg.append(over);
  return spec.x.map((name, i) => ({x: x(i), hit: px => Math.round((Math.max(M.l, Math.min(W - M.r, px)) - M.l) / (W - M.l - M.r) * (n - 1)) === i,
    on: () => { over.append(el('line', {x1: x(i), x2: x(i), y1: M.t, y2: H - M.b, stroke: 'var(--mute)', opacity: .5})); for (const s of spec.series) if (s.v[i] != null) over.append(el('circle', {cx: x(i), cy: y(s.v[i]), r: 4.5, fill: s.color, stroke: 'var(--card)', 'stroke-width': 2})); }, off: () => over.replaceChildren(),
    tip: [spec.dates ? fmt.date(name) : name, ...spec.series.filter(s => s.v[i] != null).map(s => [s.name, (s.raw ? fmt.usd(s.raw[i]) + '  ' : '') + num(s.v[i], spec.fmt), s.color]), spec.notes?.[i]]}));
}
function pie({svg, spec}, W, H) {
  const R = Math.min(W, H) / 2 - 8, cx = W / 2, cy = H / 2, sum = spec.items.reduce((s, q) => s + q.v, 0); let a = 0;
  return spec.items.map(q => {
    const b = a + q.v / sum * 2 * Math.PI, p = (t, r) => [cx + r * Math.sin(t), cy - r * Math.cos(t)], [x0, y0] = p(a, R), [x1, y1] = p(b, R), mid = (a + b) / 2, from = a, small = q.v < 6;
    const n = el('path', {d: `M${cx} ${cy}L${x0} ${y0}A${R} ${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x1} ${y1}Z`, fill: q.color, stroke: 'var(--card)', 'stroke-width': 2, 'stroke-linejoin': 'round'}); svg.append(n);
    const [lx, ly] = p(mid, small ? R + 16 : R * .62), t = label(svg, lx, ly + 5, q.v + '%', 'middle', 'n big'); if (!small) t.style.fill = q.text; a = b;
    return {x: lx, tip: spec.of ? [q.name, `${q.v}% ${spec.of}`] : [`${q.v}% of revenue`, q.name + ' customers'], ...lift([n]), hit: (x, y) => { const d = Math.hypot(x - cx, y - cy); let t = Math.atan2(x - cx, cy - y); if (t < 0) t += 2 * Math.PI; return d <= R && t >= from && t < b; }};
  });
}
function heat(plot, spec, show, hide) {
  const money = v => '$' + (spec.cents ? v.toFixed(2) : v);
  const d = html('div', 'scroll'), t = html('table', 'heat'), hr = html('tr'); hr.append(html('th', '', spec.eps ? 'EPS' : 'EBITDA')); spec.cols.forEach((c, j) => hr.append(html('th', j === spec.col ? 'pick' : '', (spec.eps ? +c.toFixed(1) : c % .5 && c % .1 > .01 && c % .1 < .09 ? c.toFixed(2) : c.toFixed(1)) + 'x'))); t.append(hr);
  spec.rows.forEach((r, i) => { const tr = html('tr'); tr.append(html('th', i === spec.row ? 'pick' : '', num(r, spec.eps ? 'usd' : 'usdM')));
    spec.cells[i].forEach((v, j) => { const c = html('td', (v < spec.price ? 'below' : 'above') + (i === spec.row && j === spec.col ? ' target' : ''), money(v)); c.tabIndex = 0;
      const on = () => { const p = (v / spec.price - 1) * 100; show([`${money(v)} a share`, `${num(r, spec.eps ? 'usd' : 'usdM')} of ${spec.year || 'FY27'} ${spec.eps ? 'EPS' : 'EBITDA'} at ${spec.cols[j]}x`, `${Math.abs(p).toFixed(0)}% ${p < 0 ? 'below' : 'above'} ${fmt.usd(spec.price)}`], c.offsetLeft + c.offsetWidth / 2); plot.querySelector('.tip').style.top = c.offsetTop + c.offsetHeight + 6 + 'px'; };
      c.onpointerenter = c.onfocus = on; c.onpointerleave = c.onblur = hide; tr.append(c); }); t.append(tr); });
  d.append(t); plot.prepend(d); return null;
}
