---
name: haunt
description: Send simulated people through a running web app in a real browser and report what broke, with recordings. Use when the user says haunt, ghost users, or asks how real people would get on with their app.
---

# Haunt

Script: `node "${CLAUDE_PLUGIN_ROOT}/scripts/ghosts.mjs"`, run from the project folder.

1. Get the app running locally on test data, or ask for its address. Ghosts submit forms and press everything, including delete buttons on a local app, so never point them at real customer data. For a site that is not on this computer, use `--my-site` only if the user says it is theirs.
2. Run `haunt <url>`. Five ghosts with bad habits go in one after another. If Playwright is missing, ask before installing it.
3. For a deeper visit, or when the user describes their customers, also send two or three `ghost` agents. Give each the address, one person to be (age, mood, what they came to do) and the same `--run <folder>`, so they share one report.
4. Look in the code for the cause of every problem before you report it. Drop false alarms and say that you did.
5. Report the real problems in plain words, worst first: what the person experienced, the file and line behind it, and the fix. Link `report.html`. Fix things only if asked, then run `haunt` again to prove it.

For a nightly visit, offer to schedule step 2 against a test copy.
