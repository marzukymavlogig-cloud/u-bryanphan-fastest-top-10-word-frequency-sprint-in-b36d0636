// Top-10 word frequency, fastest-entry style.
//
// Input spec (from the bounty rules): ASCII text made only of lowercase
// words (a-z) separated by whitespace (space, tab, LF, CR). So every byte
// is either a letter (> 96) or whitespace (< 97) -- the scan relies on
// exactly that, nothing else.
//
// Approach: one pass over the raw Buffer, no string is allocated per word.
// Words are counted in a custom open-addressing hash table over the bytes:
// each slot stores (hash, start offset, length, count) in one Int32Array.
// The hash samples the first, quarter, middle and last byte plus the
// length; it only picks a bucket. Identity is always confirmed by an
// exact byte comparison against the stored occurrence (native
// Buffer.compare for long words), so hash collisions -- including the
// crafted ones in the hidden tests -- can never merge two words.
// The best ten are then selected from the distinct slots in one pass,
// ordered by count descending, then word ascending byte by byte, which
// resolves ties at the 10th place exactly.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// Grading: the only file in /input is <id>.in, answer goes to
// /output/<id>.out. The MAKEFUN_*_DIR fallbacks are for the kit's local
// process driver, which mounts nothing; optional argv paths exist only
// for manual local testing.
const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const inPath = process.argv[2] ?? inDir + '/' + readdirSync(inDir)[0];
const outPath = process.argv[3] ??
  outDir + '/' + inPath.slice(inPath.lastIndexOf('/') + 1).replace(/\.in$/, '.out');

const buf = readFileSync(inPath);
const n = buf.length;

// Size the table from the file size so the common case never rehashes;
// it still grows (rehashing from stored hashes) if distinct words are
// denser than expected.
let cap = 1024;
const target = Math.max(1024, (n / 5) | 0);
while (cap < target) cap <<= 1;
let mask = cap - 1;
let table = new Int32Array(cap * 4); // per slot: hash, start, length, count
// Slot indices that hold a word; the table grows at 65% load, so this
// never needs more than 70% of cap entries.
let distinct = new Int32Array((cap * 0.7) | 0);
let dcount = 0;

let i = 0;
while (i < n) {
  while (i < n && buf[i] < 97) i++;       // skip whitespace
  if (i >= n) break;
  const s = i;
  while (i < n && buf[i] > 96) i++;       // scan the word
  const len = i - s;

  let h = Math.imul(len, 2654435761);
  h ^= buf[s] | (buf[s + (len >> 2)] << 8) |
       (buf[s + (len >> 1)] << 16) | (buf[i - 1] << 24);
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;

  let idx = h & mask;
  for (;;) {
    const o = idx << 2;
    const cnt = table[o + 3];
    if (cnt === 0) {
      table[o] = h;
      table[o + 1] = s;
      table[o + 2] = len;
      table[o + 3] = 1;
      distinct[dcount++] = idx;
      if (dcount > cap * 0.65) {
        const old = table;
        const oldCap = cap;
        cap <<= 1;
        mask = cap - 1;
        table = new Int32Array(cap * 4);
        distinct = new Int32Array((cap * 0.7) | 0);
        dcount = 0;
        for (let j = 0; j < oldCap; j++) {
          const oo = j << 2;
          if (old[oo + 3] !== 0) {
            let ni = old[oo] & mask;
            while (table[(ni << 2) + 3] !== 0) ni = (ni + 1) & mask;
            const no = ni << 2;
            table[no] = old[oo];
            table[no + 1] = old[oo + 1];
            table[no + 2] = old[oo + 2];
            table[no + 3] = old[oo + 3];
            distinct[dcount++] = ni;
          }
        }
      }
      break;
    }
    if (table[o] === h && table[o + 2] === len) {
      const os = table[o + 1];
      let same = true;
      if (len <= 16) {
        for (let k = 0; k < len; k++) {
          if (buf[os + k] !== buf[s + k]) { same = false; break; }
        }
      } else {
        same = buf.compare(buf, s, i, os, os + len) === 0;
      }
      if (same) {
        table[o + 3] = cnt + 1;
        break;
      }
    }
    idx = (idx + 1) & mask;
  }
}

// Select the top 10 distinct words: count descending, then the word
// itself ascending byte by byte (a prefix word comes before its
// extensions). Insertion into a fixed 10-slot list; most candidates are
// rejected by one comparison against the current 10th entry, and ties
// at the boundary are decided by the full word comparison, never by
// arrival order.
const topC = new Int32Array(10);
const topS = new Int32Array(10);
const topL = new Int32Array(10);
let tcount = 0;

function cmpWord(s1, l1, s2, l2) {
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d !== 0) return d;
  }
  return l1 - l2;
}

for (let d = 0; d < dcount; d++) {
  const o = distinct[d] << 2;
  const c = table[o + 3];
  const s = table[o + 1];
  const l = table[o + 2];
  if (tcount === 10) {
    const lc = topC[9];
    if (c < lc || (c === lc && cmpWord(s, l, topS[9], topL[9]) > 0)) continue;
  }
  let j = tcount < 10 ? tcount : 9;
  while (j > 0) {
    const pc = topC[j - 1];
    if (c > pc || (c === pc && cmpWord(s, l, topS[j - 1], topL[j - 1]) < 0)) {
      if (j < 10) {
        topC[j] = pc;
        topS[j] = topS[j - 1];
        topL[j] = topL[j - 1];
      }
      j--;
    } else break;
  }
  topC[j] = c;
  topS[j] = s;
  topL[j] = l;
  if (tcount < 10) tcount++;
}

let out = '';
for (let j = 0; j < tcount; j++) {
  out += buf.toString('latin1', topS[j], topS[j] + topL[j]) + ' ' + topC[j] + '\n';
}
writeFileSync(outPath, out);
