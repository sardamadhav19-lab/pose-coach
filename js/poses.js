// Pose library: demo-figure keyframes, trainer cues and posture checks.
// Figure coordinates live in a 200x200 box, floor at y≈182.
// Joints: hd head, nk neck, ls/rs shoulders, le/re elbows, lw/rw wrists,
//         lh/rh hips, lk/rk knees, la/ra ankles.

const STAND = {
  hd: [100, 30], nk: [100, 48], ls: [85, 52], rs: [115, 52], le: [83, 80], re: [117, 80],
  lw: [82, 107], rw: [118, 107], lh: [91, 105], rh: [109, 105], lk: [91, 143], rk: [109, 143],
  la: [91, 182], ra: [109, 182],
};
const SIDE_STAND = {
  hd: [102, 30], nk: [100, 48], ls: [98, 52], rs: [102, 52], le: [99, 80], re: [101, 80],
  lw: [101, 107], rw: [103, 107], lh: [98, 105], rh: [102, 105], lk: [98, 143], rk: [102, 143],
  la: [98, 182], ra: [102, 182],
};
// Build a side-view frame where left/right limbs nearly overlap.
const side = (o) => {
  const f = {};
  for (const [k, v] of Object.entries(o)) {
    if (k.length === 1) { f['l' + k] = [v[0] - 2, v[1]]; f['r' + k] = [v[0] + 2, v[1]]; }
    else f[k] = v;
  }
  return f;
};

// ---------- geometry helpers used by the checks ----------
const deg = (r) => (r * 180) / Math.PI;
export const ang = (a, b, c) => {
  const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y];
  const d = v1[0] * v2[0] + v1[1] * v2[1];
  const m = Math.hypot(...v1) * Math.hypot(...v2) || 1;
  return deg(Math.acos(Math.max(-1, Math.min(1, d / m))));
};
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// angle of a segment from horizontal, 0..90
const tiltH = (a, b) => { const t = deg(Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x))); return t; };
const tiltV = (a, b) => 90 - tiltH(a, b);

// Derived measurements from 13 landmarks
export function measure(p) {
  const S = mid(p.ls, p.rs), H = mid(p.lh, p.rh), A = mid(p.la, p.ra);
  const torso = dist(S, H) || 1;
  const kL = ang(p.lh, p.lk, p.la), kR = ang(p.rh, p.rk, p.ra);
  const eL = ang(p.ls, p.le, p.lw), eR = ang(p.rs, p.re, p.rw);
  const hipL = ang(p.ls, p.lh, p.lk), hipR = ang(p.rs, p.rh, p.rk);
  const shW = dist(p.ls, p.rs);
  return {
    p, S, H, A, torso, kL, kR, eL, eR, shW,
    kMin: Math.min(kL, kR), kMax: Math.max(kL, kR), kAvg: (kL + kR) / 2,
    eMin: Math.min(eL, eR), eMax: Math.max(eL, eR), eAvg: (eL + eR) / 2,
    hip: (hipL + hipR) / 2, hipMin: Math.min(hipL, hipR),
    torsoV: tiltV(H, S), // 0 = upright
    torsoH: tiltH(H, S), // 0 = horizontal
    legH: tiltH(H, A),
    bodyH: tiltH(S, A),
    feetW: Math.abs(p.la.x - p.ra.x),
    shLevel: tiltH(p.ls, p.rs),
    hipLevel: tiltH(p.lh, p.rh),
    wristsTop: Math.min(p.lw.y, p.rw.y),
    wristsBottom: Math.max(p.lw.y, p.rw.y),
    nose: p.nose,
  };
}

// rule helper: value inside [lo,hi] scores 1, fades to 0 over `soft` units outside
const R = (fn, lo, hi, tip, soft = 20) => ({ fn, lo, hi, tip, soft });
const T = (fn, tip) => ({ fn: (m) => (fn(m) ? 1 : 0), lo: 0.5, hi: 1.5, tip, soft: 0.5 });

