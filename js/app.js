import { POSES, byId, checkPose } from './poses.js';
import { S, save, resetAll, streak, bestStreak, weekCount, levelInfo, mastery, BADGES, totalMins, recordSession, setFeel, dayKey, practicedDays } from './store.js';
import { buildRoutine, dose, unlockedTier, nextUnlock } from './planner.js';
import { createFigure } from './figure.js';
import * as voice from './voice.js';
import * as cam from './camera.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CAT = { yoga: 'Yoga', strength: 'Strength', stretch: 'Stretch' };
let plan;

function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}

// ---------------- navigation ----------------
const VIEWS = ['home', 'library', 'progress', 'rewards', 'settings'];
function show(v) {
  for (const k of VIEWS) $('#v-' + k).hidden = k !== v;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  ({ home: renderHome, library: renderLibrary, progress: renderProgress, rewards: renderRewards, settings: renderSettings })[v]();
  window.scrollTo(0, 0);
  if (location.hash.slice(1) !== v) history.replaceState(null, '', v === 'home' ? location.pathname : '#' + v);
}
document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => show(b.dataset.v)));
$('#btn-settings').onclick = () => show('settings');
$('#back-home').onclick = () => show('home');

// ---------------- home ----------------
const homeFig = createFigure($('#home-fig'));
function renderHome() {
  const st = S();
  const h = new Date().getHours();
  const name = st.settings.name ? ', ' + st.settings.name : '';
  $('#greet').textContent = (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + name;
  $('#streak-n').textContent = streak();
  const days = practicedDays(); const now = new Date();
  const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  $('#week').innerHTML = 'MTWTFSS'.split('').map((l, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i); const k = dayKey(d);
    return `<div class="${days.has(k) ? 'done' : ''} ${k === dayKey() ? 'today' : ''}"><i></i>${l}</div>`;
  }).join('');
  const wk = weekCount(), goal = st.settings.weeklyGoal;
  $('#goal-line').textContent = wk >= goal ? `Weekly goal reached: ${wk} of ${goal} days` : `${wk} of ${goal} days this week`;
  const L = levelInfo();
  $('#lvl-name').textContent = `Level ${L.lvl} · ${L.title}`;
  $('#lvl-xp').textContent = `${L.into} / ${L.need} XP`;
  $('#lvl-bar').style.width = (100 * L.into) / L.need + '%';

  plan = buildRoutine();
  const doneToday = days.has(dayKey());
  $('#plan-title').textContent = doneToday ? 'Practised today. Fancy another round?' : "Your routine for today";
  const uniq = new Set(plan.steps.map((s) => s.id)).size;
  const un = nextUnlock();
  $('#plan-meta').textContent = `${uniq} poses · about ${plan.mins} min` + (un ? ` · Level ${un.tier} poses unlock in ${un.left} session${un.left > 1 ? 's' : ''}` : '');
  $('#plan-notes').innerHTML = plan.notes.map((n) => `<li>${esc(n)}</li>`).join('');
  let lastPh = '';
  $('#plan-steps').innerHTML = plan.steps.map((s, i) => {
    const p = byId[s.id]; const ph = s.phase !== lastPh ? `<span class="ph">${s.phase}</span>` : ''; lastPh = s.phase;
    return `<li>${ph}<div class="mini" data-i="${i}"></div><div><b>${esc(p.name)}</b><span>${s.side ? s.side + ' · ' : ''}${s.reps ? s.reps + ' reps' : s.hold + ' sec'}</span></div></li>`;
  }).join('');
  document.querySelectorAll('#plan-steps .mini').forEach((el) => { const s = plan.steps[+el.dataset.i]; createFigure(el).still(byId[s.id], s.side); });
  const feature = plan.steps.find((s) => s.phase === 'Main') || plan.steps[0];
  homeFig.play(byId[feature.id], { loop: true });
  $('#home-cam').checked = st.settings.camera;
}
$('#home-cam').onchange = (e) => { S().settings.camera = e.target.checked; save(); };
$('#btn-start').onclick = () => startSession(plan.steps, { rest: plan.rest });

