# streamviewer

Opens [methstreams](https://methstreams.gy) in a Chrome window and cleans up every game page so it shows only:

- the site header (to get back to the league lists),
- the link selector (Link-1 / Link-2 / ...),
- the video player, stretched to fill the rest of the window.

League and home pages are left as they are, so you browse to a game normally and it gets cleaned up when it opens.

methstreams' NBA link now sends you to its sister site [NBAFire](https://nbafire.net), which has its own design (game pages at `/event/...` instead of `/stream/...`). Those game pages are cleaned up the same way. NBAFire's header only links to its NBA list, so use the browser's Back button to get back to methstreams' other leagues.

Popup tabs opened by ads are closed straight away, and anything ads add to a game page later is removed.

## Running it

From the repo root:

```bash
npm run streamviewer
# or start on a different page:
node apps/streamviewer/index.js https://methstreams.gy/league/nflstreams
```

It opens NBAFire's game list (`https://nbafire.net/nba-streams`) by default, falling back to the methstreams home page if that doesn't load, and keeps running until you close the window. If no start page loads (no internet, or the domains have moved again), the window stays open on Chrome's error page so you can type an address.

methstreams' header NBA link (`/league/nbastreams`) redirects to the dead `methstreams.gs` domain, so streamviewer sends that link straight to NBAFire's list instead. The home page's NBA card (`/league/nbastreams44`) works on its own and is left alone.

## Requirements

- Google Chrome installed. It uses `CHROME_PATH` from the root `.env` if set, otherwise `C:/Program Files/Google/Chrome/Application/chrome.exe`.
- Root dependencies installed (`npm install`). It uses the repo's `playwright-core`, which drives your installed Chrome, so no separate browser download is needed.

## How it works

The cleanup is a Playwright init script, so it runs at the start of every page load in the window, not just the first one. Both sites' game pages share three things: the top-level `<header>`, `#linkSelector` and `#videoPlayer`. Where those sit differs (methstreams puts the last two in a `.player-container` directly under `<body>`; NBAFire nests them inside a grid column), so on `/stream/` and `/event/` pages it keeps those three plus whatever containers hold them:

1. adds a stylesheet that hides everything else and lays the kept elements and their containers out as a full-height column, with the player's iframe set to 100% width and height. The rules only apply while the page has a `#videoPlayer`, so a page without one is left as it is instead of going blank;
2. once the page has loaded, removes every other element along that chain (siblings of the kept elements and of each container, up to `<body>`), and keeps watching those containers so anything added later is removed too.

The site's own link-switching code is untouched, so changing links still works and the new stream fills the window too.

A second init script keeps the stream playing. It runs inside the player's iframes too, since that's where the `<video>` is. Chrome is started with `--autoplay-policy=no-user-gesture-required`, so the video can start without a click. Then, every two seconds:

- a video that paused on its own is played again. If you clicked or pressed a key in the player just before it paused, that pause counts as yours and is left alone until you press play;
- a video that's "playing" but has been frozen for about 6 seconds, with more video already loaded ahead of it, jumps forward past the stuck spot.

Each restart is logged in the terminal as `[streamviewer] resumed (...)`. If Chrome still won't play it with sound, it plays it muted instead and says so in the log.

## Limitations

- The stream keeps its own 16:9 shape, so a window wider than that shows black bars on the sides. Use the player's fullscreen button to avoid them.
- Ads *inside* the stream come from the third-party player in the iframe, which the page can't edit, so those stay.
- Auto-resume can't fix a stream that has stopped sending video (nothing new loaded). Switch links when that happens.
- If methstreams or NBAFire renames `#linkSelector` or `#videoPlayer`, moves `<header>` out of `<body>`, or uses a game-page path other than `/stream/` or `/event/`, the cleanup stops matching and needs updating. Without `#videoPlayer` the page is just shown uncleaned.
- methstreams keeps changing domains (`.gs` → `.gy`, with some old redirects still pointing at `.gs`). If the start pages stop loading, update `NBA_LIST` and the fallback in `index.js`.
- NBAFire's Eastern Time clock is removed with the rest of the page, so its script logs a `textContent` error to the page's console once a second. It's harmless and doesn't show in the terminal.
