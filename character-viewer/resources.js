// Resources: the viewer's files kept in the browser (Cache Storage) by group.
// Every asset file the viewer loads is kept here, so nothing is downloaded twice; the dialog downloads whole groups at once and deletes them.
// File names never change content, so stored files stay valid.
// Chrome cannot list one cache that holds every file ("Operation too large"), so the files are spread over several caches
import { effectFiles } from './data.js';

const OLD = 'eco-viewer-assets', STORE = 'eco-viewer-assets-', SHARDS = 16, RUNNERS = 6;
const usable = typeof caches !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext;
const boxes = [];
function shardOf(url) { let h = 0; for (let i = 0; i < url.length; i++) h = (h * 31 + url.charCodeAt(i)) | 0; return (h >>> 0) % SHARDS; }
const openShard = (i) => boxes[i] || (boxes[i] = caches.open(STORE + i));
const openStore = (url) => openShard(shardOf(url));
// the single cache of an earlier version: too big to list or to move quickly, so it is dropped
if (usable) caches.delete(OLD).catch(() => {});
// groups chosen in an earlier version: no longer used
try { localStorage.removeItem('eco-viewer-kept'); } catch { /* nothing to clear */ }

// a stored copy of a file, or null
async function stored(url) {
  try { return (await (await openStore(url)).match(url)) || null; } catch { return null; }
}

// files newly stored, told to the dialog
const heard = new Set();
const told = (url, n) => { for (const f of heard) f(url, n); };
async function putIn(url, r) {
  try {
    await (await openStore(url)).put(url, r);
    told(url, +r.headers.get('content-length') || 0);
    return true;
  } catch (e) { return e || new Error('not stored'); }
}
// one network fetch per file at a time, shared by the viewer and the dialog; `saved` settles once the copy is stored (true) or not (the error)
// never aborted: the viewer may be waiting on the same file when a download is cancelled
const flying = new Map();
function bring(url) {
  let job = flying.get(url);
  if (!job) {
    job = fetch(url).then((r) => ({ r, saved: r.status === 200 ? putIn(url, r.clone()) : Promise.resolve(new Error(r.status)) }));
    flying.set(url, job);
    const off = () => { if (flying.get(url) === job) flying.delete(url); };
    job.then(({ saved }) => saved.then(off), off);
  }
  return job;
}

// an asset file for the viewer: the stored copy, or from the network and stored on the way; storing never stops the viewer
export async function asset(url) {
  if (!usable || url.endsWith('.json')) return fetch(url);
  url = new URL(url, location.href).href;
  if (!flying.has(url)) { const hit = await stored(url); if (hit) return hit; }
  return (await bring(url)).r.clone();
}

// an <img> that shows the stored copy, or fetches and stores it; asked once it comes near the screen
let seen = null;
async function fill(img) {
  const url = img.dataset.src;
  try {
    const r = await asset(url);
    if (!r.ok) throw new Error(r.status);
    const u = URL.createObjectURL(await r.blob());
    img.onload = img.onerror = () => URL.revokeObjectURL(u);
    img.src = u;
  } catch { img.src = url; }
}
export function picture(img, url) {
  if (!usable) { img.src = url; return img; }
  img.dataset.src = url;
  seen ||= new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); fill(e.target); } }, { rootMargin: '400px' });
  seen.observe(img);
  return img;
}