// ---------------- library ----------------
let libFilter = 'all';
function renderLibrary() {
  const cats = ['all', 'yoga', 'strength', 'stretch'];
  $('#lib-filter').innerHTML = cats.map((c) => `<button class="btn ${c === libFilter ? 'sel' : ''}" data-c="${c}">${c === 'all' ? 'All' : CAT[c]}</button>`).join('');
  document.querySelectorAll('#lib-filter button').forEach((b) => (b.onclick = () => { libFilter = b.dataset.c; renderLibrary(); }));
  const tier = unlockedTier();
  const list = POSES.filter((p) => libFilter === 'all' || p.cat === libFilter);
  $('#lib').innerHTML = list.map((p) => {
    const m = mastery(p.id);
    return `<button class="card ${p.tier > tier ? 'lock' : ''}" data-id="${p.id}"><div class="fbox"></div><b>${esc(p.name)}</b>
      <span><i class="tag">${CAT[p.cat]}</i><i class="tag">Level ${p.tier}</i></span>
      <span>${m != null ? 'Mastery ' + m + '%' : S().poseStats[p.id] ? 'Practised' : p.tier > tier ? 'Unlocks later, try it anyway' : 'Not tried yet'}</span></button>`;
  }).join('');
  document.querySelectorAll('#lib .card').forEach((c) => { createFigure(c.querySelector('.fbox')).still(byId[c.dataset.id]); c.onclick = () => openPose(byId[c.dataset.id]); });
}
function openPose(p) {
  const d = dose(p);
  const wrap = document.createElement('div'); wrap.className = 'sheet';
  wrap.innerHTML = `<div class="sheet-in" role="dialog" aria-label="${esc(p.name)}">
    <div class="row" style="justify-content:space-between;margin:0"><span><i class="tag">${CAT[p.cat]}</i><i class="tag">Level ${p.tier}</i></span><button class="icon-btn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <div class="sheet-fig"></div>
    <h1>${esc(p.name)}</h1><p class="muted">${esc(p.benefit)}</p>
    <ol>${p.cues.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
    <p class="small muted">Camera tip: ${esc(p.viewHint.toLowerCase())}${p.sided ? '. You will do both sides.' : '.'}</p>
    <button class="btn primary big wide">Practise ${d.reps ? d.reps + ' reps' : d.hold + ' seconds'}</button></div>`;
  document.body.appendChild(wrap);
  const f = createFigure(wrap.querySelector('.sheet-fig')); f.play(p, { loop: true });
  const close = () => { f.stop(); wrap.remove(); };
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  wrap.querySelector('.icon-btn').onclick = close;
  wrap.querySelector('.btn.primary').onclick = () => {
    close();
    const steps = (p.sided ? ['right', 'left'] : [null]).map((side) => ({ id: p.id, phase: 'Single pose', side, hold: d.hold, reps: d.reps }));
    startSession(steps, { rest: 8, single: true });
  };
}

