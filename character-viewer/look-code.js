/* The code in share links and saved file names. People keep these, so a code must open the same look forever:
   - it holds the game's own item and motion numbers, never a position in a list
   - never change the field sizes below; a new field needs a new head size, told apart by its length
   tools/viewer_codes_test.mjs checks this against codes made earlier.
   Layout: 1 | race 2 bits | gender 1 | pose 14 | wall 10 | floor 10 | 27 per item id, written in 0-9A-Za-z.
   Wall and floor count from the first room item id, plus 1; both 0 = no room.
   Hair and face add 40 bits after the floor, only when they differ from the starting ones: style 10 | extra piece 9 (0 = none) | colour 7 | face id 14.
   A DEM in Machina form adds 1 bit (always 1) between the floor and the hair; its parts are items like the rest, which keeps every older code as it was.
   A partner shown without its character adds ALONE to the pose number, which stays far below it.
   Passengers of a mount follow as codes of their own after a '-', with no room, and their seat number (1-4) in the place of the pose.
   Codes from before the rooms have an 8-bit scene instead (0 = no scene) and are still read. */
export const ALONE = 16000;
// pose 25 was offered as the first attack but is the game's idle looking right: it opens the attack it was meant to be
export const poseNumber = (n) => (n % ALONE === 25 ? n + 1 : n);
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', HEAD_BITS = 38, HAIR_HEAD_BITS = 78, OLD_HEAD_BITS = 26, ITEM_BITS = 27;
const FORM_HEAD_BITS = HEAD_BITS + 1, FORM_HAIR_HEAD_BITS = HAIR_HEAD_BITS + 1;

// `head` is { hair, tail, hue, face }, left out for the starting hair and face; `machina` only for a DEM in Machina form
export function writeCode({ race, gender, pose, wall, floor, machina, items, head }) {
  let n = 1n, code = '';
  const put = (v, bits) => {
    if (!Number.isInteger(v) || v < 0 || v >= 2 ** bits) throw new Error(`${v} does not fit the share code`);
    n = (n << BigInt(bits)) | BigInt(v);
  };
  put(race, 2); put(gender, 1); put(pose, 14); put(wall, 10); put(floor, 10);
  if (machina) put(1, 1);
  if (head) { put(head.hair, 10); put(head.tail + 1, 9); put(head.hue, 7); put(head.face, 14); }
  for (const id of [...items].sort((a, b) => a - b)) put(id, ITEM_BITS);
  for (; n; n /= 62n) code = DIGITS[n % 62n] + code;
  return code;
}

export function readCode(code) {
  if (!/^[0-9A-Za-z]{4,200}$/.test(code)) throw new Error('bad code');
  let n = 0n;
  for (const c of code) n = n * 62n + BigInt(DIGITS.indexOf(c));
  // the five head sizes leave different remainders, so the length tells them apart
  const size = n.toString(2).length, bits = [OLD_HEAD_BITS, HEAD_BITS, HAIR_HEAD_BITS, FORM_HEAD_BITS, FORM_HAIR_HEAD_BITS].find((b) => size >= b && (size - b) % ITEM_BITS === 0), old = bits === OLD_HEAD_BITS, count = (size - bits) / ITEM_BITS;
  if (!Number.isInteger(count) || count < 0 || count > 20) throw new Error('bad code');
  const take = (bits) => { const v = Number(n & ((1n << BigInt(bits)) - 1n)); n >>= BigInt(bits); return v; };
  const items = Array.from({ length: count }, () => take(ITEM_BITS)).reverse();
  let head;
  if (bits === HAIR_HEAD_BITS || bits === FORM_HAIR_HEAD_BITS) { const face = take(14), hue = take(7), tail = take(9) - 1; head = { hair: take(10), tail, hue, face }; }
  const machina = (bits === FORM_HEAD_BITS || bits === FORM_HAIR_HEAD_BITS) && take(1) === 1;
  // an old scene becomes the starting room (undefined), no scene stays no room
  const [floor, wall] = old ? (take(8) ? [undefined, undefined] : [0, 0]) : [take(10), take(10)];
  const pose = take(14), gender = take(1), race = take(2);
  return { race, gender, pose, wall, floor, ...(machina && { machina }), items, ...(head && { head }) };
}

// `party` is a list of { seat, race, gender, items, head }
export function writeGroup(look, party) {
  return [writeCode(look), ...party.map(({ seat, ...who }) => writeCode({ ...who, pose: seat, wall: 0, floor: 0 }))].join('-');
}

export function readGroup(code) {
  const [first, ...rest] = code.split('-');
  if (rest.length > 4) throw new Error('bad code');
  return { look: readCode(first), party: rest.map((c) => { const { race, gender, pose, machina, items, head } = readCode(c); return { seat: pose, race, gender, ...(machina && { machina }), items, ...(head && { head }) }; }) };
}
