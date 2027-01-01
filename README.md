# Ghost Users

Five people with bad habits use your app in a real browser. You get a recording of each visit and a list of what went wrong, with the moment it happened.

## Install

In Claude Code:

```
/plugin marketplace add maximuschapman/ghost-users
/plugin install ghost-users@ghost-users
```

You need Node 20 or newer, and Playwright: `npm install -D playwright && npx playwright install chromium`.

## Try it in two minutes

```
node demo/server.mjs
node scripts/ghosts.mjs haunt http://localhost:4321
```

Run them in two terminals. The demo plant shop has real bugs in it. Start it with `FIXED=1` to see the ghosts come back with nothing.

## The ghosts

| Ghost | Habit | Catches |
|---|---|---|
| Impatient Ivy | Double-clicks everything | Orders placed twice |
| Keyboard Ken | Never touches a mouse | Buttons the keyboard cannot reach |
| Tiny-screen Tess | Uses a small old phone | Layouts that fall off the screen |
| Back-button Bob | Leaves halfway and comes back | Forms that forget what was typed |
| Chaos Charlie | Has an unusual name | Servers that break on accents and emoji |

All five also notice crashes, server errors, dead buttons and long silences.

**Use it:** start your app, then ask Claude to `/ghost-users:haunt http://localhost:3000`. Claude sends the ghosts in, finds the cause of each problem in your code and explains it. You can also describe your own customers, and Claude will play them in the same browser.

The five built-in ghosts follow fixed rules, so they use no AI credits and behave the same way each time. Ghosts played by Claude do use your plan.

## Good to know

- Ghosts submit forms and press everything. Use test data, never a live database.
- They only visit apps on your own computer unless you confirm the site is yours with `--my-site`. On other sites they leave buttons such as Pay and Delete alone.
- Recordings stay in `.ghosts/`, which is kept out of git. Nothing is uploaded.
- They find common problems, not all of them. Sign-in pages need a test account already signed in or a page that skips it.

This is an independent project. It is not made or endorsed by Anthropic.
