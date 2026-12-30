# Peckish as an installed app

`draft/` is a Progressive Web App: it installs on a phone from its web address, opens full screen, works without internet and updates itself. There is no framework and nothing to compile.

| File | What it does |
|---|---|
| `draft/manifest.webmanifest` | Name, colours, icons, shortcuts and the pictures Android shows when it asks to install |
| `draft/sw.js` | Keeps the app on the phone, so it opens at once and works offline |
| `draft/app.js`, last part | Install card, update notice, moving on to a new day, the back button |
| `draft/plan.js` | Planning the week: the cards to swipe, their filters, a meal's page, the week |
| `draft/globe.js`, `draft/shots.js` | The glass over a meal's photo, and which photo that is |
| `draft/edits.js` | Fetches what the family changed in the meal manager and lays it over the meals that come with the app |
| `draft/manage/` | The meal manager: find, change, add and take out meals, check their numbers, make their photos |
| `draft/keep.js` | Inside the Claude app only: keeps the log in the person's account too, and brings their devices together |
| `draft/ai.js` | On a phone: asks the app's own server, and runs the assistant's tools on the log in this phone |
| `draft/api/chat.mjs` | That server. It runs on Vercel, holds the API key and answers only to the family code |
| `draft/api/meals.mjs` | Keeps the changes to meals. Everybody's app reads them, only the family code can write |
| `draft/api/photo.mjs` | Makes a photo with the free image model, and keeps and serves the family's own photos |
| `draft/api/_door.mjs` | The family code, checked in one place for all three |
| `draft/fonts/` | Geist, stored with the app (licence in `OFL.txt`) |
| `build.mjs` | Writes the list of files into `draft/sw.js` |
| `art.mjs` | Draws the icons with the app's own dish and takes the install pictures |
| `test.mjs` | Checks all of it in Chromium at phone size |
| `test-server.mjs` | Checks the server against stand-ins for the services it uses |
| `store.mjs` | The stand-ins for the store and the image model |

## After a change in `draft/`

```
node pwa/build.mjs     # phones notice a new version by this list
node pwa/test.mjs      # two to three minutes; needs Playwright. One part: node pwa/test.mjs manage

# after a change in draft/api/
npm ci --prefix draft && node pwa/test-server.mjs
```

Without the first step phones keep showing the old version. `cookbook/build.mjs` does it by itself.

An open app looks for a new version when it starts and then once an hour. It fetches only what changed, keeps the old version until everything has arrived, and then says "A new version is ready". Whoever ignores that gets it the next time the app starts.

## Putting it online

Any host that serves plain files over https will do. Upload the contents of `draft/`; all addresses inside are relative, so a subfolder works too. The browser only allows installing and offline use over https, or on `localhost`. On a plain host everything works except the AI chat, and changes made in the meal manager stay on the device they were made on.

For the rest the app has to be on Vercel, with `draft` as the project's root directory. After adding a setting there, deploy once more. The meal manager shows what is still missing (the word next to its title).

| Variable | What goes in |
|---|---|
| `PECKISH_CODE` | The family code, at least 8 characters. It is typed in once on every phone, in Settings or in the meal manager |
| **For the AI chat** | |
| `ANTHROPIC_API_KEY` | An API key from the Claude Console, with a monthly spend limit |
| `PECKISH_MODEL` | The name of the model that answers |
| `PECKISH_EFFORT` | Can be left out. How long it thinks: `low`, `medium` (the default) or `high` |
| **For the photo maker** | |
| `CLOUDFLARE_ACCOUNT_ID` | From a free Cloudflare account: Workers AI, Use REST API |
| `CLOUDFLARE_API_TOKEN` | Made on the same page. It is only shown once |

Never put any of them into a file of this project.

**Keeping changes to meals and new photos** needs a store: in the Vercel project, Storage, Create, Blob, with access set to **Private**, connected to this project. Vercel adds its settings by itself. The free plan holds 1 GB; a photo takes about 40 KB.

**The photo maker costs nothing on Cloudflare's free plan.** It holds 10,000 units a day, and a photo takes about 104, so about 95 photos. When they are used up, it says so and goes on after midnight UTC. Nothing is charged as long as the account stays on the free plan.

## What is kept where

- In the installed app everything someone logs stays on that phone, in the browser's storage for that address. Another address, or another phone, starts with its own log. Removing the app removes the log.
- Opened inside Claude, a log someone has started is also kept in their Claude account, one document per day and one for the settings. Only that person can read it, and it is the same on all their devices. Each device works on its own copy, also without a connection; when copies meet, the newest version of every food, message and setting counts, and what was removed stays removed. The sample days are never written there, and photos stay on the device they were taken with.
- Everyone's own Claude account has its own log. Omar and Ruba don't see each other's yet.
- On an iPhone the installed app and Safari each keep their own log. On Android they share one.
- Safari clears what a website has stored after seven days of use without a visit. The installed app is not affected, so on an iPhone install it before logging anything.
- Changes to meals and their new photos are kept in the store on Vercel, and on each phone as a copy. Someone who knows the app's address can see them there, like the rest of the recipe book, but only the family code can change them. When two people change the same meal at once, both versions are kept until someone picks one. Without the store, changes stay on the device and are sent once there is one.
- A saved log is never replaced. If a version can't read it, it is set aside under `peckish.draft.v1.unread`. When the space is full, the oldest photos in the conversations are dropped, never a meal or a word.

## The conversation

Everyone has a conversation of their own, and what is logged in it belongs to that person. Rhea's, and everything else about someone under 18, shows no calories or protein unless that is switched on in Settings.

Inside the Claude app the assistant answers there. On a phone it answers through the app's own server, once the family code is in (Settings, AI chat). Either way it works on the log only through the tools in `makeTools()`: log, change and remove foods, suggest a plate without logging it, search the recipes, remember usual foods, targets and a meal plan, and plan meals. The app does the adding up, and shows the full day after every change. What the assistant knows about the day it gets from `context()` with every message, so nothing depends on an old conversation.

The server passes a question on and streams the answer back. It keeps nothing. The tools run on the phone, so only what a question needs of the log goes along with it: the days around today, and what the assistant looks up. A connection that breaks off is tried again. If another model has to take over halfway, `draft/ai.js` keeps the part of the answer that may be sent back.

Some things never need the assistant: "add it" after a suggestion, usual foods ("add 2 mint teas"), and the dashboard. Without it, the conversation still logs a food with its calories ("croissant 270") and what Rhea had, and looks for meals ("burger without onion", "something light for dinner"). It says so when it can't do more.
