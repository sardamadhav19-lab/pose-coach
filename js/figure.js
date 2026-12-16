// Animated demo figure drawn in SVG from pose keyframes.
const START_FRONT = { hd: [100, 30], nk: [100, 48], ls: [85, 52], rs: [115, 52], le: [83, 80], re: [117, 80], lw: [82, 107], rw: [118, 107], lh: [91, 105], rh: [109, 105], lk: [91, 143], rk: [109, 143], la: [91, 182], ra: [109, 182] };
const LIMBS = [['ls', 'le'], ['le', 'lw'], ['lh', 'lk'], ['lk', 'la'], ['rs', 're'], ['re', 'rw'], ['rh', 'rk'], ['rk', 'ra']];
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, [a[k][0] + (b[k][0] - a[k][0]) * t, a[k][1] + (b[k][1] - a[k][1]) * t]]));
const mirror = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, [200 - v[0], v[1]]]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createFigure(host) {
  const NS = 'http://www.w3.org/2000/svg';
  host.innerHTML = `<svg viewBox="0 0 200 200" class="fig" aria-hidden="true">
    <ellipse class="fig-shadow" cx="100" cy="186" rx="70" ry="6"/>
    <rect class="fig-mat" x="22" y="183" width="156" height="6" rx="3"/>
    <g class="far"></g><path class="girdle"/><path class="torso"/><g class="near"></g><circle class="head" r="11"/></svg>`;
  const svg = host.firstElementChild;
  const far = svg.querySelector('.far'), near = svg.querySelector('.near');
  const torso = svg.querySelector('.torso'), girdle = svg.querySelector('.girdle'), head = svg.querySelector('.head');
  const lines = {};
  for (const [a, b] of LIMBS) {
    const l = document.createElementNS(NS, 'line');
    l.setAttribute('class', 'limb ' + (a[0] === 'l' ? 'l' : 'r'));
    (a[0] === 'l' ? far : near).appendChild(l);
    lines[a + b] = l;
  }
  let raf = 0, cur = { ...START_FRONT };

  function draw(f, breath = 0) {
    const by = breath * 1.5;
    const P = (k) => [f[k][0], f[k][1] - (['hd', 'nk', 'ls', 'rs', 'le', 're', 'lw', 'rw'].includes(k) ? by : 0)];
    for (const [a, b] of LIMBS) {
      const l = lines[a + b], A = P(a), B = P(b);
      l.setAttribute('x1', A[0]); l.setAttribute('y1', A[1]); l.setAttribute('x2', B[0]); l.setAttribute('y2', B[1]);
    }
    const ls = P('ls'), rs = P('rs'), lh = P('lh'), rh = P('rh'), nk = P('nk');
    const hm = [(lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2], sm = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
    torso.setAttribute('d', `M${sm}L${hm}`);
    girdle.setAttribute('d', `M${ls}L${rs}M${lh}L${rh}M${nk}L${sm}`);
    const hd = P('hd'); head.setAttribute('cx', hd[0]); head.setAttribute('cy', hd[1]);
    cur = f;
  }
  draw(cur);

  function play(pose, { side = null, loop = false } = {}) {
    cancelAnimationFrame(raf);
    const flip = side === 'left';
    const frames = pose.frames.map((f) => (flip ? mirror(f) : f));
    const from = { ...cur };
    const t0 = performance.now();
    const reps = pose.reps && frames[1] !== frames[0];
    const tick = (now) => {
      const t = (now - t0) / 1000;
      if (reduce) { draw(frames[reps ? 1 : 0]); return; }
      if (loop && !reps) {
        // stand -> pose -> hold -> stand, repeating
        const cyc = t % 5.5; const s = flip ? mirror(START_FRONT) : START_FRONT;
        const k = cyc < 1.4 ? ease(cyc / 1.4) : cyc < 4.1 ? 1 : cyc < 5.3 ? 1 - ease((cyc - 4.1) / 1.2) : 0;
        draw(lerp(s, frames[0], k), Math.sin(t * 2) * (k === 1 ? 1 : 0));
      } else if (t < 1.4) {
        draw(lerp(from, frames[0], ease(t / 1.4)));
      } else if (reps) {
        const k = (1 - Math.cos((t - 1.4) * Math.PI * 0.55)) / 2;
        draw(lerp(frames[0], frames[1], k));
      } else {
        draw(frames[0], Math.sin(t * 1.6));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  return { play, stop: () => cancelAnimationFrame(raf), still: (pose, side) => { cancelAnimationFrame(raf); draw(side === 'left' ? mirror(pose.frames[pose.reps ? 1 : 0]) : pose.frames[pose.reps ? 1 : 0]); } };
}
