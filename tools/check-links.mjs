/* Finds dead links in data.js. Run from the repo root, with Node 21 or newer:

     node tools/check-links.mjs

   It only reads data.js and prints a report. Nothing is changed. */

import { readFileSync } from 'node:fs';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

const SITES_AT_ONCE = 40;
const TIMEOUT = 12000;

// Node gives up on an address after 250 ms, which fails far away sites that are fine.
setDefaultAutoSelectFamilyAttemptTimeout(4000);

const source = readFileSync('scripts/data.js', 'utf8');
const { blogroll, bookmarks } = new Function(`${source}; return { blogroll, bookmarks };`)();
const links = [...blogroll, ...bookmarks];

async function check({ url }) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: '*/*' },
    });
    await response.body?.cancel();
    if (response.ok) return { group: 'ok' };
    if (response.status === 404 || response.status === 410) return { group: 'dead', why: response.status };
    return { group: 'unsure', why: response.status };
  } catch (error) {
    const why = error.cause?.code || error.name;
    return { group: why === 'ENOTFOUND' ? 'dead' : 'unsure', why: why === 'ENOTFOUND' ? 'site is gone' : why };
  }
}

const report = { ok: [], dead: [], unsure: [] };
// One link at a time per site, so no site sees a burst and starts refusing.
const sites = Object.values(Object.groupBy(links.map((link, i) => ({ ...link, i })), ({ url }) => new URL(url).hostname));
sites.sort((a, b) => b.length - a.length);
let done = 0;
await Promise.all(Array.from({ length: SITES_AT_ONCE }, async () => {
  for (let site; (site = sites.shift());) {
    for (const link of site) {
      let result = await check(link);
      if (result.group !== 'ok' && result.why !== 403) result = await check(link);   // one retry, in case it was a blip
      report[result.group].push({ ...link, why: result.why });
      if (process.stderr.isTTY) process.stderr.write(`\r${++done}/${links.length}`);
    }
  }
}));
if (process.stderr.isTTY) process.stderr.write('\r');

function print(heading, list) {
  console.log(`\n${heading} (${list.length})`);
  for (const { title, url, why } of list.sort((a, b) => a.i - b.i)) console.log(`  [${why}] ${title}\n      ${url}`);
}
console.log(`${report.ok.length} of ${links.length} links work.`);
print('Dead: try https://web.archive.org/web/ in front of the address', report.dead);
print('Unsure: the site blocked the check, was slow or had an error, so open these yourself', report.unsure);
