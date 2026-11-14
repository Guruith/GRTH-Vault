# Habit Streak Counter (Stream Deck)

A Stream Deck button that counts the days since you quit something.

| Do this | What happens |
|---|---|
| **Nothing** | The number goes up by itself every midnight (Day 1, Day 2, …). |
| **Tap** | Logs a "check-in" to your Google Sheet and flashes ✓ LOGGED. |
| **Hold 2 seconds** | Resets to **Day 0** and logs the reset (plus how long the streak was). The key says KEEP HOLDING at 1 second so you can let go if it was an accident. |

The border colour changes as you go: grey (Day 0) → blue (first week) → green (first month) → yellow (1–3 months) → purple (90+ days). Your best streak shows at the bottom.

Want to track more than one habit? Drag another **Habit Streak** button onto your Stream Deck and give it a different name. Each button keeps its own count.

## Your Google Sheet

Sheet: **Habit Streak Tracker** — https://docs.google.com/spreadsheets/d/1gkbzfm60mRcaOn1ilaWdD6UTUB9YRBk56hsVwFtxXh0/edit

- **Current** tab — one row per habit: current day, best streak, total resets, last reset, last check-in.
- **Log** tab — every event: `start`, `check-in`, `new-day` (one per day automatically), `reset`.

## Setup (about 5 minutes)

You need Stream Deck software **7.1 or newer**.

### 1. Connect the sheet (one time)
1. Open the sheet above, then **Extensions → Apps Script**.
2. Delete what's there, paste everything from [`google-apps-script/Code.gs`](google-apps-script/Code.gs), click **Save**.
3. Click **Deploy → New deployment**. Click the gear next to "Select type" → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy**, approve the permissions (Google will warn the app is unverified because you wrote it — click *Advanced → Go to project*).
5. Copy the **Web app URL** (ends in `/exec`).

> "Anyone" means anyone with that long secret URL can add rows to the sheet. They can't read it. Don't post the URL publicly.

### 2. Install the plugin
1. Download [`dist/com.grth.habit-counter.streamDeckPlugin`](dist/com.grth.habit-counter.streamDeckPlugin) and double-click it.
2. In Stream Deck, find **Habit Streak Counter → Habit Streak** in the action list and drag it onto a key.
3. In the settings panel below:
   - **Habit**: e.g. `Nicotine`
   - **Day 0 was**: today, or the day you actually quit if it was earlier
   - **Web app URL**: paste the URL from step 1, click **Test connection**. You should see ✅ and a `test` row in the Log tab.

If your computer is offline or the sheet can't be reached, events are saved and sent automatically once it can be reached again.

## For tinkering

```bash
npm install
npm test        # runs the plugin against a fake Stream Deck + fake sheet
npm run pack    # rebuilds dist/com.grth.habit-counter.streamDeckPlugin
```

Code lives in `src/plugin.js` (button logic) and `com.grth.habit-counter.sdPlugin/ui/habit.html` (settings panel).
