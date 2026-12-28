# Peckish as an installed app

`draft/` is a Progressive Web App: it installs on a phone from its web address, opens full screen, works without internet and updates itself. There is no framework and nothing to compile.

| File | What it does |
|---|---|
| `draft/manifest.webmanifest` | Name, colours, icons, shortcuts and the pictures Android shows when it asks to install |
| `draft/sw.js` | Keeps the app on the phone, so it opens at once and works offline |
| `draft/app.js`, last part | Install card, update notice, moving on to a new day, the back button |
| `draft/fonts/` | Geist, stored with the app (licence in `OFL.txt`) |
| `build.mjs` | Writes the list of files into `draft/sw.js` |
| `art.mjs` | Draws the icons with the app's own dish and takes the install pictures |
| `test.mjs` | Checks all of it in Chromium at phone size |

## After a change in `draft/`

```
node pwa/build.mjs     # phones notice a new version by this list
node pwa/test.mjs      # about 25 seconds; needs Playwright
```

Without the first step phones keep showing the old version. `cookbook/build.mjs` does it by itself.

An open app looks for a new version when it starts and then once an hour. It fetches only what changed, keeps the old version until everything has arrived, and then says "A new version is ready". Whoever ignores that gets it the next time the app starts.

## Putting it online

Any host that serves plain files over https will do. Upload the contents of `draft/`; all addresses inside are relative, so a subfolder works too. The browser only allows installing and offline use over https, or on `localhost`.

## What is kept where

- Everything someone logs stays on that phone, in the browser's storage for that address. Another address, or another phone, starts with its own log. Removing the app removes the log.
- On an iPhone the installed app and Safari each keep their own log. On Android they share one.
- Safari clears what a website has stored after seven days of use without a visit. The installed app is not affected, so on an iPhone install it before logging anything.
- A saved log is never replaced. If a version can't read it, it is set aside under `peckish.draft.v1.unread`. When the space is full, the oldest photos in the conversations are dropped, never a meal or a word.

## The conversation

Inside the Claude app the assistant answers. Anywhere else, and without internet, the conversation logs a food with its calories ("croissant 270") or one of the usual snacks, looks things up in the recipe book, and says so when it can't do more. For the assistant to answer in the installed app it needs a small server that holds an API key; a key must never be put into the app itself.
