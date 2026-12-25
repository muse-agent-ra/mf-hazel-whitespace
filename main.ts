// Whitespace Squeezer — fast byte-level normalizer.
//
// Reads the single .in file in MAKEFUN_INPUT_DIR (default /input) and writes
// the normalized bytes to the same-named .out file in MAKEFUN_OUTPUT_DIR
// (default /output).
//
// Rules (byte exact):
//   - A blank is a space (0x20) or a tab (0x09); nothing else is a blank.
//   - A line ends at LF (0x0A) only.
//   - A run of blanks inside a line becomes one space (0x20).
//   - A run of blanks at the start or end of a line is removed, so a line
//     holding blanks alone becomes an empty line.
//   - Every other byte (BOM bytes included) is copied unchanged, and the
//     number of LFs is preserved exactly, including a missing final LF.
//   - An empty input produces an empty output file.
//
// The transform is a single pass over the input bytes into an output buffer
// that is never larger than the input, so it is linear even for runs of
// hundreds of thousands of blanks.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const SPACE = 0x20;
const TAB = 0x09;
const LF = 0x0a;

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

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

const input = readFileSync(join(inputDir, inName));
const n = input.length;
const output = Buffer.allocUnsafe(n);

let o = 0; // write position
let pendingSpace = false; // a blank run seen after content on this line
let atLineStart = true; // no content byte written yet on this line

for (let i = 0; i < n; i++) {
  const b = input[i];
  if (b === SPACE || b === TAB) {
    // Blanks at a line start are dropped outright; blanks after content are
    // remembered and become a single space only if content follows.
    if (!atLineStart) pendingSpace = true;
  } else if (b === LF) {
    // A pending run before an LF is trailing blanks: drop it.
    pendingSpace = false;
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
// A pending run at end of file is trailing blanks on the last line: dropped.

mkdirSync(outputDir, { recursive: true });
const outName = inName.slice(0, -3) + ".out";
writeFileSync(join(outputDir, outName), output.subarray(0, o));
