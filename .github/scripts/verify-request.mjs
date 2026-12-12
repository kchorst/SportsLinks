// Checks a sport request: valid fields, channel exists, posted in the last 30 days.
// Pass: label "verified" + a comment for the owner. Fail: close with the reason.
import { execFileSync } from 'node:child_process';

const KEY = process.env.YOUTUBE_API_KEY, N = process.env.ISSUE_NUMBER, body = process.env.ISSUE_BODY ?? '';
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' });

// Same rules as the page.
const SPORT_RE = /^(?=.{3,30}$)[A-Za-z]+(?: [A-Za-z]+)*$/;
function parseChannel(text) {
  const t = text.trim();
  const m = t.match(/youtube\.com\/(@[A-Za-z0-9._-]{3,30}|channel\/UC[A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/);
  if (m) return { channel: m[1].startsWith('@') ? m[1] : m[1].slice('channel/'.length) };
  const h = t.match(/(?:^|\s)(@[A-Za-z0-9._-]{3,30})(?=\s|$)/);
  if (h && !/https?:|youtu\.be|\.com\//i.test(t)) return { channel: h[1] };
  if (/youtu\.be\/|youtube\.com\/(watch|playlist|shorts|live|embed)|[?&](v|list)=/i.test(t)) return { error: 'That looks like a video or playlist, not a channel.' };
  return { error: 'The channel must be an @handle or a YouTube channel link.' };
}
const field = name => body.match(new RegExp(`###\\s+${name}\\s*\\n+([\\s\\S]*?)(?=\\n###|$)`))?.[1].trim() ?? '';

// Acronyms only for well-known sports; otherwise the full word.
const KNOWN = { 'formula 1': 'F1', 'formula one': 'F1', f1: 'F1', nascar: 'NASCAR', wnba: 'WNBA', ufc: 'UFC', pga: 'PGA', atp: 'ATP', wta: 'WTA' };
const suggest = s => KNOWN[s.toLowerCase()] ?? s.replace(/\b\w/g, c => c.toUpperCase());

function reject(why) {
  gh('issue', 'close', N, '--reason', 'not planned', '--comment', `Closed automatically: ${why}\n\nOpen a new request if you want to try again.`);
  console.log('rejected:', why);
  process.exit(0);
}
async function api(path, params) {
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...params, key: KEY }));
  const j = await res.json();
  if (!res.ok) throw new Error(j.error?.message ?? res.status);
  return j;
}

gh('label', 'create', 'sport-request', '--color', '1D76DB', '--description', 'Request to add a sport', '--force');
gh('issue', 'edit', N, '--add-label', 'sport-request');

const sport = field('Sport').replace(/\s+/g, ' ');
if (!SPORT_RE.test(sport)) reject('the sport must be 3 to 30 letters.');
const parsed = parseChannel(field('Channel'));
if (parsed.error) reject(parsed.error);

const q = parsed.channel.startsWith('@') ? { forHandle: parsed.channel } : { id: parsed.channel };
const info = (await api('channels', { part: 'snippet,contentDetails', ...q })).items?.[0];
if (!info) reject(`no YouTube channel was found for ${parsed.channel}.`);
const vids = (await api('playlistItems', { part: 'snippet,contentDetails', maxResults: 10, playlistId: info.contentDetails.relatedPlaylists.uploads })).items ?? [];
const recent = vids.filter(v => Date.parse(v.contentDetails.videoPublishedAt) >= Date.now() - 30 * 864e5);
if (!recent.length) reject(`the channel “${info.snippet.title}” has not posted in the last 30 days.`);

gh('label', 'create', 'verified', '--color', '2DA44E', '--description', 'Channel exists and is active', '--force');
gh('issue', 'edit', N, '--add-label', 'verified');
gh('issue', 'comment', N, '--body', [
  '**Verified automatically.** The owner decides next.',
  '',
  `- Sport: ${sport}`,
  `- Channel: ${info.snippet.title} (${parsed.channel})`,
  `- Suggested label: ${suggest(sport)}`,
  `- Videos in the last 30 days (of the latest 10): ${recent.length}`,
  '- Recent titles:',
  ...recent.slice(0, 5).map(v => `  - ${v.snippet.title.replace(/[\r\n]+/g, ' ')}`),
].join('\n'));
console.log('verified', sport, parsed.channel);
