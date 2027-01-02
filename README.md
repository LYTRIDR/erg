# ERG

A small web app that drives your Wahoo KICKR CORE (or any trainer that speaks
Bluetooth FTMS). You pick a workout, the trainer holds the watts for you, a
voice tells you what is coming, and the ride is saved so you can send it to
Strava or Garmin. No account, no subscription, nothing to install except a
browser.

## The training plan (open the app, do what it says)

The app opens on **Today**. It reads the date and shows the session for that
day from a plan that ends at the Pigman sprint triathlon on Sunday, June 13,
2027. Week 1 (from Monday, December 28, 2026) is the Kickoff week: sessions on
Friday January 1 (strength), Saturday (Ramp Test) and Sunday (easy run) only.
Tap **Start** and follow along.

Every full week from January 4:

| Day | Session |
| --- | --- |
| Mon | Strength A (hips) |
| Tue | Run |
| Wed | Bike |
| Thu | Strength B (core) |
| Fri | Rest |
| Sat | Long ride, a brick run straight after when listed, then Core 10 |
| Sun | Long run |

Race week has its own day-by-day layout. Swimming starts Monday, April 12, on
Mondays and Thursdays. The phases are Base 1, Base 2, Build 1, Build 2, Peak,
Taper and Race week. Weeks 5, 9, 13, 17 and 21 are light. The plan builds to
about 1.5 times the sprint distances: a 750 swim, a 37.5 km ride and a 7.5 km
(4.7 mi) run. Every session shows about how long it takes.

- **Bike** days open the ride for that day. Connect the trainer, tap Start.
- **Run** days are a treadmill timer. Each block shows a countdown and the
  speed to set, and a voice calls every change. The plan is written for an easy
  pace of 5.0 mph; **Your easy speed** on the run page shifts every speed by
  the same amount. Tuesday and Sunday runs end with a short hip routine.
- **Strength** days are hands-free: press Start and follow along. Four
  exercises are on screen at once, the current one lit up with a countdown and
  the cues. Every set and rest is on the clock (3 seconds a rep, twice that for
  "each side" with a "switch sides" call, 40 s for walks and carries; 20 s rest
  for band and bodyweight sets, 45 s for dumbbell sets, 30 s to change
  exercise). Pause, Back, +15 s, Skip and End are there if you want them. At
  the end one screen asks how each dumbbell weight felt.
- Strength A is eight hip moves (the first three warm you up), Strength B a
  short warm-up and seven core moves, Core 10 two rounds of four. Bands and the
  SelectTech dumbbells cover all of it. Where the plan says "2 to 3 sets", Skip
  the last one if you like. Single-leg versions arrive in week 10.
- Every move shows a figure going from the start position to the finish and
  back. With Reduce Motion turned on it holds the working position instead.
- **Swim** days are a checklist of sets to tick off at the pool.

A finished session gets a tick. Sessions you missed earlier in the week are
listed under today's. The arrows by the week title let you look ahead. **Add
the whole plan to my calendar** makes a calendar file with one all-day entry
per training day.

Ticks, weights and your easy speed are stored on the iPad inside Bluefy, like
the rides. Clearing Bluefy's website data clears them.

Adding `?date=2027-03-01` to the address shows the app as it will look on that
day.

## Treadmill (optional)

On the **Connect** screen, or from a run's page, tap **Connect Treadmill** and
pick the treadmill (a Spirit XT385 or another Bluetooth FTMS treadmill). The
run then shows the belt speed beside the target and the real distance. Without
a treadmill, distance is estimated from the target speed and marked **est.**
Finished runs are saved in **History** and export as TCX.

**Let the app set treadmill speed** is off unless you turn it on, and only
appears if the treadmill says it accepts speed changes. When on, each block
shows a **Set N mph** button. The belt changes only when you tap it. The app
never starts or stops the belt and never changes the incline. If the treadmill
refuses, the setting turns itself off; use the console.

## Set up the iPad (once)

1. Install **Bluefy** from the App Store. It is free. Safari on iPad cannot do
   Bluetooth, Bluefy can.
2. Open the app's web address in Bluefy and bookmark it.
   (The address has to start with `https://`. A page opened straight from a
   file will not get Bluetooth. GitHub Pages is a free place to put it.)
3. iPad **Settings > Display & Brightness > Auto-Lock > Never**, so the screen
   stays on during a ride. The app also asks the iPad to stay awake, but not
   every iPad listens.

