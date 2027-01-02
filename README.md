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
| Mon | Strength A (legs) |
| Tue | Run |
| Wed | Bike |
| Thu | Strength B (hips, trunk, shoulders) |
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
  the cues. Every set and rest is on the clock. Heavy leg lifts: 4 seconds a
  rep, left side, 15 s to change over, right side, then 75 s rest. Other moves:
  3 seconds a rep (twice that for "each side", with a "switch sides" call),
  45 s rest with dumbbells, 20 s with a band or bodyweight, 30 s to change
  exercise. Hops: half a second each, 45 s rest. Pause, Back, +15 s, Skip and
  End are there if you want them. At the end one screen asks how each dumbbell
  weight felt. The preview lists each move with one line on what it is for.

  | Weeks | Strength |
  | --- | --- |
  | 1-5 (Learn) | Two sets of each lift to learn the positions (week 1: one, with a second optional) |
  | 6-22 (Heavy) | Three sets of 6 to 8 heavy one-leg reps; two sets in light weeks |
  | 23 (Taper) | Two sets of the lifts at the same weights, no hops; 1 to 2 sets on Thursday |
  | 24 (Race week) | Monday only: warm-up, one easy set of split squats and calf raises |

  - **Strength A (legs):** monster walk and single-leg glute bridge to warm up;
    pogo hops from week 7 to 22; split squat (rear foot on a chair from week
    6), Romanian deadlift (single-leg from week 6), step-up, calf raise
    (single-leg from week 4) and, from week 6, bent-knee calf raise.
  - **Strength B (hips, trunk):** a short warm-up, single-leg squat, single-leg
    bridge (hip thrust from week 6), side-lying leg raise and side plank (side
    plank with leg lift from week 10), suitcase carry, dead bug, Pallof press.
    Weeks 9 to 23 add a shoulder block before and during swimming: external
    rotation, push-up plus, straight-arm pulldown.
  - **Core 10:** two rounds of dead bug, side plank, bird dog, single-leg
    bridge.

  Bands, the SelectTech dumbbells, a sturdy chair or step and a door anchor
  cover all of it. Stop the hops if your Achilles or calves are sore. The
  choice of heavy, low-rep leg work follows trials in runners, cyclists and
  triathletes, mostly with heavier equipment than this; none tested this exact
  program.
- Every move shows a figure going from the start position to the finish and
  back. With Reduce Motion turned on it holds the working position instead.
- **Swim** days are a checklist of sets to tick off at the pool.

A finished session gets a tick. Sessions you missed earlier in the week are
listed under today's (see **Missed sessions**). The arrows by the week title let you look ahead. **Add
the whole plan to my calendar** makes a calendar file with one all-day entry
per training day.

Ticks, weights and your easy speed are stored on the iPad inside Bluefy, like
the rides. Clearing Bluefy's website data clears them.

Adding `?date=2027-03-01` to the address shows the app as it will look on that
day.

## What the app adjusts, and how to overrule it

One rule runs through all of it: by itself the app only holds or eases. The
one exception is the plan's own 0.2 mph pace step, which it releases when the
check below passes. Anything else that adds load takes a tap.

### How did it feel?
After a saved run (a minute or more) or a finished ride, tap **Easy**, **About
right** or **Hard**, or skip it. It is stored with that run or ride. Only run
ratings change anything (the pace step below).

### Easy heart-rate ceiling
**Settings** has a ceiling in beats per minute. The starting value is 77% of the
highest heart rate in any saved Ramp Test or 20-Minute Test, marked **est.**
With no such test it is off and says why. Stay above it for 2 minutes without a
break on an easy or long run ("Slow the belt by 0.2.") or an Endurance or
Recovery ride ("Ease 5 percent.") and the app says so, at most once every 5
minutes. On rides it also takes 5% off the targets. It never speaks during
interval or brick runs. Overrule: change the number, turn it off, or tap +5%.
With ERG off it only speaks.

### Drift and efficiency
- **Drift** is your heart rate creeping up while the speed stays the same. It
  needs 20 minutes at one speed with heart rate. The first 5 minutes are left
  out, and the average of the second half is compared with the first. On
  Endurance rides the same sum uses watts per heartbeat, over 20 minutes at one
  target.
