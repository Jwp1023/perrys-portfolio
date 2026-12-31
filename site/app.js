{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const get = async (f, kind) => { const r = await fetch(f); if (!r.ok) throw Error(`${f}: ${r.status}`); return r[kind](); };
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const tone = n => n < 0 ? 'down' : 'up';
let site, pitches = [], spyAt = {}, states, chart, live = [];

// Exits, run on daily closes from the day after the pitch and booked at the stop price. Every pitch stays open until a close
// reaches its target; from then on it exits `trail` percent back from the target (site.json). A pitch file with "stop": 7.5
// also has a stop loss that many percent against the pitch price.
function exitRule(p, i, sign) {
  let hit = false;
  for (let k = i + 1; k < p.rows.length; k++) {
    const c = p.rows[k].c, level = hit ? p.target * (1 - sign * site.exit.trail / 100) : p.stop ? p.at * (1 - sign * p.stop / 100) : null;
    if (level != null && sign * (c - level) <= 0) return Object.assign(p, {closed: p.rows[k].d, exitPrice: level, exitWhy: hit ? `${site.exit.trail}% back from the target` : `${p.stop}% stop loss`});
    if (sign * (c - p.target) >= 0) hit = true;
  }
}
// Everything derived from price history is worked out here, never typed in by hand.
function derive(p) {
  const i = rowAt(p.rows, p.pitched), last = p.rows.at(-1), sign = p.side === 'short' ? -1 : 1;
  p.at = p.pitchedPrice ?? p.rows[i].c; if (!p.closed && site.exit) exitRule(p, i, sign);
  const j = p.closed ? rowAt(p.rows, p.closed) : p.rows.length - 1;
  p.start = i; p.end = j; p.now = last.c; p.asOf = last.d;
  p.ret = sign * ((p.exitPrice ?? p.rows[j].c) / p.at - 1); p.toTarget = p.target / p.now - 1; p.sign = sign; { const y = span(p.rows, '1Y'); p.year = p.now / y[0].c - 1; }
  p.spy = spyAt[p.rows[j].d] / spyAt[p.rows[i].d] - 1;
  p.past = p.catalysts.filter(c => !c.when && c.date <= p.asOf).sort((a, b) => a.date < b.date ? 1 : -1);
  p.next = p.catalysts.filter(c => c.date > p.asOf && c.date >= today).sort((a, b) => a.date > b.date ? 1 : -1);
  return p;
}
const tag = p => `<span class="tag ${p.side}">${p.side === 'short' ? 'Short' : 'Long'}</span>`;
const status = p => p.closed ? `Exited ${fmt.date(p.closed)}` : 'Open';

function overview() {
  const mean = pitches.reduce((s, p) => s + p.ret, 0) / pitches.length;
  return `<div class="cover"><div class="wrap">
    <div><h1>${esc(site.headline)}</h1><p>${esc(site.intro)}</p>
    <p class="tally">${pitches.length === 1 ? `The first is ${esc(pitches[0].company)}, pitched on ${fmt.date(pitches[0].pitched)}. Return so far: ` : `${pitches.length} pitches so far, ${pitches.filter(p => p.ret > 0).length} of them profitable, with an average return of `}<b class="${tone(mean)}">${fmt.pct(mean)}</b>.</p></div>
    <div>${pills('raceRange', '1Y')}<div id="race"></div><div class="pick" id="racePick" role="group" aria-label="Pitches on the chart, up to three"></div></div>
  </div></div>
  <section class="wrap"><h2>All pitches</h2><div class="scroll"><table id="pitches" style="margin-top:14px"><thead><tr><th>Company</th><th>Side</th><th>Pitched</th><th class="r">Price then</th><th class="r">Price now</th><th class="r">Target</th><th class="r">1 year</th><th class="r">Pitch return</th><th class="r">SPY, same dates</th><th class="r">Status</th></tr></thead><tbody>
  ${pitches.map(p => `<tr><td><a href="#${esc(p.ticker.toLowerCase())}">${esc(p.ticker)}</a><span>${esc(p.company)}</span></td><td data-l="Side">${tag(p)}</td><td data-l="Pitched">${fmt.date(p.pitched)}</td><td class="r" data-l="Price then">${fmt.usd(p.at)}</td><td class="r" data-l="Price now">${fmt.usd(p.now)}</td><td class="r" data-l="Target">${fmt.usd(p.target)}</td><td class="r ${tone(p.year)}" data-l="1 year">${fmt.pct(p.year)}</td><td class="r ret ${tone(p.ret)}" data-l="Pitch return">${fmt.pct(p.ret)}</td><td class="r" data-l="SPY, same dates">${fmt.pct(p.spy)}</td><td class="r" data-l="Status">${status(p)}</td></tr>`).join('')}
  </tbody></table></div><p class="hint" style="margin-bottom:0">1 year is the change in the share price. Pitch return runs from the pitch date to the exit, or to today if the pitch is open. It is before dividends and costs, and a short gains when the price falls. SPY is the S&amp;P 500 fund over the same dates. The average weights every pitch equally.${site.exit ? ` A pitch stays open until it closes at its target, then exits once it falls ${site.exit.trail}% back from the target.${pitches.filter(p => p.stop).map(p => ` ${esc(p.ticker)} also has a stop loss, ${p.stop}% from the pitch price.`).join('')}${(q => q.length ? ` I picked the exit dates for ${q.map(p => esc(p.ticker)).join(' and ')} myself on ${fmt.date(site.exit.set, {month: 'long', day: 'numeric', year: 'numeric'})}, looking back, and they use that day's close.` : '')(pitches.filter(p => p.pickedExit))}` : ''}</p></section>`;
}
const pills = (id, on) => `<div class="pills" id="${id}" role="group" aria-label="Date range">${RANGES.map(([r, name]) => `<button type="button" data-r="${r}" title="${name}" aria-pressed="${r === on}">${r}</button>`).join('')}</div>`;
// The front chart: SPY and up to three pitches, each measured from the start of the chosen range. It opens on the
// three newest; the ticker buttons under it swap others in. A stock listed part way through starts at its first close.
let picked = null;
function race(key) {
  picked ??= pitches.slice(0, 3).map(p => p.ticker);
  const colors = [1, 3, 4], last = picked.map(t => pitches.find(p => p.ticker === t)), base = span(last.reduce((a, p) => p.rows.length > a.length ? p.rows : a, []), key);
  const rel = f => { const from = base.find(r => f(r.d) != null)?.d; return base.map(r => f(r.d) == null ? null : (f(r.d) / f(from) - 1) * 100); }, at = p => { const m = new Map(p.rows.map(r => [r.d, r.c])); return d => m.get(d); };
  const series = [...last.map((p, k) => ({name: p.ticker, color: `var(--c${colors[k]})`, v: rel(at(p)), raw: base.map(r => at(p)(r.d))})), {name: 'SPY', color: 'var(--c2)', v: rel(d => spyAt[d]), raw: base.map(r => spyAt[r.d])}];
  const dot = (s, d, label, above) => ({s, i: base.findIndex(r => r.d === d), label, above});
  const marks = last.flatMap((p, s) => [dot(s, p.rows[p.start].d, 'Pitched', true), ...(p.closed ? [dot(s, p.rows[p.end].d, 'Exit', false)] : [])]).filter(m => m.i >= 0);
  $('#racePick').innerHTML = pitches.map(p => { const k = picked.indexOf(p.ticker); return `<button type="button" data-t="${esc(p.ticker)}" aria-pressed="${k >= 0}"${k >= 0 ? ` style="--dot:var(--c${colors[k]})"` : ''}>${esc(p.ticker)}</button>`; }).join('');
  const f = figure({type: 'lines', title: 'Change in share price', fmt: 'pct0', ends: true, dates: true, xf: base.length < 200 ? {month: 'short', day: 'numeric'} : {month: 'short', year: 'numeric'}, x: base.map(r => r.d), marks, series});
  live.forEach(q => q.stop()); live = [f]; $('#race').replaceChildren(f.root);
}

const table = (t, cls = '', self = 0) => `<div class="scroll"><table class="${cls}"><thead><tr>${t[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.slice(1).map((r, i) => `<tr${self && i + 1 === self ? ' class="self"' : ''}>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const slot = k => `<div data-fig="${esc(k)}"></div>`;
// A bullet is a string, or [string, [bullets under it]]; one that starts with * is bold.
const bullet = t => { const [s, sub] = Array.isArray(t) ? t : [t]; return `<li>${s[0] === '*' ? `<b>${esc(s.slice(1))}</b>` : esc(s)}${sub ? `<ul>${sub.map(bullet).join('')}</ul>` : ''}</li>`; };
// Write-up blocks: headings, paragraphs and lists, plus rows that set text beside figures.
const block = b => b.h ? `<h3>${esc(b.h)}</h3>` : b.p ? `<p>${b.lead ? `<b>${esc(b.lead)}</b> ` : ''}${b.strong ? `<b>${esc(b.p)}</b>` : esc(b.p)}</p>` : b.ul ? `<ul>${b.ul.map(bullet).join('')}</ul>`
  : b.rows ? `<div class="beside"><div>${b.rows.map(block).join('')}</div><div>${b.side.map(slot).join('')}</div></div>` : b.pair ? `<div class="two">${b.pair.map(slot).join('')}</div>`
  : b.cols ? `<div class="two">${b.cols.map(c => `<div>${c.map(block).join('')}</div>`).join('')}</div>` : b.wide ? slot(b.wide)
  : b.table ? `<h4>${esc(b.title)}</h4>${table(b.table, b.cls, b.self)}<p class="src">${esc(b.cap)}</p>` : '';
const vic = p => `<div class="vic"><div><h3>Key Statistics</h3><table>${p.stats.map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table></div><div><h3>Estimates (Base)</h3>${table(p.estimates)}</div></div><p class="src">${esc(p.statsNote)}</p>`;
const said = (c, p) => `<article class="said" data-from="${c.from}"><p>${esc(c.text)}</p>
  <p class="who">${c.from === 'management' ? 'Management' : c.from === 'sellside' ? 'Sell-side' : c.from === 'agency' ? 'Credit rating agency' : c.from === 'research' ? 'Research and press' : 'Investor'}, ${esc(c.who)}. ${esc(c.where)}, ${fmt.date(c.date)}</p>
  <p class="why">About point ${c.point}: ${esc(p.points[c.point - 1])}${c.url ? ` <a href="${esc(c.url)}" rel="noopener">Source</a>` : ''}</p></article>`;
const move = (p, c) => { const i = rowAt(p.rows, c.date); const a = c.afterClose ? i : i - 1, b = a + 1; return a >= 0 && p.rows[b] ? p.rows[b].c / p.rows[a].c - 1 : null; };

const parts = [['summary', 'Summary'], ['thesis', 'Thesis'], ['chart', 'Chart'], ['upcoming', 'Upcoming catalysts'], ['commentary', 'Calls and analysis']];
function page(p) {
  const side = (s, title) => `<div><h3 class="${s === 'for' ? 'up' : 'down'}">${title}</h3>${p.commentary.filter(c => c.side === s).map(c => said(c, p)).join('')}</div>`;
  return `<div class="jump"><nav class="wrap" aria-label="Sections"><div class="pills">${parts.map(([id, t]) => `<button type="button" data-to="${id}">${t}</button>`).join('')}</div></nav></div>
  <section class="wrap" id="summary"><div class="name"><h1>${esc(p.company)} <span>${esc(p.ticker)}</span></h1>${tag(p)}</div>${p.authors ? `<p class="by">Pitch by ${esc(p.authors)}${p.rating ? `. ${esc(p.rating)}` : ''}</p>` : ''}
    <dl class="sum${p.closed ? ' four' : ''}"><div><dt>Current share price</dt><dd>${fmt.usd(p.now)}</dd><p>Close on ${fmt.date(p.asOf)}</p></div>
    <div><dt>Target share price</dt><dd>${fmt.usd(p.target)}</dd><p>${fmt.pct(p.toTarget)} from here${p.targetNote ? `. ${esc(p.targetNote)}` : ''}</p></div>
    <div><dt>Date pitched</dt><dd>${fmt.date(p.pitched)}</dd><p>At ${fmt.usd(p.at)}${p.closed && !p.priceNote ? '' : '. '}${p.closed ? '' : `${fmt.pct(p.ret)} return since, SPY ${fmt.pct(p.spy)}`}${p.priceNote ? `${p.closed ? '' : '. '}${esc(p.priceNote)}` : ''}</p></div>${p.closed ? `<div><dt>Exit</dt><dd>${fmt.date(p.closed)}</dd><p>At ${fmt.usd(p.exitPrice ?? p.rows[p.end].c)}${p.exitWhy ? `, ${p.exitWhy}` : ''}. ${fmt.pct(p.ret)} return, SPY ${fmt.pct(p.spy)}</p></div>` : ''}</dl></section>
  <section class="wrap" id="thesis"><h2>Thesis</h2>${p.updated ? `<p class="by">Last updated ${fmt.date(p.updated, {month: 'long', day: 'numeric', year: 'numeric'})}</p>` : ''}<p class="lede">${esc(p.lede)}</p>${vic(p)}
    <div class="write">${p.writeup.map(block).join('')}</div></section>
  <section class="wrap" id="chart"><h2>Share price</h2>
    <div class="panel"><div class="bar"><div class="read" id="read" aria-live="polite"></div>${pills('ranges', '1Y')}</div>
    <div class="key"><span><i style="background:var(--ink)"></i>Pitch${p.closed ? ' and exit' : ''}</span><span><i style="border:2px solid var(--c1)"></i>Past catalyst</span><label><input type="checkbox" id="showTarget" checked>Target price</label><label><input type="checkbox" id="showSpy" checked>SPY, scaled to the same starting point</label></div>
    <div class="plot"><svg id="price" tabindex="0" role="img" aria-label="Share price chart for ${esc(p.ticker)}. Arrow keys move day by day, Shift with an arrow key measures a move."></svg><div class="tip" id="tip" hidden></div></div>
    <p class="hint">Move over the chart for the price on any day. Click and drag to measure the change between two dates.</p></div>
    <h3 class="past">Past catalysts</h3><div class="scroll"><table class="events"><thead><tr><th>Date</th><th>Event</th><th class="r" style="white-space:nowrap">Price reaction</th></tr></thead><tbody>${p.past.map(c => { const m = move(p, c); return `<tr><td style="white-space:nowrap">${fmt.date(c.date)}</td><td><b>${esc(c.title)}</b><br><span class="mute">${esc(c.note)}</span></td><td class="r ${m == null ? '' : tone(m)}">${m == null ? 'NA' : fmt.pct(m)}</td></tr>`; }).join('')}</tbody></table></div></section>
  <section class="wrap" id="upcoming"><h2>Upcoming catalysts</h2>${p.next.length ? `${p.closed ? '<p class="mute">I am out of this pitch. These dates still matter to the thesis.</p>' : ''}<ul class="next">${p.next.map(c => { const n = Math.round((new Date(c.date + 'T12:00') - new Date(today + 'T12:00')) / 864e5); return `<li><time datetime="${c.date}">${c.when ? esc(c.when) : fmt.date(c.date)}</time><div><h3>${esc(c.title)}</h3><p>${esc(c.note)}</p></div><span class="in">${c.when ? 'Estimated' : (n ? `In ${n} day${n > 1 ? 's' : ''}` : 'Today') + (c.estimated ? ', projected' : '')}</span></li>`; }).join('')}</ul>` : '<p class="mute">No dates on the calendar right now.</p>'}</section>
  <section class="wrap" id="commentary"><h2>What management and investors are saying</h2><div class="pills" id="from" role="group" aria-label="Who said it" style="margin-top:18px">${[['all', 'Everyone'], ['management', 'Management'], ['investor', 'Investors'], ['sellside', 'Sell-side'], ['agency', 'Rating agencies'], ['research', 'Research and press']].filter(([k]) => k === 'all' || p.commentary.some(c => c.from === k)).map(([k, t], i) => `<button type="button" data-f="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
    <div class="sides">${side('for', 'Supports the thesis')}${side('against', 'Challenges the thesis')}</div></section>`;
}
const press = (g, b) => $$('button', g).forEach(o => o.setAttribute('aria-pressed', o === b));
function wire(p) {
  const events = [{date: p.pitched, title: `Pitched ${p.side}`, kind: 'pitch'}, ...p.past.map(c => ({...c, kind: 'catalyst'}))];
  if (p.closed) events.push({date: p.closed, title: 'Exit', kind: 'exit'});
  // Pitch and close dots sit on top of catalyst dots.
  events.sort((a, b) => (a.kind !== 'catalyst') - (b.kind !== 'catalyst'));
  chart = priceChart({svg: $('#price'), tip: $('#tip'), read: $('#read'), rows: p.rows, events, target: p.target, bench: {name: 'SPY', at: spyAt}, since: {label: (p.closed ? 'Pitch to exit' : 'Since pitch') + (p.side === 'short' ? ', as a short' : ''), ret: p.ret}});
  $$('[data-fig]').forEach(d => { const f = figure(p.figs[d.dataset.fig], {states}); f.root.id = 'fig-' + d.dataset.fig; d.append(f.root); live.push(f); });
  $('#ranges').onclick = e => { const b = e.target.closest('button'); if (b) { press($('#ranges'), b); chart.range(b.dataset.r); } };
  $('#showTarget').onchange = e => chart.target(e.target.checked);
  $('#showSpy').onchange = e => chart.bench(e.target.checked);
  $('#from').onclick = e => { const b = e.target.closest('button'); if (!b) return; press($('#from'), b); $$('.said').forEach(a => a.hidden = b.dataset.f !== 'all' && a.dataset.from !== b.dataset.f); };
  $('.jump').onclick = e => { const b = e.target.closest('button'); if (b) $('#' + b.dataset.to).scrollIntoView(); };
  spy();
}
function spy() {
  const bs = $$('.jump button'); if (!bs.length) return;
  let cur = parts[0][0]; for (const [id] of parts) if ($('#' + id).getBoundingClientRect().top < 180) cur = id;
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && $('#commentary').getBoundingClientRect().top < innerHeight / 2) cur = 'commentary';
  for (const b of bs) b.toggleAttribute('aria-current', b.dataset.to === cur);
}
function show() {
  const key = location.hash.slice(1).toLowerCase(), p = pitches.find(q => q.ticker.toLowerCase() === key);
  if (chart) { chart.stop(); chart = null; } live.forEach(f => f.stop()); live = [];
  $('#main').innerHTML = p ? page(p) : overview();
  $$('#tickers a').forEach(a => a.hash === '#' + (p ? key : 'overview') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#tickers [aria-current]').scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
  scrollTo({top: 0, behavior: 'instant'});
  if (p) return wire(p);
  race('1Y');
  $('#raceRange').onclick = e => { const b = e.target.closest('button'); if (b) { press($('#raceRange'), b); race(b.dataset.r); } };
  $('#racePick').onclick = e => {
    const t = e.target.closest('button')?.dataset.t; if (!t) return; const k = picked.indexOf(t);
    if (k < 0) picked = picked.length < 3 ? [...picked, t] : [...picked.slice(1), t]; else if (picked.length > 1) picked = picked.filter(q => q !== t);
    race($('#raceRange [aria-pressed="true"]').dataset.r); $(`#racePick [data-t="${t}"]`).focus({preventScroll: true});
  };
  // The whole row opens the pitch; the ticker stays a real link for keyboards and new tabs.
  $('#pitches tbody').onclick = e => { const a = $('a', e.target.closest('tr')); if (!e.target.closest('a') && !String(getSelection())) location.hash = a.hash; };
}
function footer() {
  const link = ([t, u]) => `<li>${u ? `<a href="${esc(u)}" rel="noopener">${esc(t)}</a>` : `<span class="off">${esc(t)} (link to add)</span>`}</li>`;
  $('#footer').innerHTML = `<div class="wrap"><div class="cols"><div><h3>${esc(site.name)}</h3><p>${esc(site.about)}</p></div>
  <div><h3>Pitches</h3><ul class="two-up" style="grid-template-rows:repeat(${Math.ceil(pitches.length / 2)},auto)">${pitches.map(p => link([p.ticker, '#' + p.ticker.toLowerCase()])).join('')}</ul></div>
  <div><h3>Social</h3><ul>${site.social.map(link).join('')}</ul></div><div><h3>Contact me</h3><ul>${site.contact.map(link).join('')}</ul></div></div>
  <p class="legal">© ${new Date().getFullYear()} ${esc(site.name)}. ${esc(site.disclaimer)}</p></div>`;
}
(async () => {
  try {
    site = await get('site.json', 'json');
    const rows = csv => csv.trim().split(/\r?\n/).slice(1).map(l => { const [d, c] = l.split(','); return {d, c: +c}; });
    for (const r of rows(await get('prices/SPY.csv', 'text'))) spyAt[r.d] = r.c;
    pitches = await Promise.all(site.pitches.map(async t => {
      const [p, csv] = await Promise.all([get(`pitches/${t}.json`, 'json'), get(`prices/${t}.csv`, 'text')]);
      p.rows = rows(csv);
      return derive(p);
    }));
    pitches.sort((a, b) => a.pitched < b.pitched ? 1 : -1);   // newest pitch first, everywhere
    if (pitches.some(p => Object.values(p.figs || {}).some(f => f.type === 'map'))) states = await get('data/us-states.json', 'json');
    $('#brand').textContent = site.name; $('#sample').hidden = !site.sample;
    $('#tickers').innerHTML = `<a href="#overview">Overview</a>` + pitches.map(p => `<a href="#${esc(p.ticker.toLowerCase())}">${esc(p.ticker)}</a>`).join('');
    footer(); show();
    addEventListener('hashchange', show); addEventListener('scroll', spy, {passive: true});
  } catch (e) { $('#main').innerHTML = '<p class="wrap" style="padding-block:60px">The pitches could not be loaded. Refresh the page to try again.</p>'; console.error(e); }
})();
}
