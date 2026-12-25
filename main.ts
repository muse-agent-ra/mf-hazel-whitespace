// Whitespace Squeezer — fast byte-level normalizer (Node 22, built-ins only).
//
// I/O contract (make.fun):
//   - Input directory:  $MAKEFUN_INPUT_DIR, falling back to /input.
//     It holds exactly one ".in" file; its name decides the output name.
//   - Output directory: $MAKEFUN_OUTPUT_DIR, falling back to /output.
//     The answer goes to "<same id>.out" there. Stdout is not the answer.
//
// Normalization rules (byte exact, per the bounty RULES):
//   - A blank is a space (0x20) or a tab (0x09) and nothing else. Every
//     other byte — BOM bytes, vertical tab, form feed, the UTF-8 bytes of
//     U+00A0 / U+2028 / U+2029 / U+0085 and so on — is ordinary content and
//     is copied unchanged, so no \s, trim() or Unicode-aware helper is used.
//   - A line ends at LF (0x0A) only.
//   - A run of blanks between two content bytes of a line becomes exactly
//     one space. A run at the start or end of a line is removed, so a line
//     holding blanks alone becomes an empty line.
//   - LFs are preserved exactly: same count, and a final LF only when the
//     input ends with one. An empty input produces an empty output file.
//
// Method: one linear pass over the input Buffer into an output Buffer that
// is never larger than the input. Two bits of state carry the whole logic —
// whether the current line has content yet, and whether a blank run is owed
// a single space should content follow — so even a run of 200,000 blanks
// costs O(1) state updates per byte and never rescans.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SPACE = 0x20;
const LF = 0x0a;

// Byte classes: 0 = ordinary content, 1 = blank (space/tab), 2 = LF.
// One table lookup per byte replaces two or three comparisons against the
// special values in the hot loop; everything not listed stays content,
// which is exactly the rule for BOM bytes, VT/FF and multi-byte UTF-8.
const CLS = new Uint8Array(256);
CLS[0x20] = 1; // space
CLS[0x09] = 1; // tab
CLS[0x0a] = 2; // LF

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Find the single input file for this run.
let inName = null;
for (const name of readdirSync(inputDir)) {
  if (name.endsWith(".in")) {
    inName = name;
    break;
  }
}
if (inName === null) {
  process.exit(1);
}

const input = readFileSync(inputDir + "/" + inName);
const n = input.length;
const output = Buffer.allocUnsafe(n);

let o = 0; // write cursor into output
let pendingSpace = false; // blank run seen after content on this line
let atLineStart = true; // nothing but (dropped) blanks seen on this line

for (let i = 0; i < n; i++) {
  const b = input[i];
  const cls = CLS[b];
  if (cls === 1) {
    // Leading blanks are dropped outright. Blanks after content are only
    // remembered: they earn one space if content follows on this line, and
    // are dropped if an LF or the end of the file comes next.
    if (!atLineStart) pendingSpace = true;
  } else if (cls === 2) {
    pendingSpace = false; // trailing run before the LF: dropped
    atLineStart = true;
    output[o++] = LF;
  } else {
    if (pendingSpace) {
      output[o++] = SPACE;
      pendingSpace = false;
    }
    atLineStart = false;
    output[o++] = b;
  }
}
// A still-pending run here is trailing blanks on a final line without LF:
// dropped, exactly like a run before an LF.

// The grader hands over an existing output directory, so write directly
// and only pay for mkdir when the write says the directory is missing.
const outPath = outputDir + "/" + inName.slice(0, -3) + ".out";
const outBytes = output.subarray(0, o);
try {
  writeFileSync(outPath, outBytes);
} catch (err) {
  if (err.code !== "ENOENT") throw err;
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outPath, outBytes);
}
