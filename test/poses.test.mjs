import { POSES, checkPose, pointsFromFrame, measure } from '../js/poses.js';
let fail = 0;
for (const p of POSES) {
  const frame = p.frames[p.reps ? 1 : 0];
  const self = checkPose(p, pointsFromFrame(frame));
  const mirror = Object.fromEntries(Object.entries(frame).map(([k, v]) => [k, [200 - v[0], v[1]]]));
  const selfM = checkPose(p, pointsFromFrame(mirror));
  const others = POSES.filter(o => o !== p).map(o => [o.id, checkPose(p, pointsFromFrame(o.frames[0])).score]).sort((a, b) => b[1] - a[1]);
  const ok = self.score >= 90 && selfM.score >= 90;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${p.id.padEnd(12)} self=${self.score} mirrored=${selfM.score} tip=${self.tip ?? '-'} | closest others: ${others.slice(0, 3).map(o => o.join(':')).join(' ')}`);
}
// squat reps: up frame should be "up", down frame "down"
const sq = POSES.find(p => p.id === 'squat');
const up = measure(pointsFromFrame(sq.frames[0])), dn = measure(pointsFromFrame(sq.frames[1]));
console.log('squat up?', sq.repUp(up), 'down?', sq.repDown(dn));
process.exit(fail ? 1 : 0);