// ---------------- progress ----------------
function renderProgress() {
  const st = S(); const n = st.sessions.length;
  const forms = st.sessions.slice(-5).map((s) => s.avgForm).filter((f) => f != null);
  const avgF = forms.length ? Math.round(forms.reduce((a, b) => a + b, 0) / forms.length) + '%' : '–';
  const stats = [['hl', streak(), 'day streak'], ['', bestStreak(), 'best streak'], ['', n, 'sessions'], ['', totalMins(), 'minutes'], ['', avgF, 'recent form'], ['', Math.round(st.intensity * 100) + '%', 'routine intensity']];
  $('#stats').innerHTML = stats.map(([c, v, l]) => `<div class="stat ${c}"><b>${v}</b><span>${l}</span></div>`).join('');
  $('#prog-title').textContent = n ? 'Your progress' : 'Your progress starts today';

  // calendar: 5 weeks, Monday first
  const byDay = {}; for (const s of st.sessions) byDay[s.date] = (byDay[s.date] || 0) + s.mins;
  const now = new Date(); const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() + 6) % 7) - 28);
  let cal = 'MTWTFSS'.split('').map((l) => `<div class="h">${l}</div>`).join('');
  for (let i = 0; i < 35; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const k = dayKey(d); const m = byDay[k] || 0;
    const lvl = m === 0 ? '' : m < 8 ? 'd1' : m < 15 ? 'd2' : 'd3';
    cal += `<div class="${lvl} ${k === dayKey() ? 't' : ''}" title="${k}: ${Math.round(m)} min">${d > now ? '' : d.getDate()}</div>`;
  }
  $('#cal').innerHTML = cal;

  const days = []; for (let i = 13; i >= 0; i--) { const d = new Date(now); d.setDate(now.getDate() - i); days.push(d); }
  const max = Math.max(10, ...days.map((d) => byDay[dayKey(d)] || 0));
  $('#mins').innerHTML = days.map((d) => { const m = byDay[dayKey(d)] || 0; return `<div title="${Math.round(m)} min"><i class="${m ? '' : 'z'}" style="height:${(m / max) * 100}%"></i><span>${'SMTWTFS'[d.getDay()]}</span></div>`; }).join('');

  drawTrend();
  const practised = POSES.filter((p) => st.poseStats[p.id]);
  $('#mastery').innerHTML = practised.length ? practised.map((p) => {
    const m = mastery(p.id); const c = st.poseStats[p.id].count;
    return `<div class="mrow"><span>${esc(p.name)}</span><div class="bar"><i style="width:${m ?? 0}%;background:${m == null ? 'var(--line)' : m >= 80 ? 'var(--good)' : m >= 55 ? 'var(--warn)' : 'var(--bad)'}"></i></div><b>${m != null ? m + '%' : c + '×'}</b></div>`;
  }).join('') : '<p class="empty">Finish a session with the camera on to see a form score for each pose.</p>';
}
function drawTrend() {
  const svg = $('#trend'); const W = svg.clientWidth || 600, H = 160;
  const pts = S().sessions.filter((s) => s.avgForm != null).slice(-20);
  if (pts.length < 2) { svg.innerHTML = `<text x="0" y="24">Your trend appears after two sessions with the camera on.</text>`; return; }
  const x = (i) => 30 + (i * (W - 40)) / (pts.length - 1), y = (v) => H - 20 - ((v - 0) / 100) * (H - 34);
  const line = pts.map((s, i) => `${x(i)},${y(s.avgForm)}`).join(' ');
  svg.innerHTML = [0, 50, 100].map((v) => `<line x1="30" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".12"/><text x="0" y="${y(v) + 4}">${v}</text>`).join('') +
    `<polyline points="${line}" fill="none" stroke="var(--coral)" stroke-width="3" stroke-linejoin="round"/>` +
    pts.map((s, i) => `<circle cx="${x(i)}" cy="${y(s.avgForm)}" r="4" fill="var(--coral)"/>`).join('') +
    `<text x="${x(pts.length - 1) - 30}" y="${y(pts.at(-1).avgForm) - 10}" style="fill:var(--ink);font-weight:700">${pts.at(-1).avgForm}%</text>`;
}
const trendObs = new ResizeObserver(() => { if (!$('#v-progress').hidden) drawTrend(); });
trendObs.observe($('#trend'));

