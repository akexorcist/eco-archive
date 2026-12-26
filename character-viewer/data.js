// Opens the data file written by tools/viewer_export.py (pack_items, pack_parts), also used by tools/viewer_codes_test.mjs
const flags = (bits, n) => Array.from({ length: n }, (_, i) => bits >> i & 1);

export function openData(raw) {
  const items = {}, tint = new Set(raw.tint), rows = new Map(), anims = new Map(Object.entries(raw.anims).map(([k, v]) => [k, new Set(v.split(' '))]));
  for (const [id, name, type, races, genders, jobs, icon, motion, covers, look] of raw.items.rows) {
    const [slot, ...also] = raw.items.covers[covers];
    items[id] = { name, find: name.toLowerCase(), type: raw.items.types[type], slot, covers: also, races: flags(races, 4), genders: flags(genders, 2), jobs: raw.items.jobs[jobs], icon, motion,
      look: Object.fromEntries(look.split('|').map((x) => { const at = x.indexOf(':'); return at < 0 ? [x, 'null'] : [x.slice(0, at), x.slice(at + 1)]; })) };
  }
  // the shape, motion name and textures of a part code such as 01_03_40_51
  function part(code) {
    const cut = code.lastIndexOf('_'), prefix = code.slice(0, cut), colour = code.slice(cut + 1);
    if (!rows.has(prefix) && raw.parts[prefix]) rows.set(prefix, new Map(raw.parts[prefix].flatMap((r) => r[3].split(' ').map((c) => [c, r]))));
    const row = rows.has(prefix) && rows.get(prefix).get(colour);
    // a race model (02 to 07) without its own version borrows the shared part of its gender (`from` names that part's own motions)
    if (!row && /^0[2-7]_/.test(code)) { const p = part(`0${+code.slice(0, 2) % 2}${code.slice(2)}`); return p && { ...p, as: code.slice(0, 2) + p.as.slice(2), from: p.from || p.as }; }
    return row ? { as: row[0] || prefix, geo: row[1] || prefix, tex: Object.fromEntries(Object.entries(row[2]).map(([mesh, [t, line]]) => [mesh, [t.replace('*', colour), line]])) } : undefined;
  }
  return { ...raw, items, part,
    // is this part drawn in the wearer's hair colour?
    tinted: (code) => code.endsWith('_00') && tint.has(code.slice(0, -3)),
    moves: (as, motion) => anims.has(as) && anims.get(as).has(motion),
    // the file of an asset; a file that was replaced has a new name
    file: (path) => raw.moved[path] || path };
}

// the files of an effect: [shapes, textures]
export function effectFiles(tree, geos = new Set(), texs = new Set()) {
  for (const n of tree) {
    if (n.g) { geos.add(n.g[0]); for (const [t] of Object.values(n.g[1])) texs.add(t); }
    if (n.s) texs.add(n.s[0]);
    if (n.c) effectFiles(n.c, geos, texs);
  }
  return [[...geos], [...texs]];
}