export function scoreRules(rules, m) {
  let total = 0, worst = null, worstV = 2;
  for (const r of rules) {
    const v = r.fn(m);
    let s;
    if (!isFinite(v)) s = 0;
    else if (v >= r.lo && v <= r.hi) s = 1;
    else s = Math.max(0, 1 - (v < r.lo ? r.lo - v : v - r.hi) / r.soft);
    total += s;
    if (s < worstV) { worstV = s; worst = r; }
  }
  const score = Math.round((total / rules.length) * 100);
  return { score, tip: worstV < 0.85 ? worst.tip : null };
}

// ---------- the library ----------
export const POSES = [
  {
    id: 'mountain', name: 'Mountain Pose', cat: 'yoga', tier: 1, view: 'front', hold: 25, maxHold: 60,
    cues: ['Stand tall with feet hip-width apart.', 'Arms rest by your sides, palms facing forward.', 'Lift through the crown of your head and breathe slowly.'],
    benefit: 'Builds posture awareness and steady breathing.',
    frames: [{ ...STAND, le: [80, 80], re: [120, 80], lw: [78, 106], rw: [122, 106] }],
    rules: [
      R((m) => m.kMin, 160, 180, 'Straighten your knees, but keep them soft.'),
      R((m) => m.torsoV, 0, 8, 'Stack your shoulders right over your hips.', 12),
      R((m) => m.shLevel, 0, 6, 'Relax and level your shoulders.', 10),
      R((m) => (m.wristsTop - m.H.y) / m.torso, -0.25, 1, 'Let your arms rest by your sides.', 0.4),
    ],
  },
  {
    id: 'tree', name: 'Tree Pose', cat: 'yoga', tier: 1, view: 'front', hold: 20, maxHold: 60, sided: true,
    cues: ['Shift your weight onto one foot.', 'Place the other foot on your calf or inner thigh, never on the knee.', 'Bring your palms together at your chest and find a still point to look at.'],
    benefit: 'Improves balance and focus, strengthens the standing leg.',
    frames: [{ ...STAND, rk: [135, 128], ra: [96, 140], le: [80, 82], re: [120, 82], lw: [98, 75], rw: [102, 75] }],
    rules: [
      R((m) => m.kMax, 160, 180, 'Keep your standing leg long and strong.'),
      R((m) => m.kMin, 20, 120, 'Bend your lifted knee and open it out to the side.'),
      R((m) => Math.abs(m.p.la.y - m.p.ra.y) / m.torso, 0.35, 3, 'Lift your foot higher, onto your calf or thigh.', 0.3),
      R((m) => m.torsoV, 0, 10, 'Stand tall, keep your hips level.', 12),
      R((m) => dist(m.p.lw, m.p.rw) / m.shW, 0, 0.6, 'Bring your palms together at your heart.', 0.6),
    ],
  },
  {
    id: 'warrior2', name: 'Warrior II', cat: 'yoga', tier: 2, view: 'front', hold: 20, maxHold: 50, sided: true,
    cues: ['Step your feet wide apart.', 'Turn one foot out and bend that knee over the ankle.', 'Stretch both arms out at shoulder height and gaze over your front hand.'],
    benefit: 'Strengthens legs and opens the hips and chest.',
    frames: [{
      hd: [100, 52], nk: [100, 70], ls: [85, 74], rs: [115, 74], le: [58, 74], lw: [32, 74], re: [142, 74], rw: [168, 74],
      lh: [90, 128], rh: [110, 128], lk: [66, 155], la: [42, 182], rk: [146, 135], ra: [146, 182],
    }],
    rules: [
      R((m) => m.feetW / m.shW, 2.2, 6, 'Step your feet wider apart.', 1),
      R((m) => m.kMin, 85, 130, 'Bend your front knee deeper, towards 90 degrees.'),
      R((m) => m.kMax, 160, 180, 'Straighten your back leg.'),
      R((m) => Math.max(Math.abs(m.p.lw.y - m.p.ls.y), Math.abs(m.p.rw.y - m.p.rs.y)) / m.torso, 0, 0.22, 'Lift your arms to shoulder height.', 0.3),
      R((m) => m.eMin, 150, 180, 'Reach long through both arms.'),
      R((m) => m.torsoV, 0, 10, 'Keep your torso upright, right between your legs.', 12),
    ],
  },
  {
    id: 'chair', name: 'Chair Pose', cat: 'yoga', tier: 1, view: 'side', hold: 20, maxHold: 45,
    cues: ['Feet together, bend your knees as if sitting into a chair.', 'Sweep your arms up beside your ears.', 'Keep your weight in your heels and your chest lifted.'],
    benefit: 'Strengthens thighs and glutes, warms the whole body.',
    frames: [side({ hd: [116, 58], nk: [110, 75], s: [110, 77], e: [120, 50], w: [128, 24], h: [88, 128], k: [120, 148], a: [100, 182] })],
    rules: [
      R((m) => m.feetW / m.torso, 0, 0.6, 'Bring your feet closer together.', 0.4),
      R((m) => m.kAvg, 80, 150, 'Bend your knees a little more, sit back.'),
      R((m) => m.hip, 60, 150, 'Hinge at the hips, keep your chest lifted.'),
      R((m) => (m.S.y - m.wristsTop) / m.torso, 0.4, 3, 'Raise your arms up beside your ears.', 0.4),
      R((m) => m.eAvg, 145, 180, 'Straighten your arms as you reach up.'),
    ],
  },
  {
    id: 'downdog', name: 'Downward Dog', cat: 'yoga', tier: 2, view: 'side', hold: 20, maxHold: 50,
    cues: ['Start on hands and knees.', 'Tuck your toes and lift your hips up and back.', 'Press the floor away and let your head hang between your arms.'],
    benefit: 'Stretches hamstrings and calves, strengthens shoulders.',
    frames: [side({ hd: [140, 160], nk: [133, 152], s: [128, 146], e: [140, 164], w: [152, 182], h: [100, 105], k: [77, 143], a: [55, 182] })],
    rules: [
      R((m) => (m.S.y - m.H.y) / m.torso, 0.4, 3, 'Lift your hips higher towards the ceiling.', 0.4),
      R((m) => m.hip, 45, 110, 'Press your chest back towards your thighs.'),
      R((m) => m.kAvg, 145, 180, 'Straighten your legs as much as feels okay.', 25),
      R((m) => m.eAvg, 150, 180, 'Straighten your arms and push the floor away.'),
    ],
  },
  {
    id: 'cobra', name: 'Cobra Pose', cat: 'yoga', tier: 1, view: 'lying', hold: 20, maxHold: 40,
    cues: ['Lie on your belly with hands under your shoulders.', 'Press gently and lift your chest.', 'Keep your hips and legs resting on the floor.'],
    benefit: 'Strengthens the back and opens the chest.',
    frames: [side({ hd: [162, 125], nk: [152, 135], s: [148, 140], e: [146, 162], w: [150, 182], h: [110, 178], k: [75, 180], a: [40, 181] })],
    rules: [
      T((m) => (m.S.x - m.H.x) * (m.A.x - m.H.x) < 0, 'Lie on your belly with your legs stretched behind you.'),
      R((m) => m.legH, 0, 15, 'Keep your hips and legs on the floor.', 12),
      R((m) => m.torsoH, 20, 75, 'Lift your chest a little higher.', 15),
      R((m) => (m.H.y - m.S.y) / m.torso, 0.3, 2, 'Press into your hands to lift your chest.', 0.3),
    ],
  },
  {
    id: 'child', name: "Child's Pose", cat: 'yoga', tier: 1, view: 'lying', hold: 30, maxHold: 90, rest: true,
    cues: ['Kneel and sit back on your heels.', 'Fold forward and rest your forehead down.', 'Stretch your arms forward and breathe into your back.'],
    benefit: 'Gently stretches the back and calms the mind.',
    frames: [side({ hd: [140, 175], nk: [130, 172], s: [124, 170], e: [150, 176], w: [176, 180], h: [72, 165], k: [110, 180], a: [65, 182] })],
    rules: [
      R((m) => m.hip, 0, 60, 'Fold forward and rest your chest on your thighs.'),
      R((m) => m.kAvg, 0, 60, 'Sit your hips back towards your heels.'),
      R((m) => (m.p.nose.y - m.H.y) / m.torso, -0.1, 2, 'Lower your head towards the floor.', 0.3),
    ],
  },
  {
    id: 'triangle', name: 'Triangle Pose', cat: 'yoga', tier: 2, view: 'front', hold: 20, maxHold: 45, sided: true,
    cues: ['Step your feet wide with straight legs.', 'Reach sideways over one leg, then lower that hand to your shin.', 'Stretch the other arm straight up to the sky.'],
    benefit: 'Stretches the sides of the body and the hamstrings.',
    frames: [{
      hd: [157, 82], nk: [143, 90], ls: [135, 77], rs: [151, 103], le: [135, 50], lw: [135, 24], re: [151, 128], rw: [151, 152],
      lh: [92, 115], rh: [108, 115], lk: [73, 148], la: [55, 182], rk: [129, 148], ra: [150, 182],
    }],
    rules: [
      R((m) => m.kMin, 155, 180, 'Keep both legs straight.'),
      R((m) => m.feetW / m.torso, 1.2, 4, 'Step your feet wider.', 0.4),
      R((m) => m.torsoV, 30, 95, 'Tip your torso further to the side.', 20),
      R((m) => (m.S.y - m.wristsTop) / m.torso, 0.4, 3, 'Reach your top arm straight up.', 0.4),
      R((m) => (m.wristsBottom - m.H.y) / m.torso, 0, 3, 'Slide your lower hand down your leg.', 0.4),
      R((m) => m.eMin, 145, 180, 'Keep both arms long and straight.'),
    ],
  },
  {
    id: 'bridge', name: 'Bridge Pose', cat: 'yoga', tier: 1, view: 'lying', hold: 20, maxHold: 45,
    cues: ['Lie on your back, knees bent, feet flat on the floor.', 'Press into your feet and lift your hips.', 'Arms rest by your sides, palms down.'],
    benefit: 'Strengthens glutes and back, opens the chest.',
    frames: [side({ hd: [168, 176], nk: [158, 177], s: [150, 178], e: [128, 181], w: [106, 182], h: [115, 150], k: [84, 140], a: [85, 182] })],
    rules: [
      R((m) => (m.S.y - m.H.y) / m.torso, 0.3, 2, 'Lift your hips higher.', 0.3),
      R((m) => m.hip, 140, 180, 'Make a straight line from shoulders to knees.'),
      R((m) => m.kAvg, 55, 120, 'Walk your feet closer to your hips.'),
    ],
  },
  {
    id: 'boat', name: 'Boat Pose', cat: 'yoga', tier: 3, view: 'side', hold: 15, maxHold: 40,
    cues: ['Sit with knees bent and lean back slightly.', 'Lift your feet so your shins are parallel to the floor.', 'Reach your arms forward and lift through your chest.'],
    benefit: 'Builds core strength and balance.',
    frames: [side({ hd: [72, 103], nk: [78, 120], s: [80, 122], e: [106, 124], w: [132, 124], h: [100, 170], k: [122, 138], a: [158, 138] })],
    rules: [
      R((m) => (m.H.y - m.A.y) / m.torso, 0.3, 3, 'Lift your feet off the floor.', 0.3),
      R((m) => m.torsoV, 8, 50, 'Lean back a little, chest lifted.', 12),
      R((m) => m.hip, 40, 110, 'Draw your knees towards your chest.'),
      R((m) => Math.abs(m.p.lw.y - m.p.ls.y) / m.torso, 0, 0.35, 'Reach your arms forward at shoulder height.', 0.3),
    ],
  },
  {
    id: 'savasana', name: 'Relaxation (Savasana)', cat: 'yoga', tier: 1, view: 'lying', hold: 45, maxHold: 120, rest: true,
    cues: ['Lie on your back and let your legs fall open.', 'Arms rest a little away from your body, palms up.', 'Close your eyes and let your breath be natural.'],
    benefit: 'Lets your body absorb the practice and fully relax.',
    frames: [side({ hd: [170, 172], nk: [158, 175], s: [150, 176], e: [125, 180], w: [100, 182], h: [100, 178], k: [65, 179], a: [30, 180] })],
    rules: [
      R((m) => (m.A.y - m.S.y) / m.torso, -0.4, 0.35, 'Rest your shoulders on the floor.', 0.3),
      R((m) => m.bodyH, 0, 20, 'Lie down flat and let your body be heavy.', 15),
      R((m) => m.kAvg, 150, 180, 'Let your legs stretch out and relax.'),
    ],
  },
  {
    id: 'squat', name: 'Squats', cat: 'strength', tier: 1, view: 'side', reps: 8, maxReps: 25,
    cues: ['Feet hip-width apart, arms reaching forward.', 'Sit your hips back and down, chest up.', 'Press through your heels to stand. I will count your reps.'],
    benefit: 'Strengthens legs and glutes for everyday movement.',
    frames: [
      side({ hd: [102, 30], nk: [100, 48], s: [100, 52], e: [127, 54], w: [154, 54], h: [100, 105], k: [100, 143], a: [100, 182] }),
      side({ hd: [116, 73], nk: [110, 90], s: [110, 92], e: [136, 94], w: [162, 94], h: [85, 140], k: [125, 150], a: [100, 182] }),
    ],
    rules: [
      R((m) => m.torsoV, 0, 45, 'Keep your chest lifted.', 15),
      R((m) => m.feetW / m.torso, 0, 1.2, 'Keep your feet under your hips.', 0.4),
    ],
    repDown: (m) => m.kAvg < 115, repUp: (m) => m.kAvg > 155,
  },
  {
    id: 'plank', name: 'Plank', cat: 'strength', tier: 2, view: 'side', hold: 15, maxHold: 60,
    cues: ['Hands under shoulders, step your feet back.', 'Make one long line from head to heels.', 'Squeeze your belly and keep breathing.'],
    benefit: 'Strengthens the core, shoulders and back.',
    frames: [side({ hd: [166, 122], nk: [157, 126], s: [150, 128], e: [150, 155], w: [150, 182], h: [100, 152], k: [70, 166], a: [40, 180] })],
    rules: [
      R((m) => (m.wristsBottom - m.S.y) / m.torso, 0.6, 2, 'Push up so your shoulders are over your wrists.', 0.3),
      R((m) => ang(m.S, m.H, m.A), 160, 180, 'Keep your hips in line, not too high or too low.', 15),
      R((m) => m.bodyH, 0, 35, 'Lower your body into a long plank line.', 15),
      R((m) => m.eAvg, 150, 180, 'Straighten your arms, shoulders over wrists.'),
      R((m) => m.kAvg, 160, 180, 'Straighten your legs and press back through your heels.'),
    ],
  },
  {
    id: 'lunge', name: 'High Lunge', cat: 'strength', tier: 2, view: 'side', hold: 20, maxHold: 45, sided: true,
    cues: ['Step one foot far back.', 'Bend the front knee over the ankle, back leg long.', 'Reach your arms up and keep your torso tall.'],
    benefit: 'Strengthens legs and stretches the hip flexors.',
    frames: [{
      hd: [100, 53], nk: [100, 71], ls: [98, 75], rs: [102, 75], le: [100, 48], re: [104, 48], lw: [102, 22], rw: [106, 22],
      lh: [98, 128], rh: [102, 128], lk: [70, 155], la: [40, 180], rk: [140, 140], ra: [140, 182],
    }],
    rules: [
      R((m) => m.kMin, 75, 125, 'Bend your front knee deeper.'),
      R((m) => m.kMax, 135, 180, 'Lengthen your back leg.'),
      R((m) => m.feetW / m.torso, 1, 4, 'Take a bigger step back.', 0.4),
      R((m) => m.torsoV, 0, 20, 'Lift your chest, torso tall.', 12),
      R((m) => (m.S.y - m.wristsTop) / m.torso, 0.4, 3, 'Reach your arms up overhead.', 0.4),
    ],
  },
  {
    id: 'sideplank', name: 'Side Plank', cat: 'strength', tier: 3, view: 'front', hold: 12, maxHold: 40, sided: true,
    cues: ['Lie on one side, hand under shoulder, legs stacked.', 'Lift your hips into one long diagonal line.', 'Reach your top arm up to the sky.'],
    benefit: 'Strengthens the side core, shoulders and hips.',
    frames: [{
      hd: [160, 100], nk: [150, 113], ls: [146, 108], rs: [152, 125], le: [146, 82], lw: [146, 55], re: [151, 154], rw: [150, 182],
      lh: [98, 146], rh: [102, 143], lk: [70, 162], rk: [72, 158], la: [40, 180], ra: [42, 175],
    }],
    rules: [
      R((m) => ang(m.S, m.H, m.A), 158, 180, 'Lift your hips into a straight line.', 15),
      R((m) => m.bodyH, 12, 55, 'Lift your hips away from the floor.', 12),
      R((m) => m.eMax, 150, 180, 'Straighten your supporting arm.'),
      R((m) => (m.S.y - m.wristsTop) / m.torso, 0.4, 3, 'Reach your top arm up.', 0.4),
    ],
  },
  {
    id: 'sidestretch', name: 'Standing Side Stretch', cat: 'stretch', tier: 1, view: 'front', hold: 15, maxHold: 40, sided: true, warm: true,
    cues: ['Stand tall and reach both arms overhead.', 'Hold your hands together and lean gently to one side.', 'Keep both feet grounded and breathe into your ribs.'],
    benefit: 'Opens the side body and loosens the spine.',
    frames: [{
      ...STAND, hd: [74, 35], nk: [81, 51], ls: [67, 57], rs: [95, 46], le: [60, 30], lw: [64, 6], re: [86, 20], rw: [70, 4],
    }],
    rules: [
      R((m) => (m.p.nose.y - m.wristsBottom) / m.torso, 0, 3, 'Reach both arms up overhead.', 0.4),
      R((m) => m.torsoV, 10, 40, 'Lean a little further to the side.', 10),
      R((m) => m.kMin, 160, 180, 'Keep your legs straight and strong.'),
    ],
  },
  {
    id: 'shoulder', name: 'Cross-Body Shoulder Stretch', cat: 'stretch', tier: 1, view: 'front', hold: 15, maxHold: 40, sided: true, warm: true,
    cues: ['Stand tall and bring one arm across your chest.', 'Use your other hand to hug it in at the elbow.', 'Keep your shoulders down, away from your ears.'],
    benefit: 'Releases tight shoulders and upper back.',
    frames: [{ ...STAND, re: [92, 56], rw: [68, 58], le: [84, 78], lw: [96, 62] }],
    rules: [
      T((m) => {
        const c = m.S.x, half = m.shW / 2;
        const crossL = (m.p.lw.x - c) * (m.p.ls.x - c) < 0 && Math.abs(m.p.lw.x - c) > half * 0.8;
        const crossR = (m.p.rw.x - c) * (m.p.rs.x - c) < 0 && Math.abs(m.p.rw.x - c) > half * 0.8;
        return crossL || crossR;
      }, 'Bring your arm further across your chest.'),
      R((m) => Math.min(Math.abs(m.p.lw.y - m.S.y), Math.abs(m.p.rw.y - m.S.y)) / m.torso, 0, 0.35, 'Lift the arm to shoulder height.', 0.3),
      R((m) => m.torsoV, 0, 10, 'Stand tall, keep facing forward.', 12),
      R((m) => m.shLevel, 0, 10, 'Relax your shoulders down.', 10),
    ],
  },
  {
    id: 'forwardfold', name: 'Standing Forward Fold', cat: 'stretch', tier: 1, view: 'side', hold: 20, maxHold: 60, cool: true,
    cues: ['Stand with feet hip-width apart.', 'Hinge at your hips and fold forward.', 'Bend your knees as much as you need and let your head hang heavy.'],
    benefit: 'Stretches hamstrings and releases the back.',
    frames: [side({ hd: [115, 170], nk: [112, 155], s: [112, 152], e: [118, 168], w: [122, 182], h: [98, 105], k: [100, 143], a: [100, 182] })],
    rules: [
      R((m) => Math.abs(m.A.x - m.H.x) / m.torso, 0, 0.5, 'Stand with your hips stacked over your feet.', 0.3),
      R((m) => m.hip, 0, 80, 'Fold deeper from your hips.'),
      R((m) => (m.p.nose.y - m.H.y) / m.torso, 0.2, 3, 'Let your head hang below your hips.', 0.4),
      R((m) => m.kAvg, 135, 180, 'Keep a soft bend but lengthen your legs.', 25),
    ],
  },
  {
    id: 'quad', name: 'Standing Quad Stretch', cat: 'stretch', tier: 1, view: 'side', hold: 15, maxHold: 40, sided: true,
    cues: ['Stand tall and shift onto one leg.', 'Bend the other knee and hold your foot behind you.', 'Keep your knees close together and hips forward.'],
    benefit: 'Stretches the front of the thighs and improves balance.',
    frames: [{
      ...SIDE_STAND, le: [88, 82], lw: [80, 108], re: [122, 60], rw: [146, 58], lk: [98, 145], la: [78, 112],
    }],
    rules: [
      R((m) => m.kMax, 160, 180, 'Keep your standing leg straight.'),
      R((m) => m.kMin, 0, 70, 'Draw your heel closer to your glutes.'),
      R((m) => m.torsoV, 0, 15, 'Stand up tall.', 12),
    ],
  },
  {
    id: 'seatedfold', name: 'Seated Forward Bend', cat: 'stretch', tier: 1, view: 'lying', hold: 25, maxHold: 60, cool: true,
    cues: ['Sit with both legs straight out in front.', 'Inhale to lengthen your spine.', 'Exhale and fold forward, reaching for your shins or feet.'],
    benefit: 'Calms the mind and stretches the whole back body.',
    frames: [side({ hd: [130, 146], nk: [115, 150], s: [113, 152], e: [130, 165], w: [145, 172], h: [70, 175], k: [108, 178], a: [146, 180] })],
    rules: [
      T((m) => (m.S.x - m.H.x) * (m.A.x - m.H.x) > 0, 'Sit with your legs straight out in front of you.'),
      R((m) => m.kAvg, 145, 180, 'Stretch your legs out long.'),
      R((m) => m.legH, 0, 20, 'Keep your legs resting on the floor.', 12),
      R((m) => m.hip, 0, 100, 'Fold forward from your hips.'),
    ],
  },
];