// ---------------- rewards ----------------
const ICON = {
  seed: 'M12 20v-7m0 0c0-4 3-6 7-6 0 4-3 6-7 6Zm0 0c0-3-2-5-6-5 0 3 2 5 6 5Z',
  flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-4.8 0 1.8 1 2.8 2 2.8 0-3-1-5.5.6-8Z',
  flame2: 'M8 4c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-3.8M16 4c1 3 4 4 4 8a4 4 0 0 1-8 0',
  crown: 'M4 17 3 7l5 4 4-6 4 6 5-4-1 10Z',
  ten: 'M6 8l2-1v10M13 12a3 5 0 1 0 6 0 3 5 0 1 0-6 0',
  medal: 'M12 21a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-4-12L6 3h4l2 4 2-4h4l-2 6',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-3.5a.5.5 0 1 0 0-1',
  star: 'M12 3l2.7 5.6 6.1.8-4.4 4.3 1.1 6.1L12 17l-5.5 2.8 1.1-6.1-4.4-4.3 6.1-.8Z',
  sunrise: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 4v4M4.5 9.5l2 2M19.5 9.5l-2 2',
  moon: 'M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5Z',
  lotus: 'M12 19c-3-2-4-5-4-8 2 1 3.4 2.5 4 4 .6-1.5 2-3 4-4 0 3-1 6-4 8Zm0 0c-4 0-8-2-9-6 2 0 4 .6 5.5 2M12 19c4 0 8-2 9-6-2 0-4 .6-5.5 2M12 4c1.5 2 2 4 1.6 6M12 4c-1.5 2-2 4-1.6 6',
};
const badgeSvg = (b, on = true) => `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="${on ? 'var(--coral)' : 'var(--line)'}"/><g transform="translate(12 12)"><path d="${ICON[b.icon]}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
function renderRewards() {
  const L = levelInfo();
  $('#rw-lvl').textContent = L.lvl; $('#rw-title').textContent = L.title;
  $('#rw-xp').textContent = `${S().xp} XP total · ${L.need - L.into} XP to level ${L.lvl + 1}`;
  $('#rw-bar').style.width = (100 * L.into) / L.need + '%';
  const got = S().badges;
  $('#badges').innerHTML = BADGES.map((b) => `<div class="badge ${got[b.id] ? '' : 'off'}">${badgeSvg(b, !!got[b.id])}<b>${b.name}</b><span>${b.desc}</span></div>`).join('');
}

// ---------------- settings ----------------
function renderSettings() {
  const st = S().settings;
  $('#set-name').value = st.name; $('#set-rate').value = st.rate; $('#set-goal').value = st.weeklyGoal;
  $('#set-cam').checked = st.camera; $('#set-wait').checked = st.waitForPose;
  fillVoices(); setTimeout(fillVoices, 600);
  $('#reset-row').innerHTML = '<button class="btn danger" id="reset">Reset all progress</button>';
  $('#reset').onclick = askReset;
}
function fillVoices() {
  const vs = voice.listVoices();
  $('#set-voice').innerHTML = vs.length ? vs.map((v) => `<option ${v.name === voice.voiceName() ? 'selected' : ''} value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join('') : '<option>Default voice</option>';
  $('#voice-note').textContent = voice.supported ? (vs.length ? 'Female voices are listed first.' : 'Voices are still loading…') : 'This browser has no speech voices.';
}
$('#set-name').oninput = (e) => { S().settings.name = e.target.value.trim().slice(0, 30); save(); };
$('#set-voice').onchange = (e) => voice.setVoice(e.target.value);
$('#set-rate').oninput = (e) => { S().settings.rate = +e.target.value; save(); };
$('#set-goal').onchange = (e) => { S().settings.weeklyGoal = Math.min(7, Math.max(1, +e.target.value || 4)); e.target.value = S().settings.weeklyGoal; save(); };
$('#set-cam').onchange = (e) => { S().settings.camera = e.target.checked; save(); };
$('#set-wait').onchange = (e) => { S().settings.waitForPose = e.target.checked; save(); };
$('#test-voice').onclick = () => { voice.unlock(); voice.say(`Hi${S().settings.name ? ' ' + S().settings.name : ''}! I'm your trainer. Let's breathe in deeply, and begin.`, { urgent: true }); };
function askReset() {
  $('#reset-row').innerHTML = '<span>Delete all sessions, streaks and badges?</span><button class="btn danger" id="reset-yes">Yes, reset</button><button class="btn" id="reset-no">Cancel</button>';
  $('#reset-yes').onclick = () => { resetAll(); toast('Progress reset'); show('home'); };
  $('#reset-no').onclick = renderSettings;
}
$('#export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S(), null, 1)], { type: 'application/json' }));
  a.download = `pose-coach-backup-${dayKey()}.json`; a.click();
};
$('#import').onchange = async (e) => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data.sessions)) throw 0;
    localStorage.setItem('posecoach.v1', JSON.stringify(data)); location.reload();
  } catch { toast('That file is not a Pose Coach backup'); }
};

// ---------------- practice session ----------------
const pFig = createFigure($('#p-fig'));
const RING = 326.7;
let sess = null, timer = 0;
const SPEED = new URLSearchParams(location.search).has('fast') ? 20 : 1; // test hook