- **Efficiency** is metres per heartbeat on easy and long runs (belt speed if
  the treadmill is connected, else the target), and watts per heartbeat on
  Endurance rides. Higher is better.

### The easy pace step
The plan adds 0.2 mph to easy running in weeks 6, 10, 14 and 18, and faster
pieces move with it. When a step is due, the app looks at runs saved before that
Monday:

| What it finds | Result |
| --- | --- |
| Either of the last two runs rated Hard | Wait a week |
| Last long run's drift over 7% | Wait a week |
| Drift 5% or less, or no heart-rate data | Step up |
| Drift between 5 and 7% | Wait once, then step |

A held step is checked again each week, and later steps move back by the same
number of weeks. There is never more than one step in a week. Monday's Today
screen and the weekly review say what was decided and why. Overrule: the **Your
easy speed** buttons on any run page. They move this week's pace by exactly what
you tap and clear the hold.

### Missed sessions
**Missed this week** lists past sessions from this week with **Do today** and
**Skip**. It will not put two hard sessions on one day: if today has one it
offers tomorrow, and if that is taken too, only Skip. Hard means interval or
steady runs, the long run, hard rides, the Saturday long ride and heavy
Strength A. Moving a session does not change the plan itself.

### Time away
If nothing has been completed for 7 days, one sheet appears when you open the
app. **Ease back in**: after 7 to 13 days this week repeats the week you last
trained. After 14 or more it goes back at least two weeks, then closes the gap
over the next two. Only runs, rides and strength change, and a session is only
swapped for one that is no harder. Dates, swims, the taper, race week and the
race rehearsal stay. **Carry on as planned** changes nothing. From week 22 there
is no sheet, just a line telling you to keep it easy.

### Weekly review
**This week** (on Today) shows planned against done, your FTP changes, easy
pace and why, efficiency trends, drift on the last three long runs, strength
weights that moved, T2 times and next week's focus. Sundays and Mondays also
show it as a card. The arrows go back to earlier weeks.

### T2 practice (bike to run)
On a day with a brick run, a stopwatch starts when the ride ends. Tap **I'm
running** to stop it and open the run. With a treadmill connected it also stops
when the belt passes 3.0 mph. Over 30 minutes is not recorded. The Saturday
brick notes add one practice point in weeks 19, 20, 22 and 23, and Thursday
swims in weeks 22 to 24 end with a T1 (swim to bike) walk-through.

### Race plan
Opens in week 20. Bike: 88 to 92% of your FTP, with a 25 km time for a flat road
and no wind at 90%. Run: the speed of the plan's latest steady run, first half
mile 0.2 under, with a 5 km time. Swim: your saved 750 yard time scaled to 500
m (save it on that swim's finish screen, week 22). Transitions: your best T2. A
finish estimate appears when all four exist; it leaves out T1. Every time is an
estimate. Saturday May 29 is the **Race rehearsal ride** (3 × 15 min at 90%, 90
minutes in all) and a 20 minute brick, the first 10 at race speed.

### Open water, and ERG off
From week 19, Monday swims add a sighting drill. In weeks 21 to 23 the Thursday
swim has a **Pool / Open water** switch with a safety checklist: never alone,
and not below 60 F. On the ride screen, **ERG On / Off** (not in the Ramp Test)
switches the trainer to a 1% road so you hold the target with your gears. The
side buttons change the grade, and automatic easing stops. Every ride starts
with ERG on.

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
- **ERG On / Off**: see "Open water, and ERG off" above.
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
`views.js`, `plan-ui.js`, `coach-ui.js` and `main.js` (the app, in five parts), `core.js` (the maths and
Bluetooth byte handling), `workouts.js` (the workout list), `plan.js` (the
plan: every run, lift and swim is data in that file), `figures.js`
(the exercise figures: a jointed body with two or more poses per move, drawn
as SVG). Tests:

    node --test test/        # unit tests, about a second
    node test/e2e.mjs        # full simulated rides in a headless browser, ~2 minutes
    node test/plan.e2e.mjs   # the plan screens in a headless browser, ~1 minute

Add `?sim=1` to the address for a fake trainer (and a Demo treadmill), and `&speed=60` to run it at 60
times speed.
