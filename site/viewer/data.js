// Opens the data file written by tools/viewer_export.py (pack_items, pack_parts), also used by tools/viewer_codes_test.mjs
const flags = (bits, n) => Array.from({ length: n }, (_, i) => bits >> i & 1);

export function openData(raw) {
  const items = {}, tint = new Set(raw.tint), rows = new Map(), anims = new Map(Object.entries(raw.anims).map(([k, v]) => [k, new Set(v.split(' '))]));
  for (const [id, name, type, races, genders, jobs, icon, motion, covers, look] of raw.items.rows) {
    const [slot, ...also] = raw.items.covers[covers];
    items[id] = { name, find: name.toLowerCase(), type: raw.items.types[type], slot, covers: also, races: flags(races, 4), genders: flags(genders, 2), jobs: raw.items.jobs[jobs], icon, motion,
      look: Object.fromEntries(look.split('|').map((x) => { const at = x.indexOf(':'); return at < 0 ? [x, 'null'] : [x.slice(0, at), x.slice(at + 1)]; })) };
  }
  return { ...raw, items,
    // the shape, motion name and textures of a part code such as 01_03_40_51
    part(code) {
      const cut = code.lastIndexOf('_'), prefix = code.slice(0, cut), colour = code.slice(cut + 1);
      if (!raw.parts[prefix]) return undefined;
      if (!rows.has(prefix)) rows.set(prefix, new Map(raw.parts[prefix].flatMap((r) => r[3].split(' ').map((c) => [c, r]))));
      const row = rows.get(prefix).get(colour);
      return row && { as: row[0] || prefix, geo: row[1] || prefix, tex: Object.fromEntries(Object.entries(row[2]).map(([mesh, [t, line]]) => [mesh, [t.replace('*', colour), line]])) };
    },
    // is this part drawn in the wearer's hair colour?
    tinted: (code) => code.endsWith('_00') && tint.has(code.slice(0, -3)),
    moves: (as, motion) => anims.has(as) && anims.get(as).has(motion),
    // the file of an asset; a file that was replaced has a new name
    file: (path) => raw.moved[path] || path };
}