function setRing(frac) { $('#ring').style.strokeDashoffset = RING * (1 - Math.max(0, Math.min(1, frac))); }
const sideTxt = (s) => (s ? ` (${s} side)` : '');

async function startSession(steps, { rest = 8, single = false } = {}) {
  voice.unlock();
  const st = S();
  sess = {
    steps, rest, single, i: 0, phase: 'ready', t: 0, paused: false, activeSecs: 0, closeArm: 0,
    results: steps.map((s) => ({ id: s.id, side: s.side, target: s.hold || s.reps, done: false, form: null })),
    cam: false, smooth: null, vis: false, invisFor: 0, tip: null, lastTip: '', lastTipAt: 0, lastPraiseAt: 0, inPose: 0, said: {},
  };
  $('#practice').hidden = false; $('#toast').hidden = true; document.body.style.overflow = 'hidden';
  $('#p-tip').textContent = '';
  if (st.settings.camera) startCamera();
  const uniq = new Set(steps.map((s) => s.id)).size;
  const hi = `Hi${st.settings.name ? ' ' + st.settings.name : ''}!`;
  voice.say(single ? `${hi} Let's practise ${byId[steps[0].id].name}.` : `${hi} Welcome to today's practice. We have ${uniq} poses, about ${Math.max(1, Math.round(steps.length * 0.6))} minutes. Let's begin with a few slow breaths.`, { urgent: true });
  enterStep(0, true);
  clearInterval(timer);
  let last = performance.now();
  timer = setInterval(() => { const now = performance.now(); tick(((now - last) / 1000) * SPEED); last = now; }, 100);
}

async function startCamera() {
  $('#stage').classList.add('with-cam'); $('#cam-box').hidden = false;
  const msg = $('#cam-msg'); msg.textContent = 'Starting camera…';
  try {
    await cam.start($('#video'), $('#overlay'), onPose);
    await cam.loadModel((s) => (msg.textContent = s));
    sess && (sess.cam = true);
    msg.textContent = '';
    $('#form-meter').hidden = false;
  } catch (e) {
    cam.stop();
    $('#stage').classList.remove('with-cam'); $('#cam-box').hidden = true;
    toast(e?.name === 'NotAllowedError' ? 'Camera blocked: continuing with timer and voice only' : 'Camera unavailable: continuing with timer and voice only', 4000);
    console.warn(e);
  }
}

function enterStep(i, first = false) {
  const s = sess.steps[i]; const pose = byId[s.id];
  sess.i = i; sess.phase = 'ready'; sess.t = 0; sess.scores = []; sess.reps = 0; sess.repDown = false; sess.said = {}; sess.inPose = 0; sess.smooth = null;
  sess.readyFor = first ? 12 : sess.rest;
  pFig.play(pose, { side: s.side });
  $('#p-name').textContent = pose.name + sideTxt(s.side);
  $('#p-label').textContent = first ? 'First up' : 'Get ready';
  $('#p-tip').textContent = pose.viewHint + '. ' + pose.cues[0];
  $('#p-phase').textContent = `${s.phase} · ${i + 1} of ${sess.steps.length}`;
  $('#p-bar').style.width = (100 * i) / sess.steps.length + '%';
  const prev = sess.steps[i - 1];
  let text;
  if (prev && prev.id === s.id) text = `Now the ${s.side} side.`;
  else {
    const phaseIntro = !prev || prev.phase !== s.phase ? { 'Warm-up': "Let's warm up. ", Main: 'Now for the main practice. ', 'Cool-down': 'Time to cool down. ' }[s.phase] || '' : '';
    text = `${phaseIntro}${first ? '' : 'Next, '}${pose.name}${s.side ? ', ' + s.side + ' side' : ''}. ${sess.cam ? pose.viewHint + '. ' : ''}${pose.cues.join(' ')}`;
  }
  text += s.reps ? ` Let's do ${s.reps} reps.` : ` We'll hold for ${s.hold} seconds.`;
  voice.say(text);
}

function beginHold() {
  const s = sess.steps[sess.i];
  sess.phase = 'hold'; sess.t = 0;
  $('#p-label').textContent = s.reps ? 'Reps' : 'Hold';
  voice.say(s.reps ? (sess.cam ? 'Begin. I\'ll count for you.' : 'Begin. Follow my count.') : 'Begin. Hold and breathe.', { urgent: !voice.speaking() });
}