## Before every ride

1. Plug the trainer in and wake it by turning the pedals for a few seconds.
2. Close the Wahoo app and Zwift. Only one app can control the trainer.
3. Open ERG in Bluefy and tap **Connect Trainer**. Pick **KICKR CORE**.
4. Optional: tap **Connect Heart Rate** and pick your strap.
5. Tap **Continue**, choose a workout, tap **Start**.

If the connection drops mid-ride the app tries to reconnect on its own. If it
gives up it says "Trainer lost. Tap Reconnect." The ride keeps its place.

## Your first ride: the Ramp Test

Do the **Ramp Test** first. It starts at 100 W and adds 20 W every minute. Keep
pedaling until you cannot hold the watts. The app notices when you drop off
(power falls well under target, or cadence collapses) and stops the test for
you. You can also tap **I'm done**. Then you get a 5-minute easy spin.

Your FTP is set to 75% of your best full minute. The app asks you to confirm
it on the summary screen. A test shorter than 5 minutes is "too short to
score" and changes nothing.

The **20-Minute Test** is the other way. After a warm-up you ride 5 minutes
hard and, after a rest, 20 minutes as hard as you can hold steadily. Those hard
blocks are free ride, so you choose the effort with your gears. FTP is 95% of
your 20-minute average.

Every other workout is built from percentages of FTP, so a good FTP makes all
of them the right size. Redo a test every 6 to 8 weeks. After a normal ride, if
your numbers say your FTP is a few percent higher, the summary offers to raise
it. It never lowers your FTP except after a test. You can also change it by hand
under **Settings**.

## On the ride screen

- **TARGET** is what the trainer is holding. **POWER** is your 3-second
  average. It turns the zone colour when you are within 5% of target.
- **Pause / Resume**: stops the clock and drops the trainer to an easy load.
- **Skip**: jumps to the next block. (**I'm done** during the Ramp Test.)
- **-5% / +5%**: makes the whole workout easier or harder. The badge at the top
  shows the percentage. In a free-ride block these buttons change the grade
  instead.
- **End**: tap twice ("End ride?" then "End") and you go to the summary.
- Voice and beeps: it tells you each block, says "Ten seconds" before a hard
  block ends, and beeps 3-2-1 before a harder block starts. Turn either off in
  Settings. The phone/iPad volume has to be up and the silent switch off.
- Auto-ease: if your cadence stays under 55 for 8 seconds in a hard block, the
  app takes 5% off and says so. Turn it off in Settings.

## Where your rides are

Rides are stored **on the iPad, inside Bluefy**. Nothing is uploaded. Clearing
Bluefy's website data (or deleting Bluefy) deletes them. To keep a ride, open it
from **History** and tap **Export TCX**. Share it to Files, mail it to yourself,
or upload the file to Strava or Garmin Connect.

## If something goes wrong

- **"Control not permitted" or the trainer will not take commands**: another
  app has it. Close the Wahoo app and Zwift (swipe them away), unplug the
  trainer for 10 seconds, plug it back in, wake it with the pedals, then Connect
  Trainer again.
- **No cadence number**: the KICKR CORE estimates cadence from power and does
  not always send it. A steady, round stroke helps. Cadence-based auto-ease
  does nothing without it.
- **The trainer feels wrong or will not connect at all**: update its firmware
  once in the Wahoo app, then close that app.
- **No sound**: check volume and the silent switch. Voice and beeps start only
  after you tap Start.
- **Want to see it without a trainer?** Tap **Ride without trainer** on a
  workout page (the clock runs, nothing is recorded). Adding `?sim=1` to the
  address gives you a fake trainer with made-up power, for poking at the
  screens.

## For tinkerers

Plain files, no build step: `index.html` (markup and styles), `app.js`,
`views.js`, `plan-ui.js` and `main.js` (the app, in four parts), `core.js` (the maths and
Bluetooth byte handling), `workouts.js` (the workout list), `plan.js` (the
plan: every run, lift and swim is data in that file), `figures.js`
(the exercise figures: a jointed body with two or more poses per move, drawn
as SVG). Tests:

    node --test test/        # unit tests, about a second
    node test/e2e.mjs        # full simulated rides in a headless browser, ~2 minutes
    node test/plan.e2e.mjs   # the plan screens in a headless browser, ~1 minute

Add `?sim=1` to the address for a fake trainer (and a Demo treadmill), and `&speed=60` to run it at 60
times speed.
