// Local progress store: sessions, streaks, XP, badges, per-pose mastery.
import { POSES, byId } from './poses.js';

const KEY = 'posecoach.v1';
const fresh = () => ({
  sessions: [], // {ts, date, mins, poses:[{id, side, target, done, form}], points, feel, avgForm}
  poseStats: {}, // id -> {count, forms:[], last}
  intensity: 1,
  xp: 0,
  badges: {}, // id -> ts
  settings: { camera: true, waitForPose: true, voiceName: '', rate: 0.95, weeklyGoal: 4, name: '' },
});

let state;
try { state = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { state = fresh(); }
state.settings = { ...fresh().settings, ...state.settings };

export const S = () => state;
export function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
export function resetAll() { state = fresh(); save(); }

// ---------- dates ----------
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const practicedDays = () => new Set(state.sessions.map((s) => s.date));

export function streak() {
  const days = practicedDays();
  let d = new Date();
  if (!days.has(dayKey(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}
export function bestStreak() {
  const days = [...practicedDays()].sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) {
    const d = new Date(k + 'T12:00');
    run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
    best = Math.max(best, run); prev = d;
  }
  return best;
}
export function weekCount() {
  const now = new Date(); const start = addDays(now, -((now.getDay() + 6) % 7)); // Monday
  const sk = dayKey(start);
  return new Set(state.sessions.filter((s) => s.date >= sk).map((s) => s.date)).size;
}

// ---------- levels ----------
const TITLES = ['Seedling', 'Sprout', 'Steady Breather', 'Balance Seeker', 'Flow Builder', 'Strong Roots', 'Lotus', 'Sun Warrior', 'Mountain Mind', 'Zen Master'];
export function levelInfo(xp = state.xp) {
  let lvl = 1, need = 100, base = 0;
  while (xp >= base + need) { base += need; lvl++; need = 100 + (lvl - 1) * 50; }
  return { lvl, title: TITLES[Math.min(lvl - 1, TITLES.length - 1)], into: xp - base, need };
}

// ---------- mastery ----------
export function mastery(id) {
  const st = state.poseStats[id];
  if (!st || !st.forms.length) return null;
  const f = st.forms.slice(-3);
  return Math.round(f.reduce((a, b) => a + b, 0) / f.length);
}

// ---------- badges ----------
export const BADGES = [
  { id: 'first', name: 'First Step', desc: 'Finish your first session', icon: 'seed', test: () => state.sessions.length >= 1 },
  { id: 'streak3', name: 'On a Roll', desc: '3-day streak', icon: 'flame', test: () => streak() >= 3 },
  { id: 'streak7', name: 'Week Strong', desc: '7-day streak', icon: 'flame2', test: () => streak() >= 7 },
  { id: 'streak30', name: 'Habit Formed', desc: '30-day streak', icon: 'crown', test: () => streak() >= 30 },
  { id: 's10', name: 'Ten Sessions', desc: 'Complete 10 sessions', icon: 'ten', test: () => state.sessions.length >= 10 },
  { id: 's25', name: 'Dedicated', desc: 'Complete 25 sessions', icon: 'medal', test: () => state.sessions.length >= 25 },
  { id: 'goal', name: 'Goal Getter', desc: 'Hit your weekly goal', icon: 'target', test: () => weekCount() >= state.settings.weeklyGoal },
  { id: 'form90', name: 'Picture Perfect', desc: 'Average form above 90% in a session', icon: 'star', test: (s) => s && s.avgForm >= 90 },
  { id: 'early', name: 'Early Bird', desc: 'Practice before 8 am', icon: 'sunrise', test: (s) => s && new Date(s.ts).getHours() < 8 },
  { id: 'night', name: 'Night Owl', desc: 'Practice after 9 pm', icon: 'moon', test: (s) => s && new Date(s.ts).getHours() >= 21 },
  { id: 'mins100', name: 'Century', desc: '100 minutes of practice', icon: 'clock', test: () => totalMins() >= 100 },
  { id: 'explorer', name: 'Explorer', desc: 'Try 12 different poses', icon: 'compass', test: () => Object.keys(state.poseStats).length >= 12 },
  { id: 'allposes', name: 'Full Library', desc: 'Try every pose', icon: 'lotus', test: () => POSES.every((p) => state.poseStats[p.id]) },
];
export const totalMins = () => Math.round(state.sessions.reduce((a, s) => a + s.mins, 0));

// ---------- record a finished session ----------
export function recordSession(result) {
  const now = new Date();
  const forms = result.poses.filter((p) => p.form != null).map((p) => p.form);
  const avgForm = forms.length ? Math.round(forms.reduce((a, b) => a + b, 0) / forms.length) : null;
  const done = result.poses.filter((p) => p.done).length;
  const firstToday = !practicedDays().has(dayKey(now));
  const sess = { ts: now.getTime(), date: dayKey(now), mins: +(result.secs / 60).toFixed(1), poses: result.poses, avgForm, feel: null, points: 0 };
  state.sessions.push(sess);

  for (const p of result.poses) {
    if (!p.done) continue;
    const st = (state.poseStats[p.id] ||= { count: 0, forms: [], last: 0, best: 0 });
    st.count++; st.last = sess.ts;
    if (p.form != null) { st.forms.push(p.form); st.forms = st.forms.slice(-10); st.best = Math.max(st.best, p.form); }
  }
  const st = streak();
  const pts = { base: 20, poses: done * 5, form: avgForm ? Math.round(avgForm / 5) : 0, streak: firstToday ? Math.min(st, 7) * 5 : 0, finish: result.completed ? 15 : 0 };
  sess.points = Object.values(pts).reduce((a, b) => a + b, 0);
  const before = levelInfo().lvl;
  state.xp += sess.points;
  const newBadges = BADGES.filter((b) => !state.badges[b.id] && b.test(sess));
  for (const b of newBadges) state.badges[b.id] = sess.ts;
  if (avgForm != null && avgForm < 55) state.intensity = Math.max(0.6, +(state.intensity * 0.95).toFixed(2));
  save();
  return { sess, pts, newBadges, levelUp: levelInfo().lvl > before, streak: st };
}

export function setFeel(feel) {
  const s = state.sessions.at(-1); if (!s) return;
  s.feel = feel;
  const f = { easy: 1.1, right: 1, hard: 0.88 }[feel];
  state.intensity = Math.min(1.6, Math.max(0.6, +(state.intensity * f).toFixed(2)));
  save();
}
export { byId };
