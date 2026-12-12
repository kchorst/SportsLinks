# Sports Links

**Recent sports highlights on one page, so you don’t have to search for each game.**

### [Open Sports Links](https://kchorst.github.io/SportsLinks/)

Covers NBA, NFL, MLB, NHL, NCAAF (college football), NCAAM (men’s college basketball), NCAAW (women’s college basketball), MLS, EPL (English Premier League) and the FIFA World Cup, using videos on YouTube. Works on phone and computer. No account needed.

## Getting started
1. Tick the sports you want, then tap **Done**. Tap **Sports & favorites** to change them later.
2. Choose **24h** or **48h** to set how far back to look.
3. Tap a video to watch it on YouTube.

## What you can do
- **Watched games disappear.** Tap **Undo** right away to bring one back.
- **Save for later** keeps a video in the **Saved** tab, even after 48 hours.
- **NEW** marks games posted since your last visit.
- **Mark all watched** clears every game in the current tab at once. **Undo** brings them back.
- **Install as an app:** on Android or desktop Chrome use the **Install as an app** link at the bottom. On iPhone or iPad tap Share, then Add to Home Screen.
- **Copy link** copies the YouTube address. The button shows **Copied ✓** for a moment.
- **Tabs** show one sport at a time, with a count of videos waiting. Hover or long-press a sport button for its full name. Sports out of season are dimmed. The World Cup appears only during a tournament. **Favorites** and **Saved** sit on the right when they have something in them.
- **Favorites** gathers your teams and players in their own tab, outlined in gold.

## Adding favorites
Tap **Sports & favorites**, then under **Favorites** type a name, choose Player or Team and a sport, and tap **Add**. Tap the × on a favorite to remove it. Pick **Another sport…** if we don’t carry yours; you can then suggest it.

A player is starred when the video’s title or description names them. That doesn’t always mean they played. Highlight reels of your favorite players also appear.

## Requesting a sport
Tap **Don’t see your sport?** in the sports panel. Enter the sport (3 to 30 letters) and a YouTube channel that posts its highlights (`@handle` or a channel link). This opens a GitHub issue, so you need a free GitHub account. Your page shows **Requested, pending** until the sport is added.

## Good to know
- The list refreshes about every 30 minutes, sometimes later. “Last updated” is at the bottom of the page. A notice appears at the top only if something went wrong.
- A game may be missing if the channels followed haven’t posted it.
- Titles and thumbnails can reveal results.
- Your sports, favorites and saved videos stay in this browser. They don’t carry over to other devices.

## For the owner
- **Files:** `site/index.html` (page), `build.mjs` (reads YouTube, writes `site/data.json` and `site/cache.json`), `config.json` (sports, channels, filters), `.github/workflows/` (update, verify request), `.github/ISSUE_TEMPLATE/` (request form).
- **Add a sport (approve a request):** add an entry under `sports` in `config.json` (`label` full name, `short` shown on buttons, `months`, `match` regex on titles, optional `require` list, `needTeams`, `exclude`, `windows`) and a channel under `channels` (`{"handle": "x", "sport": "key"}` or `{"id": "UC…"}`; use `only` and `default` for a channel that covers several sports). Pro-style acronym only for well-known sports.
- **World Cup dates:** `windows` is a list of `[start, end]` dates. Add the 2030 men’s tournament when announced.
- **A failing channel** keeps its last good videos and is named in the page notice. A failed run opens a GitHub issue labelled `update-failed` and closes it on recovery.
- **Requests:** the *Verify sport request* workflow labels good ones `verified` and closes bad ones. Filter issues on `verified`.
- **Secrets:** `YOUTUBE_API_KEY` in the repo’s Actions secrets. Quota use is about 2 to 3 units per channel per run, far under the 10,000 per day default.

## License
[PolyForm Noncommercial 1.0.0](LICENSE). Free for personal and other noncommercial use.
