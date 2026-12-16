// Trainer voice: browser speech synthesis with a preference for female voices.
import { S, save } from './store.js';

const synth = window.speechSynthesis;
const FEMALE = ['female', 'samantha', 'victoria', 'karen', 'moira', 'tessa', 'fiona', 'serena', 'allison', 'ava', 'susan', 'zira', 'hazel',
  'heera', 'veena', 'kalpana', 'raveena', 'lekha', 'aria', 'jenny', 'sonia', 'libby', 'natasha', 'clara', 'emma', 'michelle', 'nora', 'zoe',
  'google uk english female', 'google us english', 'microsoft neerja', 'swara', 'kathy', 'joanna', 'salli', 'kendra', 'kimberly', 'ivy', 'amy'];
const MALE = ['male', 'daniel', 'alex', 'fred', 'david', 'mark', 'george', 'rishi', 'ravi', 'aaron', 'arthur', 'gordon', 'oliver', 'thomas', 'guy', 'ryan', 'prabhat'];

let voices = [];
let chosen = null;
let muted = false;
let lastSpoke = 0;

function score(v) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (!v.lang.toLowerCase().startsWith('en')) s -= 50;
  if (FEMALE.some((f) => n.includes(f))) s += 20;
  if (MALE.some((m) => new RegExp('\\b' + m + '\\b').test(n))) s -= 30;
  if (/natural|neural|premium|enhanced|online/.test(n)) s += 6;
  if (v.localService) s += 1;
  return s;
}

export function listVoices() {
  return voices.filter((v) => v.lang.toLowerCase().startsWith('en')).sort((a, b) => score(b) - score(a));
}
function pick() {
  voices = synth ? synth.getVoices() : [];
  const want = S().settings.voiceName;
  chosen = voices.find((v) => v.name === want) || listVoices()[0] || null;
}
if (synth) { pick(); synth.onvoiceschanged = pick; }

export const voiceName = () => chosen?.name || 'Default voice';
export function setVoice(name) { S().settings.voiceName = name; save(); pick(); }
export function setMuted(m) { muted = m; if (m) synth?.cancel(); }
export const isMuted = () => muted;
export const supported = !!synth;

// Speak. `urgent` interrupts what is being said; otherwise it queues.
export function say(text, { urgent = false } = {}) {
  if (!synth || muted || !text) return Promise.resolve();
  if (urgent) synth.cancel();
  return new Promise((res) => {
    const u = new SpeechSynthesisUtterance(text);
    if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
    u.rate = S().settings.rate || 0.95;
    u.pitch = chosen && /female|zira|samantha|google/i.test(chosen.name) ? 1.05 : 1.15;
    u.onend = u.onerror = () => res();
    lastSpoke = Date.now();
    synth.speak(u);
    setTimeout(res, 2000 + text.length * 90); // safety if onend never fires
  });
}
export const speaking = () => !!synth?.speaking;
export const sinceSpoke = () => Date.now() - lastSpoke;
export function stop() { synth?.cancel(); }
// iOS needs a speak() inside a tap before audio works
export function unlock() { if (!synth) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }

const PRAISE = ['Beautiful, hold it right there.', 'Lovely form, keep breathing.', "That's it, you're doing great.", 'Nice and steady.', 'Perfect, stay with your breath.'];
const BREATH = ['Breathe in deeply… and breathe out slowly.', 'Keep your breath slow and even.', 'Relax your face and jaw.', 'Soften your shoulders.'];
export const line = {
  praise: () => PRAISE[Math.floor(Math.random() * PRAISE.length)],
  breath: () => BREATH[Math.floor(Math.random() * BREATH.length)],
};
