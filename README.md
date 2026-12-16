# Pose Coach

A guided yoga, strength and stretching practice app that runs in your phone or laptop browser.

- **20 poses** (yoga, strength, stretching), each with an animated demo figure, step-by-step cues and a timer or rep counter.
- **Camera posture coach.** Your front camera watches your posture (on-device AI, nothing is uploaded), draws your skeleton in green, amber or red, scores your form, and speaks corrections.
- **Trainer voice.** A female trainer voice guides you through every pose, counts reps, cues your breathing and cheers you on. Pick a voice in Settings.
- **Consistency and rewards.** Daily streak, weekly goal, XP and levels, and 13 badges.
- **Progress tracking.** A 5-week calendar, minutes per day, a form-score trend and mastery for each pose.
- **Adaptive routine.** Each day's routine changes with your history. Harder poses unlock after 3 and 8 sessions. Hold times and reps grow as your form improves. Poses you're weaker at or haven't done lately come up more often. Your "Too easy / Just right / Too hard" answer sets the intensity of the next session.

All progress is stored in your browser on that device. Use **Settings → Export backup** to move it.

## Run it on your laptop
```
cd pose-coach
python3 -m http.server 8000
```
Then open http://localhost:8000. Camera access needs `localhost` or `https`.

## Use it on your phone
Host the folder on any HTTPS static host, such as GitHub Pages (Settings → Pages → deploy from branch). Open the link in Chrome (Android) or Safari (iPhone), then use **Add to Home Screen** to install it like an app.

## Tips for the camera
Prop the phone up 2–3 m away, in landscape or portrait, so your whole body is in view. For side-view poses (Chair, Downward Dog, Plank and others) the app tells you to turn sideways.

## Files
- `js/poses.js`: pose library, demo figure keyframes and posture rules
- `js/planner.js`: adaptive routine builder
- `js/store.js`: streaks, XP, badges, mastery
- `js/camera.js`: camera and MediaPipe pose detection (library and model are included in `vendor/` and `models/`)
- `js/voice.js`: trainer voice
- `test/poses.test.mjs`: checks every pose rule against its own demo figure (`node test/poses.test.mjs`)

Pose detection: MediaPipe Pose Landmarker (Apache 2.0). Fonts: Outfit and Nunito Sans (SIL Open Font License), bundled in `fonts/`.

The app makes no network requests to other sites: fonts, the pose model and the code are all served from the app itself.