/* ---------- the files of each group, from the data file ---------- */
const two = (n) => String(n).padStart(2, '0');
export function groupFiles(M, slots, demSlots) {
  const memo = (make) => { const known = new Map(); return (k) => { if (!known.has(k)) known.set(k, make(k)); return known.get(k); }; };
  const colours = memo((prefix) => (M.parts[prefix] || []).flatMap((r) => r[3].split(' ').map((c) => `${prefix}_${c}`)));
  const own = (as) => as && as.split('_').length === 3 && M.anims[as];
  const name = (kind, n, ext) => M.file(`${kind}/${n}`) + ext;
  const put = (set, kind, n, ext) => set.add(name(kind, n, ext));
  const partFiles = memo((code) => {
    const p = M.part(code);
    if (!p) return null;
    const files = [name('geo', p.geo, '.bin'), ...Object.values(p.tex).map(([t]) => name('tex', t, '.webp'))];
    for (const as of [p.as, p.from]) if (own(as)) for (const m of M.anims[as].split(' ')) files.push(name('anim', `${as}_${m}`, '.bin'));
    return [p, files];
  });
  function part(set, code) {
    const got = partFiles(code);
    if (!got) return null;
    for (const f of got[1]) set.add(f);
    return got[0];
  }
  // the motion file of a part, the way the viewer picks it
  const motion = (set, p, m) => {
    const from = [p.as, p.from, p.as.slice(0, 2) + '_00', `0${+p.as.slice(0, 2) % 2}_00`].find((x) => x && M.moves(x, m));
    if (from) put(set, 'anim', `${from}_${m}`, '.bin');
  };
  const bodyMotion = (set, m) => { for (const g of ['00', '01']) if (M.moves(`${g}_00`, m)) put(set, 'anim', `${g}_00_${m}`, '.bin'); };
  const bodyKinds = new Set([...M.chars.flatMap((c) => [36, 37, 38].map((col) => c.look[col])), ...Object.values(M.items).flatMap((it) => [36, 37, 38].map((col) => it.look[col]))]
    .filter((v) => v && v !== 'null').map((v) => v.split('_')[0]));
  const bodyParts = Object.keys(M.parts).filter((prefix) => bodyKinds.has(prefix.split('_')[1]));
  function item(set, it) {
    if (it.slot === 'effect') {
      const [geos, texs] = effectFiles(M.effects[it.motion]);
      for (const g of geos) put(set, 'geo', g, '.bin');
      for (const t of texs) put(set, 'tex', t, '.webp');
      return;
    }
    const models = [...new Set(M.chars.filter((c) => it.races[c.race] && it.genders[c.gender]).map((c) => c.model))];
    for (const [col, v] of Object.entries(it.look)) {
      if (v === 'null') continue;
      // tights: the legs in the socks' colour
      if (+col === 33) {
        for (const g of new Set(models.map((m) => `0${+m % 2}`))) for (const prefix of bodyParts) {
          const code = `${prefix}_${two(+v)}`;
          if (prefix.startsWith(g + '_') && colours(prefix).includes(code)) part(set, code);
        }
        continue;
      }
      for (const m of models) {
        const code = v.split('_').length === 3 ? `${m}_${v}` : v;
        // a part drawn in the wearer's hair colour comes in every colour
        if (M.tinted(code)) for (const c of colours(code.slice(0, -3))) part(set, c); else part(set, code);
      }
    }
  }
  // each group: its files, and the files of each entry its menu lists (an entry counts as downloaded once all of its files are)
  const one = (fill) => { const set = new Set(); fill(set); return set; };
  const union = (entries, set = new Set()) => { for (const e of entries) for (const f of e) set.add(f); return set; };
  const byKind = (kinds) => { const set = new Set(); for (const prefix of Object.keys(M.parts)) if (kinds.includes(prefix.split('_')[1])) for (const c of colours(prefix)) part(set, c); return set; };
  const itemsIn = (list) => Object.values(M.items).filter((it) => list.includes(it.slot)).map((it) => one((set) => item(set, it)));
  const models = (gender) => [...new Set(M.chars.filter((c) => gender === undefined || c.gender === gender).map((c) => c.model))];
  // every colour of a part, on every model that wears it (a model without its own borrows its gender's)
  const allColours = (set, gender, code) => { for (const m of models(gender)) for (const c of new Set([...colours(`${m}_${code}`), ...colours(`0${+m % 2}_${code}`)])) part(set, `${m}_${c.slice(3)}`); };

  const base = M.chars.map((c) => one((set) => {
    for (const v of Object.values(c.look)) { const p = part(set, `${c.model}_${v}`); if (p) motion(set, p, '111'); }
    part(set, `${c.model}_00_00`);
    for (const id of c.start || []) if (M.items[id]) item(set, M.items[id]);
  }));
  const hairs = Object.entries(M.hairs).flatMap(([g, list]) => list.map(([h, t]) => one((set) => { allColours(set, +g, `03_${two(h)}`); if (t >= 0) allColours(set, +g, `04_${two(t)}`); })));
  const faces = M.faces.map((f) => one((set) => {
    for (const [id, code] of f.eyes) for (const x of [code, ...Object.values(M.raceFaces).map((r) => r[id] && r[id][0])]) if (x) for (const m of models()) part(set, `${m}_${x}`);
  }));
  const twoPart = Object.keys(M.anims).filter((as) => as.split('_').length === 2);
  const poses = M.poses.map((p) => one((set) => { for (const m of new Set(p.m ? [p.m] : Object.values(p.by))) for (const as of twoPart) if (M.moves(as, m)) put(set, 'anim', `${as}_${m}`, '.bin'); }));
  const allPoses = new Set();
  for (const as of twoPart) for (const m of M.anims[as].split(' ')) put(allPoses, 'anim', `${as}_${m}`, '.bin');
  const machinaBase = new Set();
  for (const c of M.chars) for (const look of Object.values(c.machina || {})) for (const v of Object.values(look)) part(machinaBase, `${c.model}_${v}`);
  const machina = itemsIn(demSlots.map(([s]) => s));
  const riding = Object.values(M.rides).map((r) => one((set) => {
    put(set, 'geo', r.geo, '.bin');
    for (const [t] of Object.values(r.tex)) put(set, 'tex', t, '.webp');
    for (const m of Object.values(r.moves)) put(set, 'anim', m, '.bin');
    for (const m of Object.values(r.by)) bodyMotion(set, m);
    for (const seat of Object.values(r.seats)) for (const m of Object.values(seat)) bodyMotion(set, m);
  }));
  const partner = Object.values(M.pets).map((p) => one((set) => {
    if (p.look) { for (const [, code] of p.look) { const x = part(set, code); if (x) for (const m of Object.values(p.by)) motion(set, x, m); } return; }
    put(set, 'geo', p.geo, '.bin');
    for (const [t] of Object.values(p.tex)) put(set, 'tex', t, '.webp');
    for (const m of Object.values(p.moves)) put(set, 'anim', m, '.bin');
  }));
  const scenes = [...M.rooms.wall, ...M.rooms.floor].map((x) => { const f = M.file(`room/${x.id}`); return new Set([f + '.glb', f + '.webp']); });
  const iconFiles = new Set(Object.keys(M.marks).map((n) => `icon/${n}.webp`));
  for (const it of Object.values(M.items)) if (it.icon) put(iconFiles, 'icon', it.icon, '.webp');
  const icons = [...iconFiles].map((f) => new Set([f]));

  const group = (id, name, entries, files = union(entries)) => [id, name, files, entries];
  return [
    ['Character', [group('base', 'Base', base), group('hair', 'Hair & Dye', hairs, union(hairs, byKind(['03', '04']))),
      group('face', 'Face & Eyes', faces, union(faces, byKind(['02']))), group('poses', 'Poses', poses, union(poses, allPoses))]],
    ['Equipment', [...slots.map(([slot, name]) => group(`slot-${slot}`, name, itemsIn([slot]))), group('machina', 'DEM Machina', machina, union(machina, machinaBase))]],
    ['Other', [group('riding', 'Riding', riding), group('partner', 'Partner', partner), group('scenes', 'Scenes', scenes), group('icons', 'Icons', icons)]],
  ];
}