function finishStep() {
  const r = sess.results[sess.i];
  r.done = true;
  if (sess.scores.length >= 8) r.form = Math.round(sess.scores.reduce((a, b) => a + b, 0) / sess.scores.length);
  if (sess.i + 1 >= sess.steps.length) return endSession(true);
  voice.say(['And release.', 'And relax.', 'Well done, release.'][sess.i % 3], { urgent: true });
  enterStep(sess.i + 1);
}

function tick(dt) {
  if (!sess || sess.paused) return;
  const s = sess.steps[sess.i]; const pose = byId[s.id];
  sess.t += dt; sess.activeSecs += dt;
  const now = Date.now();
  if (sess.cam && !sess.vis) sess.invisFor += dt; else sess.invisFor = 0;
  if (sess.cam) {
    $('#form-val').textContent = sess.vis && sess.smooth != null ? Math.round(sess.smooth) + '%' : '–';
    $('#form-bar').style.width = (sess.vis ? sess.smooth || 0 : 0) + '%';
    $('#form-bar').style.background = colorFor(sess.smooth);
  }

  if (sess.phase === 'ready') {
    const left = Math.max(0, sess.readyFor - sess.t);
    $('#p-time').textContent = Math.ceil(left); $('#p-unit').textContent = 'get ready'; setRing(left / sess.readyFor);
    if (left <= 0 && (!voice.speaking() || sess.t > sess.readyFor + 15)) {
      if (sess.cam && S().settings.waitForPose && !s.reps) { sess.phase = 'align'; sess.t = 0; $('#p-label').textContent = 'Get into position'; }
      else beginHold();
    }
    return;
  }
  if (sess.phase === 'align') {
    $('#p-time').textContent = s.hold; $('#p-unit').textContent = 'sec'; setRing(1);
    $('#p-tip').textContent = sess.vis ? (sess.tip || 'Looking good, hold it…') : 'Step back so your whole body is in view';
    if (!sess.said.align && sess.t > 1.5) { sess.said.align = 1; voice.say("I'll start the timer as soon as you're in position."); }
    if (sess.inPose >= 0.8 || sess.t >= 12) beginHold();
    return;
  }
  // hold / reps
  if (s.reps) {
    if (!sess.cam || sess.invisFor > 4) {
      // no camera: lead a steady tempo, 4 s per rep
      const n = Math.floor(sess.t / 4); const ph = sess.t % 4;
      if (ph < 0.15 && !sess.said['d' + n]) { sess.said['d' + n] = 1; voice.say('Down…', { urgent: true }); }
      if (ph > 2 && !sess.said['u' + n]) { sess.said['u' + n] = 1; sess.reps = n + 1; voice.say(String(sess.reps), { urgent: true }); }
    }
    $('#p-time').textContent = sess.reps; $('#p-unit').textContent = `of ${s.reps} reps`; setRing(sess.reps / s.reps);
    if (sess.cam && sess.vis) $('#p-tip').textContent = sess.tip || (sess.repDown ? 'And up!' : 'Sit back and down');
    if (sess.reps >= s.reps || sess.t > s.reps * 10 + 30) finishStep();
    return;
  }
  const left = s.hold - sess.t;
  $('#p-time').textContent = Math.max(0, Math.ceil(left)); $('#p-unit').textContent = 'sec'; setRing(left / s.hold);
  if (s.hold >= 20 && left <= s.hold / 2 && !sess.said.half) { sess.said.half = 1; if (!voice.speaking()) voice.say('Halfway there.'); }
  if (left <= 5 && !sess.said.five && s.hold >= 15) { sess.said.five = 1; voice.say('Five more seconds.', { urgent: true }); }
  if (sess.cam && sess.vis) {
    $('#p-tip').textContent = sess.tip || 'Great form, hold it there';
    if (sess.tip && sess.smooth < 72 && voice.sinceSpoke() > 5000 && !voice.speaking() && left > 4 && (sess.tip !== sess.lastTip || now - sess.lastTipAt > 12000)) {
      voice.say(sess.tip); sess.lastTip = sess.tip; sess.lastTipAt = now;
    } else if (sess.smooth >= 85 && now - sess.lastPraiseAt > 15000 && voice.sinceSpoke() > 6000 && left > 6) {
      voice.say(voice.line.praise()); sess.lastPraiseAt = now;
    }
  } else if (sess.cam && sess.invisFor > 3 && voice.sinceSpoke() > 9000 && left > 5) {
    $('#p-tip').textContent = 'I can\'t see your whole body. Move back a little.';
    voice.say('I can\'t quite see you. Step back so your whole body is in the frame.');
  } else if (!sess.cam) {
    $('#p-tip').textContent = pose.cues[Math.min(pose.cues.length - 1, Math.floor(sess.t / 7))];
    if (voice.sinceSpoke() > 11000 && left > 7) voice.say(voice.line.breath());
  }
  if (left <= 0) finishStep();
}

