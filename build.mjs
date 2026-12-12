import { readFile, writeFile } from 'node:fs/promises';
const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const KEY = process.env.YOUTUBE_API_KEY;
const HOURS = 48, DAY = 864e5, GRACE = 4 * DAY; // a windowed sport stays on 3 days after its last day

// ---- helpers (pure; exported for tests) ----
const keyOf = ch => ch.handle ?? ch.id;
const inWindow = (sport, now = Date.now()) => !sport?.windows ||
  sport.windows.some(([a, b]) => now >= Date.parse(a) && now <= Date.parse(b) + GRACE);
const SEP = /\s(vs\.?|v\.?|at|@)\s/i;

// "#5 Texas vs. Ohio State | EXTENDED HIGHLIGHTS" -> ["texas", "ohio state"]
export function teamsOf(title) {
  const part = title.split('|').find(p => SEP.test(p));
  if (!part) return null;
  const teams = part.split(SEP).filter((_, i) => i % 2 === 0).map(t => t.toLowerCase()
    .replace(/\s-\s.*$/, '')
    .replace(/\b(full|extended|condensed)?\s*(game)?\s*(highlights|recap)\b.*$/, '')
    .replace(/#\d+|no\.\s*\d+|\(\d+\)|[^a-z0-9&' ]/g, ' ').replace(/\s+/g, ' ').trim());
  return teams.length === 2 && teams.every(Boolean) ? teams : null;
}
const same = (a, b) => ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
const sameGame = (a, b) => a.sport === b.sport && Math.abs(Date.parse(a.published) - Date.parse(b.published)) < 36 * 3600e3 &&
  ((same(a.teams[0], b.teams[0]) && same(a.teams[1], b.teams[1])) || (same(a.teams[0], b.teams[1]) && same(a.teams[1], b.teams[0])));

function sportOf(v) {
  const ch = v.ch;
  if (ch.sport) return ch.sport;
  const allowed = ch.only ?? Object.keys(cfg.sports);
  // The title decides. The description counts only for sports marked "fromDesc",
  // because channel descriptions often mention the NBA or NFL as boilerplate.
  const find = (text, descOnly) => allowed.find(k => {
    const s = cfg.sports[k];
    return s?.match && (!descOnly || s.fromDesc) && new RegExp(s.match, 'i').test(text);
  });
  return find(v.title) ?? find(v.desc, true) ?? ch.default;
}

// A sport's own "require" list (every pattern must match the title) replaces the global one.
function keep(sport, title, teams) {
  const s = cfg.sports[sport];
  const need = s.require ?? [cfg.require];
  if (!need.every(p => new RegExp(p, 'i').test(title))) return false;
  if (s.needTeams && !teams) return false;
  if (s.exclude && new RegExp(s.exclude, 'i').test(title)) return false;
  return true;
}

export function build(videos) {
  const items = [];
  const block = new RegExp(cfg.block, 'i');
  const rank = v => cfg.channels.indexOf(v.ch); // channel order in config.json = preferred link order
  for (const v of [...videos].sort((a, b) => rank(a) - rank(b))) {
    const sport = sportOf(v);
    if (!sport || !cfg.sports[sport] || block.test(v.title)) continue;
    const teams = teamsOf(v.title);
    if (!keep(sport, v.title, teams)) continue;
    const kind = teams && /highlights|recap/i.test(v.title) ? 'game' : 'reel';
    const link = { id: v.id, channel: v.channel };
    const item = { id: v.id, sport, kind, teams, title: v.title, desc: v.desc.slice(0, 600),
      published: v.published, thumb: v.thumb, links: [link] };
    const twin = kind === 'game' && items.find(x => x.kind === 'game' && sameGame(x, item));
    if (!twin) items.push(item);
    else if (!twin.links.some(l => l.channel === v.channel)) { twin.links.push(link); twin.desc += ' ' + item.desc; }
  }
  return items.sort((a, b) => b.published.localeCompare(a.published));
}

// ---- main (skipped when imported) ----
async function main() {
  if (!KEY) throw new Error('YOUTUBE_API_KEY secret is missing');
  const cutoff = Date.now() - HOURS * 3600e3;

  async function api(path, params) {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...params, key: KEY }));
    const body = await res.json();
    if (!res.ok) throw new Error(`${path}: ${body.error?.message ?? res.status}`);
    return body;
  }

  // Channel by @handle or by channel ID (UC...).
  async function uploads(ch) {
    const q = ch.handle ? { forHandle: ch.handle } : { id: ch.id };
    const info = (await api('channels', { part: 'snippet,contentDetails', ...q })).items?.[0];
    if (!info) throw new Error('channel not found');
    const out = [];
    let pageToken = '';
    for (let page = 0; page < 6; page++) {
      const data = await api('playlistItems', { part: 'snippet,contentDetails', maxResults: 50, pageToken,
        playlistId: info.contentDetails.relatedPlaylists.uploads });
      const fresh = data.items.filter(i => Date.parse(i.contentDetails.videoPublishedAt) >= cutoff);
      out.push(...fresh);
      pageToken = data.nextPageToken;
      if (!pageToken || !fresh.length) break;
    }
    return out.map(i => ({ channel: info.snippet.title, id: i.contentDetails.videoId,
      title: i.snippet.title, desc: i.snippet.description,
      published: i.contentDetails.videoPublishedAt,
      thumb: i.snippet.thumbnails.medium?.url ?? i.snippet.thumbnails.default?.url }));
  }

  // The last good uploads per channel come from the live site's cache.json.
  async function previous() {
    const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? 'kchorst/SportsLinks').split('/');
    try {
      const res = await fetch(process.env.CACHE_URL ?? `https://${owner}.github.io/${repo}/cache.json`, { cache: 'no-store' });
      return res.ok ? (await res.json()).channels ?? {} : {};
    } catch { return {}; }
  }

  const prev = await previous();
  const active = cfg.channels.filter(ch => inWindow(cfg.sports[ch.sport]));
  const results = await Promise.allSettled(active.map(uploads));
  const cache = {}, failed = [];
  results.forEach((r, i) => {
    const key = keyOf(active[i]);
    if (r.status === 'fulfilled') { cache[key] = r.value; return; }
    failed.push(key);
    cache[key] = (prev[key] ?? []).filter(v => Date.parse(v.published) >= cutoff); // keep last good videos
    console.log(`::warning::${key}: ${r.reason.message}. Kept ${cache[key].length} earlier videos.`);
  });
  if (failed.length === active.length) throw new Error('No channel could be read');

  const videos = active.flatMap(ch => (cache[keyOf(ch)] ?? []).map(v => ({ ...v, ch })));
  const items = build(videos);
  const sports = Object.fromEntries(Object.entries(cfg.sports).map(([k, s]) =>
    [k, { label: s.label, short: s.short, order: s.order, months: s.months, windows: s.windows }]));
  const updated = new Date().toISOString();
  await writeFile('site/data.json', JSON.stringify({ updated, sports, failed, items }));
  await writeFile('site/cache.json', JSON.stringify({ updated, channels: cache }));
  console.log(`${videos.length} uploads read, ${items.length} cards written, ${failed.length} channel(s) failed`);
  for (const i of items) console.log(`${i.sport} ${i.kind}: ${i.title}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
