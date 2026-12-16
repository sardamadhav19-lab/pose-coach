// Builds today's routine from history: unlocks harder poses, favours weak or
// neglected poses, and tunes hold times / reps to form scores and feedback.
import { POSES, byId } from './poses.js';
import { S, mastery } from './store.js';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export function unlockedTier() {
  const st = S(); const n = st.sessions.length;
  const forms = st.sessions.slice(-5).map((s) => s.avgForm).filter((f) => f != null);
  const avg = forms.length ? forms.reduce((a, b) => a + b, 0) / forms.length : 75;
  if (n >= 8 && avg >= 70) return 3;
  if (n >= 3) return 2;
  return 1;
}
export function nextUnlock() {
  const n = S().sessions.length;
  if (n < 3) return { tier: 2, left: 3 - n };
  if (n < 8) return { tier: 3, left: 8 - n };
  return null;
}

export function dose(pose) {
  const st = S(); const n = st.sessions.length; const k = st.intensity;
  const m = mastery(pose.id);
  const why = [];
  if (pose.reps) {
    let r = Math.round(pose.reps * k + Math.floor(n / 3));
    if (m != null && m >= 85) { r += 2; why.push('+2 reps for great form'); }
    return { reps: Math.min(pose.maxReps, Math.max(5, r)), why };
  }
  let h = pose.hold * k * (1 + 0.05 * Math.min(n, 12));
  if (m != null && m >= 85) { h += 5; why.push('+5s, your form was ' + m + '%'); }
  if (m != null && m < 55) { h -= 5; why.push('shorter hold to focus on form'); }
  return { hold: Math.min(pose.maxHold, Math.max(10, Math.round(h / 5) * 5)), why };
}

export function buildRoutine(date = new Date()) {
  const st = S(); const n = st.sessions.length; const tier = unlockedTier();
  const rand = rng(+date.toDateString().split(' ').slice(1).join('').replace(/\D/g, '') + n * 97);
  const now = Date.now();
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const notes = [];

  const warm = ['mountain', pick(['sidestretch', 'shoulder'])];
  const cool = [pick(['child', 'seatedfold', 'forwardfold']), 'savasana'];
  const used = new Set([...warm, ...cool]);

  const pool = POSES.filter((p) => p.tier <= tier && !used.has(p.id) && !p.rest);
  const prio = (p) => {
    const ps = st.poseStats[p.id]; const m = mastery(p.id);
    const days = ps ? (now - ps.last) / 864e5 : 7;
    return (m == null ? 0.4 : (100 - m) / 100) + Math.min(days, 7) * 0.08 + (ps ? 0 : 0.6) + rand() * 0.35;
  };
  const ranked = pool.map((p) => [p, prio(p)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const count = Math.min(6, Math.max(3, Math.round((3 + Math.floor(n / 4)) * st.intensity)));
  const main = [];
  let newOnes = 0;
  for (const p of ranked) {
    if (main.length >= count) break;
    const isNew = !st.poseStats[p.id];
    if (isNew && newOnes >= 2 && n > 0) continue;
    if (isNew) newOnes++;
    main.push(p);
  }
  if (!main.some((p) => p.cat === 'strength')) {
    const s = ranked.find((p) => p.cat === 'strength' && !main.includes(p));
    if (s) main[main.length - 1] = s;
  }
  for (const p of main) {
    if (!st.poseStats[p.id] && n > 0) notes.push(`New pose: ${p.name}`);
    else if (p.tier > 1 && !st.poseStats[p.id]) notes.push(`Unlocked: ${p.name}`);
  }

  const steps = [];
  const push = (id, phase) => {
    const pose = byId[id]; const d = dose(pose);
    d.why.forEach((w) => notes.push(`${pose.name}: ${w}`));
    const sides = pose.sided ? ['right', 'left'] : [null];
    for (const sd of sides) steps.push({ id, phase, side: sd, hold: d.hold, reps: d.reps });
  };
  warm.forEach((id) => push(id, 'Warm-up'));
  main.forEach((p) => push(p.id, 'Main'));
  cool.forEach((id) => push(id, 'Cool-down'));

  if (st.intensity > 1.05) notes.push('Longer session: you said the last one felt easy');
  if (st.intensity < 0.95) notes.push('Gentler session to help you build up');

  const rest = st.intensity < 0.9 ? 12 : 8;
  const secs = steps.reduce((a, s) => a + (s.hold || s.reps * 4) + rest + 6, 0);
  return { steps, rest, mins: Math.round(secs / 60), notes: [...new Set(notes)].slice(0, 4), tier };
}
