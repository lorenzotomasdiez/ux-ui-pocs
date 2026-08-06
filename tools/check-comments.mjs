#!/usr/bin/env node
/*
 * check-comments.mjs - Catch orphaned block-comment continuation lines.
 *
 * This exists because the same edit artefact has now shipped twice in this
 * repository. Rewriting a long `/* ... *\/` comment and leaving the old
 * terminator in the middle produces something like:
 *
 *     * some prose
 *    *\/
 *     * more prose that used to be inside the comment
 *    *\/
 *
 * which is legal-ish nonsense. In JavaScript it is a syntax error and the whole
 * module fails to parse, which is loud. In CSS it is not: the parser discards
 * until it finds a brace, silently eating the next rule and leaving a page that
 * renders, looks nearly right, and is missing one declaration block. Study 05
 * lost a module to this and study 06 lost `.mark__tag` to it, and in the CSS
 * case it survived a screenshot review because a missing background is not
 * obviously a missing background.
 *
 * Neither eslint nor stylelint is installed here and adding a toolchain to a
 * repository of six static pages to catch one mistake is the wrong trade. This
 * is thirty lines and it catches exactly that mistake.
 *
 *   node tools/check-comments.mjs
 *
 * Exits non-zero and prints file:line on the first offence.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const EXT = /\.(css|js|mjs)$/;
const SKIP = new Set(['node_modules', '.git', 'frames', 'build']);

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (EXT.test(name)) out.push(path);
  }
  return out;
};

const problems = [];

for (const path of walk(ROOT)) {
  /* Line-oriented on purpose. A proper tokeniser would also have to understand
     strings, regex literals and template literals to know whether a `/*` is
     real, and the failure being hunted is strictly a line-shape one. */
  let inside = false;
  readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
    const trimmed = line.trim();
    const opens = trimmed.includes('/*');
    const closes = trimmed.includes('*/');
    /* `* { box-sizing: border-box }` is a universal selector, not a stray
       comment line, and every stylesheet in this repo opens with one. A brace
       or a semicolon means the line is code. */
    const isCode = trimmed.includes('{') || trimmed.includes(';');
    if (!inside && !isCode && /^\*(\s|$)/.test(trimmed) && !opens) {
      problems.push(`${relative(ROOT, path)}:${i + 1}: comment continuation outside a comment`);
    }
    if (opens && !closes) inside = true;
    else if (closes) inside = false;
  });
}

if (problems.length) {
  console.error(`${problems.length} orphaned comment line(s):`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`comments ok (${walk(ROOT).length} files)`);
