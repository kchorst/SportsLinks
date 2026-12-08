# Sports Links
Highlight links from the last 24 or 48 hours: NBA, NFL, college football, women's college basketball.

## Setup
1. Add the repository secret `YOUTUBE_API_KEY`.
2. Settings > Pages > Source: **GitHub Actions**.
3. Upload these files, including `.github/workflows/update.yml`.
4. Actions > Update Sports Links > Run workflow (if it did not start by itself).

## Changing things
Channels, sport matching words and blocked words are in `config.json`. Channel order sets which link comes first.

## Notes
- The run log lists every card and any channel that failed.
- GitHub can pause the hourly schedule after 60 days without repo activity. Re-enable it in the Actions tab.