function colorFor(v) { return v == null ? '#ffffff' : v >= 80 ? '#3ddc97' : v >= 55 ? '#ffc24b' : '#ff6b6b'; }

function onPose(p) {
  if (!sess) return null;
  const s = sess.steps[sess.i]; const pose = byId[s.id];
  if (!p) { sess.vis = false; $('#cam-msg').textContent = sess.cam ? 'Step into the frame' : $('#cam-msg').textContent; return null; }
  const r = checkPose(pose, p);
  if (!r.visible) { sess.vis = false; if (sess.cam) $('#cam-msg').textContent = 'Move back: whole body in view'; return { color: '#ffffff' }; }
  sess.vis = true; if (sess.cam) $('#cam-msg').textContent = '';
  sess.smooth = sess.smooth == null ? r.score : sess.smooth * 0.82 + r.score * 0.18;
  sess.tip = r.tip;
  if (sess.phase === 'align') sess.inPose = sess.smooth >= 60 ? sess.inPose + 0.05 : 0;
  if (sess.phase === 'hold' && !sess.paused) {
    if (s.reps && pose.repDown) {
      if (!sess.repDown && pose.repDown(r.m)) { sess.repDown = true; sess.scores.push(Math.max(r.score, 70)); }
      else if (sess.repDown && pose.repUp(r.m)) { sess.repDown = false; sess.reps++; voice.say(String(sess.reps), { urgent: true }); }
      sess.scores.push(r.score);
    } else sess.scores.push(r.score);
  }
  return { color: colorFor(sess.smooth) };
}

$('#p-pause').onclick = () => {
  if (!sess) return;
  sess.paused = !sess.paused;
  $('#p-pause-ico').innerHTML = sess.paused ? '<path d="M7 4.5v15l12-7.5Z"/>' : '<path d="M7 5h4v14H7Zm6 0h4v14h-4Z"/>';
  $('#p-pause').setAttribute('aria-label', sess.paused ? 'Resume' : 'Pause');
  $('#p-label').textContent = sess.paused ? 'Paused' : sess.phase === 'hold' ? 'Hold' : 'Get ready';
  voice.say(sess.paused ? 'Paused. Take your time.' : "Let's continue.", { urgent: true });
};
$('#p-skip').onclick = () => { if (!sess) return; if (sess.i + 1 >= sess.steps.length) return endSession(false); voice.stop(); enterStep(sess.i + 1); };
$('#p-prev').onclick = () => { if (!sess || sess.i === 0) return; voice.stop(); enterStep(sess.i - 1); };
$('#p-mute').onclick = () => { voice.setMuted(!voice.isMuted()); $('#p-wave').style.display = voice.isMuted() ? 'none' : ''; toast(voice.isMuted() ? 'Voice off' : 'Voice on', 1200); };
$('#p-close').onclick = () => {
  if (!sess) return;
  if (Date.now() - sess.closeArm < 3000) return endSession(false);
  sess.closeArm = Date.now(); toast('Tap ✕ again to end the session', 3000);
};

