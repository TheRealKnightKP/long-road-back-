# Long Road Back

A 53-day Hapkido comeback tracker: three daily checkpoints, a guided workout mode, a cool-down stretch routine,
belts, chapter bosses, a streak with shields, penalties for missed checkpoints, and a 53-scene story.
Runs as a web app (PWA) and as an Android APK with reminders and a home-screen widget.

Daily routine (split over 09:00, 13:00, 19:00): 100 pushups, 100 squats, 100 floor lat rows (W pulldowns),
50 crunches, 50 leg raises, 3 planks (30 s growing to 60 s), a 1 km run in the morning, plus an optional 7-minute stretch.
Day 1 = 12 Dec 2026, Day 53 = 2 Feb 2027.

## Put it on GitHub

```bash
git remote add origin https://github.com/TheRealKnightKP/long-road-back-.git   # create the empty repo first
git push -u origin main
```

Then, once, in the repo: **Settings > Pages > Source: GitHub Actions** (hosts the web app).
Each push to `main` also builds the APK and publishes it at **Releases > latest > LongRoadBack.apk**.

## Install on the phone (Redmi Note 13)

1. Open the repo's Releases page on the phone, download `LongRoadBack.apk`, install it (allow "install unknown apps").
2. Open the app, allow notifications, then Setup > Test reminder.
3. Settings > Apps > Long Road Back > Autostart ON, Battery saver "No restrictions".
4. Recents > long-press the app card > lock it.
5. Home screen > long-press > Widgets > Long Road Back.

Updates install over the old version and keep your progress (same signing key). Use Setup > Copy backup now and then.

## How it works

- `web/core.js`: all rules (targets, XP, belts, bosses, penalties, reminders). Pure logic, tested in `test/core.test.js`.
- `web/app.js`: the UI, guided mode, native bridge. `web/story.json`: the story.
- `native/`: widget, Capacitor plugin, icons, theme. `native/patch.py` applies them after `npx cap add android` in CI.
- Web apps cannot make Android widgets or exact alarms, which is why the APK exists.

## Develop

```bash
npm install
npm test                  # game logic
node test/ui.smoke.js     # loads the UI in jsdom and clicks through it
```