/* ---------- the dialog ---------- */
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const num = (x, digits = 0) => x.toLocaleString('en-US', { maximumFractionDigits: digits });
const mb = (n) => (n >= 1e9 ? `${num(n / 1073741824, 2)} GB` : n && n < 104858 ? `${num(Math.max(1, Math.round(n / 1024)))} KB` : `${num(n / 1048576, n < 1048576 * 10 ? 1 : 0)} MB`);
const TICK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

export function resources({ M, ASSETS, sizesFile, slots, demSlots, say }) {
  const openers = document.querySelectorAll('.vresopen'), dialog = $('res');
  if (!usable) return;
  for (const b of openers) { b.hidden = false; b.onclick = () => show(); }
  const at = new URL(ASSETS, location.href).href;
  let groups = null, sizes = null, have = null, picked = new Set(), job = null, wrong = '', loading = null, rows = new Map();
  const size = (f) => { const cut = f.indexOf('/'), k = sizes && sizes[f.slice(0, cut)]; return (k && k[f.slice(cut + 1)]) || 0; };
  const sum = (files) => { let n = 0; for (const f of files) n += size(f); return n; };
  // sizes of stored files the manifest does not list, read once from the stored responses
  const extra = new Map(), bytes = (f) => size(f) || extra.get(f) || 0;
  let used = 0;
  const recount = () => { used = 0; if (have) for (const f of have) used += bytes(f); };
  // entries still missing files, kept up to date file by file: file -> entries needing it; each entry is [files missing, its group's row]
  const needs = new Map();
  function countEntries() {
    needs.clear();
    for (const g of all()) {
      g[5] = 0;
      for (const files of g[4]) {
        const entry = [0, g];
        for (const f of files) { if (!have.has(f)) entry[0]++; let list = needs.get(f); if (!list) needs.set(f, list = []); list.push(entry); }
        if (!entry[0]) g[5]++;
      }
    }
  }
  const gained = (f) => { for (const e of needs.get(f) || []) if (--e[0] === 0) e[1][5]++; };
  const lost = (f) => { for (const e of needs.get(f) || []) if (e[0]++ === 0) e[1][5]--; };
  const all = () => (groups || []).flatMap(([, list]) => list);
  let grouped = null;
  const inGroups = () => grouped || (grouped = new Set(all().flatMap(([, , files]) => [...files])));
  const complete = (files) => { if (!files.size) return false; for (const f of files) if (!have.has(f)) return false; return true; };
  // files the viewer stores while in use; before the list is read they wait, after it they count at once
  const early = new Map();
  let later = 0;
  heard.add((url, n) => {
    if (!url.startsWith(at)) return;
    const f = url.slice(at.length);
    if (!have) { early.set(f, n); return; }
    if (have.has(f)) return;
    if (!size(f)) extra.set(f, n);
    have.add(f);
    gained(f);
    used += bytes(f);
    if (dialog.open && !later) later = setTimeout(() => { later = 0; paint(); }, 250);
  });

  // the loading step shown in the dialog: what is being done and how far along (0 to 1)
  let step = { text: 'Reading the item list', at: 0 };
  const shown = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  async function stepTo(text, at) { step = { text, at }; draw(); await shown(); }
  async function prepare() {
    if (!groups) await stepTo('Reading the item list', 0);
    if (!groups) groups = groupFiles(M, slots, demSlots).map(([h, list]) => [h, list.map(([id, name, files, entries]) => [id, name, files, 0, entries, 0])]);
    if (!sizes) await stepTo('Loading file sizes', 0.3);
    if (!sizes) sizes = await fetch(sizesFile).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    for (const g of all()) g[3] = sum(g[2]);
    if (!have) {
      const found = new Set();
      for (let i = 0; i < SHARDS; i++) {
        await stepTo(`Checking downloaded files, ${num(found.size)} found`, 0.4 + 0.55 * i / SHARDS);
        for (const r of await (await openShard(i)).keys()) if (r.url.startsWith(at)) found.add(r.url.slice(at.length));
      }
      await stepTo(`Counting downloaded items, ${num(found.size)} files`, 0.95);
      await Promise.all([...found].filter((f) => !size(f)).map(async (f) => {
        const r = await (await openStore(at + f)).match(at + f);
        if (r) extra.set(f, +r.headers.get('content-length') || (await r.blob()).size);
      }));
      // a shown bar fills up and stays full a moment before the list replaces it
      if (slow) { step = { ...step, at: 1 }; draw(); await new Promise((r) => setTimeout(r, 450)); }
      for (const [f, n] of early) if (!found.has(f)) { found.add(f); if (!size(f)) extra.set(f, n); }
      early.clear();
      have = found;
      countEntries();
    }
  }

  let queued = 0;
  const paint = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  let slow = false, waiting = 0, slowSince = 0;
  function draw() {
    if (!dialog.open) return;
    const list = $('reslist'), busy = !!job;
    list.setAttribute('aria-busy', !have);
    if (!have) {
      const wait = wrong ? 'wrong' : slow ? 'slow' : '';
      if (list.dataset.wait !== wait) {
        list.dataset.wait = wait;
        const bar = el('i', { className: 'vresbar' }), text = el('p', { textContent: wrong });
        bar.setAttribute('aria-hidden', 'true');
        text.setAttribute('role', wrong ? 'alert' : 'status');
        list.replaceChildren(...(wrong ? [el('div', { className: 'vreswait' }, text)] : slow ? [el('div', { className: 'vreswait vresload' }, bar, text)] : []));
      }
      if (wait === 'slow') {
        list.querySelector('p').textContent = step.text;
        list.querySelector('.vresbar').style.setProperty('--at', step.at.toFixed(3));
      }
    } else {
      if (!rows.size) {
        delete list.dataset.wait;
        list.classList.add('vresin');
        list.addEventListener('animationend', () => list.classList.remove('vresin'), { once: true });
        const parts = [];
        for (const [head, gs] of groups) {
          parts.push(el('h3', { textContent: head }));
          for (const [id, name] of gs) {
            const b = el('button', { type: 'button', className: 'vcheck vresrow' });
            b.setAttribute('role', 'checkbox');
            const tick = el('i', { innerHTML: TICK }), state = el('span', { className: 'vresstate' }), weight = el('span');
            tick.setAttribute('aria-hidden', 'true');
            const counted = el('span', { className: 'vrescount' });
            b.append(tick, el('span', { className: 'vresname' }, el('span', { textContent: name }), state), el('span', { className: 'vressize' }, counted, weight));
            b.onclick = () => { if (picked.has(id)) picked.delete(id); else picked.add(id); draw(); };
            rows.set(id, { b, state, weight, counted });
            parts.push(b);
          }
        }
        const other = el('div', { className: 'vresother', id: 'resother' }, el('span', { className: 'vresname' }, el('span', { textContent: 'Other files' }), el('span', { className: 'vresstate', id: 'resotherstate' })),
          el('span', { className: 'vressize', id: 'resothersize' }), el('button', { type: 'button', className: 'vtext', id: 'resotherdel', textContent: 'Delete' }));
        parts.push(other);
        list.replaceChildren(...parts);
        $('resotherdel').onclick = () => remove(null);
      }
      for (const [id, name, files, total, entries, done] of all()) {
        const { b, state, weight, counted } = rows.get(id);
        counted.textContent = `${num(done)} / ${num(entries.length)}`;
        let got = 0, gotBytes = 0;
        for (const f of files) if (have.has(f)) { got++; gotBytes += bytes(f); }
        const on = picked.has(id), full = files.size > 0 && got === files.size, running = job && job.kind === 'get' && job.ids.has(id);
        b.setAttribute('aria-checked', on);
        b.disabled = busy;
        state.textContent = full ? 'Downloaded' : running ? `Downloading ${mb(gotBytes)}` : got ? `${mb(gotBytes)} downloaded` : 'Not downloaded';
        state.dataset.state = full ? 'full' : got || running ? 'part' : 'none';
        weight.textContent = mb(total);
        b.setAttribute('aria-label', `${name}, ${num(done)} of ${num(entries.length)} downloaded, ${mb(total)}, ${state.textContent}`);
      }
      const extra = [...have].filter((f) => !inGroups().has(f));
      $('resother').hidden = !extra.length;
      $('resothersize').textContent = mb(sum(extra));
      $('resotherstate').textContent = `${num(extra.length)} ${extra.length === 1 ? 'file' : 'files'}`;
      $('resotherdel').disabled = busy;
    }
    const sel = all().filter(([id]) => picked.has(id)), files = new Set(sel.flatMap(([, , f]) => [...f]));
    const missing = have ? [...files].filter((f) => !have.has(f)) : [], held = have ? [...files].some((f) => have.has(f)) : false;
    $('ressel').textContent = sel.length ? `${mb(sum(files))} selected` : '';
    const master = $('resall'), every = sel.length && sel.length === all().length;
    master.setAttribute('aria-checked', every ? 'true' : sel.length ? 'mixed' : 'false');
    master.title = every ? 'Select none' : 'Select all';
    master.disabled = busy || !have;
    $('resdel').disabled = busy || !held;
    const get = $('resget');
    get.classList.toggle('busy', busy);
    get.title = busy ? 'Cancel download' : 'Download';
    get.setAttribute('aria-label', get.title);
    get.disabled = !busy && (!have || !missing.length);
    $('resrun').hidden = !job;
    if (job) {
      $('resrun').style.setProperty('--at', (job.total ? job.doneBytes / job.total : job.done / Math.max(1, job.count)).toFixed(4));
      $('resruntext').textContent = job.kind === 'get' ? `${mb(job.doneBytes)} / ${mb(job.total)}, ${num(job.done)} / ${num(job.count)} files` : `${num(job.done)} / ${num(job.count)} files`;
    }
    $('reswrong').textContent = have ? wrong : '';
    $('resused').textContent = have ? `${mb(Math.max(0, used))} used` : '';
  }

  async function download() {
    const files = [...new Set(all().filter(([id]) => picked.has(id)).flatMap(([, , f]) => [...f]))].filter((f) => !have.has(f));
    if (!files.length) return;
    wrong = '';
    navigator.storage?.persist?.().catch(() => {});
    const stop = new AbortController(), halt = new Promise((_, no) => stop.signal.addEventListener('abort', () => no(new Error('cancelled')), { once: true }));
    halt.catch(() => {});
    job = { kind: 'get', stop, ids: new Set(picked), count: files.length, done: 0, total: sum(files), doneBytes: 0, failed: 0, full: false };
    draw();
    let next = 0;
    const one = async (f) => {
      for (let tries = 0; ; tries++) {
        try {
          const { r, saved } = await Promise.race([bring(at + f), halt]);
          if (!r.ok) throw new Error(r.status);
          const done = await Promise.race([saved, halt]);
          if (done !== true) throw done;
          return true;
        } catch (e) {
          if (stop.signal.aborted) return false;
          if (e && e.name === 'QuotaExceededError') { job.full = true; stop.abort(); return false; }
          if (tries) { job.failed++; return false; }
        }
      }
    };
    const runner = async () => {
      while (next < files.length && !stop.signal.aborted) {
        const f = files[next++];
        if (await one(f)) { job.done++; job.doneBytes += size(f); }
        paint();
      }
    };
    await Promise.all(Array.from({ length: RUNNERS }, runner));
    const { full, failed } = job, cancelled = stop.signal.aborted && !full;
    job = null;
    wrong = full ? 'Not enough storage space.' : failed ? `${num(failed)} ${failed === 1 ? 'file' : 'files'} could not be downloaded.` : '';
    draw();
    if (!dialog.open && !cancelled) say(wrong || 'Download finished');
  }

  // deletes the picked groups but not the files of other downloaded groups, or with null the files in no group
  async function remove(ids) {
    wrong = '';
    let drop;
    if (ids) {
      const gone = new Set(), stay = new Set();
      for (const [id, , files] of all()) if (ids.has(id)) for (const f of files) gone.add(f); else if (complete(files)) for (const f of files) stay.add(f);
      drop = [...gone].filter((f) => have.has(f) && !stay.has(f));
    } else drop = [...have].filter((f) => !inGroups().has(f));
    const stop = new AbortController();
    job = { kind: 'delete', stop, count: drop.length, done: 0, total: 0, doneBytes: 0 };
    draw();
    try {
      if (drop.length === have.size) {
        await Promise.all(Array.from({ length: SHARDS }, (_, i) => caches.delete(STORE + i)));
        boxes.length = 0;
        for (const f of have) lost(f);
        have.clear();
        used = 0;
      } else {
        let next = 0;
        await Promise.all(Array.from({ length: 16 }, async () => {
          while (next < drop.length) { const f = drop[next++]; await (await openStore(at + f)).delete(at + f); if (have.delete(f)) { lost(f); used -= bytes(f); } job.done++; paint(); }
        }));
      }
    } catch { wrong = 'Some files could not be deleted.'; }
    job = null;
    if (ids) picked.clear();
    draw();
  }

  /* opening and closing: a sheet from the bottom on a phone, a dialog that grows a little elsewhere */
  const still = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 599px)');
  let motion = null;
  function animate(on) {
    if (motion) motion.cancel();
    const away = still.matches ? { opacity: 0 } : phone.matches ? { transform: 'translateY(100%)' } : { opacity: 0, transform: 'scale(0.96)' }, rest = still.matches ? { opacity: 1 } : phone.matches ? { transform: 'none' } : { opacity: 1, transform: 'none' };
    const timing = { duration: still.matches ? 100 : on ? 260 : 180, easing: on ? 'cubic-bezier(0.05, 0.7, 0.1, 1)' : 'cubic-bezier(0.3, 0, 0.8, 0.15)', fill: on ? 'none' : 'forwards' };
    motion = dialog.animate(on ? [away, rest] : [rest, away], timing);
    dialog.animate(on ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { ...timing, pseudoElement: '::backdrop' });
    return motion.finished.catch(() => {});
  }
  async function show() {
    if (dialog.open) return;
    wrong = job ? wrong : '';
    dialog.showModal();
    const opening = animate(true);
    // the spinner waits a little so a quick load does not flash it
    if (!have) { slow = false; clearTimeout(waiting); waiting = setTimeout(() => { slow = true; slowSince = performance.now(); draw(); }, 150); }
    draw();
    // the lists take a moment to work out: after the dialog is in place
    if (!loading) loading = opening.then(prepare).catch(() => { wrong = 'The file list could not be loaded.'; loading = null; });
    await loading;
    recount();
    clearTimeout(waiting);
    if (slow && have) await new Promise((r) => setTimeout(r, Math.max(0, slowSince + 400 - performance.now())));
    slow = false;
    draw();
    const first = dialog.querySelector('.vresrow');
    if (first && dialog.open && (document.activeElement === $('resclose') || !dialog.contains(document.activeElement))) first.focus();
  }
  let closing = false;
  async function shut() {
    if (!dialog.open || closing) return;
    closing = true;
    await animate(false);
    dialog.close();
    for (const a of dialog.getAnimations({ subtree: false })) a.cancel();
    motion = null;
    closing = false;
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
  // Tab goes round inside the dialog
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const list = [...dialog.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent);
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey ? document.activeElement === first || !dialog.contains(document.activeElement) : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  });
  let outside = false;
  const beyond = (e) => { const r = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  dialog.onpointerdown = (e) => { outside = beyond(e); };
  dialog.onclick = (e) => { if (outside && beyond(e)) shut(); };
  $('resclose').onclick = shut;
  $('resall').onclick = () => {
    const ids = all().map(([id]) => id);
    if (ids.every((id) => picked.has(id))) picked.clear(); else for (const id of ids) picked.add(id);
    draw();
  };
  $('resget').onclick = () => { if (job) { if (job.kind === 'get') job.stop.abort(); } else download(); };
  $('resdel').onclick = () => remove(new Set(picked));
}
