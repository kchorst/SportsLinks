import { readFile, writeFile } from 'node:fs/promises';
const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const KEY = process.env.YOUTUBE_API_KEY;
if (!KEY) throw new Error('YOUTUBE_API_KEY secret is missing');
const cutoff = Date.now() - 48 * 3600e3;

async function api(path, params) {
  const url = `https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...params, key: KEY });
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: ${body.error?.message ?? res.status}`);
  return body;
}

async function uploads(ch) {
  const info = (await api('channels', { part: 'snippet,contentDetails', forHandle: ch.handle })).items?.[0];
  if (!info) throw new Error(`channel @${ch.handle} not found`);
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
  return out.map(i => ({ ch, channel: info.snippet.title, id: i.contentDetails.videoId,
    title: i.snippet.title, desc: i.snippet.description,
    published: i.contentDetails.videoPublishedAt,
    thumb: i.snippet.thumbnails.medium?.url ?? i.snippet.thumbnails.default?.url }));
}

function sportOf(v) {
  if (v.ch.sport) return v.ch.sport;
  // Men's college basketball is not covered; keep it out of every tab.
  if (new RegExp(cfg.ignore, 'i').test(v.title)) return undefined;
  // The title decides. The description counts only for sports marked "fromDesc",
  // because channel descriptions often mention the NBA or NFL as boilerplate.
  const found = (text, descOnly) => Object.entries(cfg.sports)
    .find(([, s]) => (!descOnly || s.fromDesc) && new RegExp(s.match, 'i').test(text))?.[0];
  return found(v.title) ?? found(v.desc, true);
}

// "#5 Texas vs. Ohio State | EXTENDED HIGHLIGHTS" -> ["texas", "ohio state"]
export function teamsOf(title) {
  const part = title.split('|').find(p => /\s(vs\.?|at|@)\s/i.test(p));
  if (!part) return null;
  const teams = part.split(/\s(?:vs\.?|at|@)\s/i).map(t => t.toLowerCase()
    .replace(/\b(full|extended|condensed)?\s*(game)?\s*(highlights|recap)\b.*$/, '')
    .replace(/#\d+|no\.\s*\d+|\(\d+\)|[^a-z0-9&' ]/g, ' ').replace(/\s+/g, ' ').trim());
  return teams.length === 2 && teams.every(Boolean) ? teams : null;
}
const same = (a, b) => ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
const sameGame = (a, b) => a.sport === b.sport && Math.abs(Date.parse(a.published) - Date.parse(b.published)) < 36 * 3600e3 &&
  ((same(a.teams[0], b.teams[0]) && same(a.teams[1], b.teams[1])) || (same(a.teams[0], b.teams[1]) && same(a.teams[1], b.teams[0])));

export function build(videos) {
  const items = [];
  const block = new RegExp(cfg.block, 'i');
  // channel order in config.json = preferred link order
  const rank = v => cfg.channels.indexOf(v.ch);
  for (const v of [...videos].sort((a, b) => rank(a) - rank(b))) {
    const sport = sportOf(v);
    if (!sport || block.test(v.title) || !/highlights|recap|best plays|\bpoints\b/i.test(v.title)) continue;
    const teams = teamsOf(v.title);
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

const results = await Promise.allSettled(cfg.channels.map(uploads));
const warnings = results.flatMap((r, i) => r.status === 'rejected' ? [`@${cfg.channels[i].handle}: ${r.reason.message}`] : []);
warnings.forEach(w => console.log('::warning::' + w));
if (warnings.length === cfg.channels.length) throw new Error('No channel could be read');
const videos = results.flatMap(r => r.value ?? []);
const items = build(videos);
await writeFile('site/data.json', JSON.stringify({ updated: new Date().toISOString(), sports: cfg.sports, items }));
console.log(`${videos.length} uploads read, ${items.length} cards written`);
for (const i of items) console.log(`${i.sport} ${i.kind}: ${i.title}`);