// fill in default values
for (const p of POSES) {
  if (!p.frames[1]) p.frames[1] = p.frames[0];
  p.viewHint = p.view === 'front' ? 'Face the camera' : p.view === 'side' ? 'Turn sideways to the camera' : 'Lie down sideways to the camera';
}
export const byId = Object.fromEntries(POSES.map((p) => [p.id, p]));

// ---------- landmarks -> points ----------
const IDX = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28 };

export function pointsFromLandmarks(lm, aspect) {
  const p = {};
  for (const [k, i] of Object.entries(IDX)) {
    const l = lm[i];
    p[k] = { x: l.x * aspect, y: l.y, v: l.visibility ?? 1 };
  }
  return p;
}

// Returns {score, tip, visible}
export function checkPose(pose, p) {
  const seen = (a, b) => Math.max(p[a].v, p[b].v) > 0.5;
  const visible = seen('ls', 'rs') && seen('lh', 'rh') && seen('lk', 'rk') && seen('la', 'ra');
  if (!visible) return { score: 0, tip: 'Step back so I can see your whole body.', visible: false };
  const m = measure(p);
  return { ...scoreRules(pose.rules, m), visible: true, m };
}

// Points from a figure frame (used for tests and the library preview)
export function pointsFromFrame(f) {
  const p = {};
  const map = { nose: 'hd', ls: 'ls', rs: 'rs', le: 'le', re: 're', lw: 'lw', rw: 'rw', lh: 'lh', rh: 'rh', lk: 'lk', rk: 'rk', la: 'la', ra: 'ra' };
  for (const [k, j] of Object.entries(map)) p[k] = { x: f[j][0] / 200, y: f[j][1] / 200, v: 1 };
  return p;
}
