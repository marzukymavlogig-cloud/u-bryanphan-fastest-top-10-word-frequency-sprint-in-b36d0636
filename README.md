# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/marzukymavlogig-cloud/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/marzukymavlogig-cloud/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Bounty: https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636

## Task

`main.ts` (Node 22, standard library only) reads the only file in
`/input/<id>.in` — ASCII text of lowercase words `a-z` separated by
whitespace (space, tab, LF, CR) — and writes the 10 most frequent words
to `/output/<id>.out`, one per line as `<word> <count>`, sorted by count
descending then word lexicographically ascending. Fewer than 10 distinct
words: all of them are written. Lowest CPU time wins.

## Approach

- One pass over the raw `Buffer`; no string is allocated per word and
  there is no regex/split. The spec guarantees every byte is either a
  letter (`> 96`) or whitespace (`< 97`), so the scan is two tight loops.
- Counting uses a custom open-addressing hash table over the bytes. Each
  slot stores `(hash, start, length, count)` in a single `Int32Array`;
  the table is sized from the file size and grows by rehashing from the
  stored hashes if distinct words are denser than expected.
- The hash samples the first, quarter, middle and last byte plus the
  length and only chooses a bucket. Identity is always confirmed by an
  exact byte comparison against the stored occurrence (native
  `Buffer.compare` for words over 16 bytes), so crafted hash collisions
  can never merge two different words, and words of any length (the
  hidden tests reach 3,000 letters) and counts past 65,535 are exact.
- The top 10 are selected from the distinct slots in one pass with
  insertion into a fixed 10-slot list, ordered by count descending then
  word ascending byte by byte — ties at the 10th place are decided by
  the full word, never by arrival order, and there is no full sort.

## Local timing

Measured on the build machine (shared CPU, so treat as indicative):

- Public practice input (1.37 MB, 209,644 words): ~11.5 ms best
  in-process for the counting logic; ~187 ms median for a cold
  `node main.ts` process, dominated by Node start-up in this
  environment.
- Synthetic ~50.6 MB input (practice text repeated 37x): ~877 ms best /
  ~949 ms median cold process, output verified.
- Correctness: all 4 public examples match the kit references, plus a
  local suite of 73 cases against a naive reference (ties at rank 10,
  fewer than 10 distinct, empty/whitespace-only, CRLF/CR/tab runs, no
  trailing newline, `constructor`, 3,000-letter words, counts over
  65,535, and 60 randomized fuzz inputs) — all passed.

## Run

Grading layout (reads `/input/<id>.in`, writes `/output/<id>.out`):

```sh
node main.ts
```

Local check with explicit paths:

```sh
node main.ts sample.in sample.out
cat sample.out
```