function endSession(completed) {
  clearInterval(timer); cam.stop(); pFig.stop(); voice.stop();
  const s = sess; sess = null;
  $('#practice').hidden = true; document.body.style.overflow = '';
  $('#stage').classList.remove('with-cam'); $('#cam-box').hidden = true; $('#form-meter').hidden = true;
  if (!s.results.some((r) => r.done)) { show('home'); return; }
  const res = recordSession({ poses: s.results, secs: s.activeSecs, completed });
  showSummary(res, completed);
}

// ---------------- summary ----------------
function showSummary({ sess: se, pts, newBadges, levelUp, streak: stk }, completed) {
  $('#summary').hidden = false;
  $('#sum-title').textContent = completed ? 'Wonderful work!' : 'Nice effort!';
  $('#sum-sub').textContent = `${se.mins} minutes · ${se.poses.filter((p) => p.done).length} pose${se.poses.filter((p) => p.done).length === 1 ? '' : 's'} · ${stk} day streak`;
  $('#sum-pts').textContent = se.points;
  const labels = { base: 'Showing up', poses: 'Poses completed', form: 'Form bonus', streak: 'Streak bonus', finish: 'Finished the routine' };
  $('#sum-break').innerHTML = Object.entries(pts).filter(([, v]) => v).map(([k, v]) => `<li><span>${labels[k]}</span><b>+${v}</b></li>`).join('');
  const L = levelInfo();
  $('#sum-badges').innerHTML = (levelUp ? `<div class="badge"><div class="lvl-badge" style="width:48px;height:48px;font-size:22px;color:#fff">${L.lvl}</div><div><b>Level up! ${L.title}</b><span>You reached level ${L.lvl}</span></div></div>` : '') +
    newBadges.map((b) => `<div class="badge">${badgeSvg(b)}<div><b>New badge: ${b.name}</b><span>${b.desc}</span></div></div>`).join('');
  const done = se.poses.filter((p) => p.form != null);
  $('#sum-poses').innerHTML = done.length ? '<h2>Form by pose</h2>' + done.map((p) => `<div class="mrow"><span>${esc(byId[p.id].name)}${p.side ? ' (' + p.side[0].toUpperCase() + ')' : ''}</span><div class="bar"><i style="width:${p.form}%;background:${p.form >= 80 ? 'var(--good)' : p.form >= 55 ? 'var(--warn)' : 'var(--bad)'}"></i></div><b>${p.form}%</b></div>`).join('') : '';
  document.querySelectorAll('#feel button').forEach((b) => b.classList.remove('sel'));
  const extra = newBadges.length ? ` And you earned a new badge: ${newBadges[0].name}!` : '';
  voice.say(`${completed ? 'Wonderful work today!' : 'Nice effort today.'} You earned ${se.points} points${stk > 1 ? ` and you're on a ${stk} day streak` : ''}.${levelUp ? ` You reached level ${L.lvl}.` : ''}${extra} How did that feel?`, { urgent: true });
  confetti();
}
document.querySelectorAll('#feel button').forEach((b) => (b.onclick = () => {
  setFeel(b.dataset.f);
  document.querySelectorAll('#feel button').forEach((x) => x.classList.toggle('sel', x === b));
  toast({ easy: "Got it, I'll make the next one a bit harder", right: "Great, we'll keep this pace", hard: "Okay, I'll make the next one gentler" }[b.dataset.f]);
}));
$('#sum-done').onclick = () => { $('#summary').hidden = true; voice.stop(); show('home'); };

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#confetti'), x = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const cols = ['#ff6f59', '#ffd3a5', '#4a3170', '#22b07d', '#ffc24b'];
  const ps = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, r: Math.random() * 6.3, s: 5 + Math.random() * 6, c: cols[Math.floor(Math.random() * 5)] }));
  const t0 = performance.now();
  (function f(now) {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.r += 0.1; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    if (now - t0 < 3500) requestAnimationFrame(f); else x.clearRect(0, 0, c.width, c.height);
  })(t0);
}

// ---------------- boot ----------------
const start = location.hash.slice(1);
show(VIEWS.includes(start) ? start : 'home');
if (!S().sessions.length) setTimeout(() => toast('Welcome! Tap Start practice to begin your first session', 4000), 600);
document.addEventListener('visibilitychange', () => { if (document.hidden && sess && !sess.paused) $('#p-pause').click(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
