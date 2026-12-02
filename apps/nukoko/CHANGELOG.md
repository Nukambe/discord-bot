# Changelog — nukoko

Discord bot for **Kuroko's Basketball: Street Rivals**.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- **LAST GAME Midorima** added to the SG roster (`roster.js`), out in North
  America with game version 301 (limited gacha from 2026-11-05) — picked up
  automatically by `/random-character` and `/builds`.
- NBA reminders (`jobs/nbaReminders.js`) — chappelly's NBA streams cron
  without the stream links: the day's slate (start time in each viewer's own timezone, matchup, national TV) at
  10:00 ET and a post as each game starts, in the stream-notify channel. The
  schedule comes from ESPN's public scoreboard API; a restart after 10:00
  checks the channel for today's slate instead of reposting it.
- **LAST GAME Aomine** added to the PF roster (`roster.js`) — picked up
  automatically by `/random-character` and `/builds`.
- `/balls show|add|remove` — user-submitted ball images, stored the same way as
  builds (`ballsDb.js`, same channel under a separate `BALLS_DB:` index) but
  keyed by the user who added them. `/balls show` looks a user up by their
  saved name (autocompleted) — no @-mention needed. Max 10 balls per user;
  removal is by ID and restricted to your own. Both index scans now page up to
  500 messages deep so neither db's traffic can bury the other's index.
- `/builds show|add|remove` — user-submitted build screenshots, stored in a
  dedicated Discord channel (`buildsDb.js`). Images are re-posted by the bot so
  the record points at a message it owns; the index is a JSON attachment on the
  channel's last message. Max 10 builds per character, and only the user who
  added a build can remove it.
- `roster.js` — the character roster, shared by `random-character` and `builds`.
- Autocomplete interactions are now dispatched to a command's optional
  `autocomplete()` export (`index.js`); the roster is larger than the 25-choice
  cap, so character options can't use `addChoices`.

### Removed
- `valioa` dropped from the stream notifier's Twitch channels
  (`streamNotifier.js`).

## Baseline — 2026-08-08

Changelog tracking started here. The app predates it, so this entry records
what exists rather than reconstructing per-change history; see `git log --
apps/nukoko` for what came before.

### Present at baseline
- Slash commands: `1v1`, `63`, `attributes`, `bonds`, `contest`, `drip`, `duo`,
  `lucky-items`, `ping`, `rank1`, `traits`, `where`.
- Image-reply helper (`_replyWithImage.js`) and media under `media/` for bonds,
  traits, drip and rank art.
- `streamNotifier.js` for stream announcements.
- `jobs/weekendCode.js` scheduled job.
- `deploy-commands.js` for registering slash commands.
