// Front camera + MediaPipe pose landmarks (all files served locally).
import { pointsFromLandmarks } from './poses.js';

let landmarker = null, loading = null;
let stream = null, video = null, canvas = null, ctx = null, raf = 0, onFrame = null, lastTs = -1;

export async function loadModel(onStatus = () => {}) {
  if (landmarker) return landmarker;
  if (loading) return loading;
  loading = (async () => {
    onStatus('Loading pose AI…');
    const { FilesetResolver, PoseLandmarker } = await import('../vendor/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(new URL('../vendor/wasm', import.meta.url).href);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: new URL('../models/pose_landmarker_lite.task', import.meta.url).href, delegate },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU')); }
    catch { landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU')); }
    onStatus('');
    return landmarker;
  })();
  try { return await loading; } catch (e) { loading = null; throw e; }
}

export async function start(videoEl, canvasEl, cb) {
  video = videoEl; canvas = canvasEl; ctx = canvas.getContext('2d'); onFrame = cb;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera. Use Chrome or Safari over https.');
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  loop();
}

export function stop() {
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  if (video) video.srcObject = null;
  ctx?.clearRect(0, 0, canvas.width, canvas.height);
}
export const running = () => !!stream;

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function loop() {
  raf = requestAnimationFrame(loop);
  if (!landmarker || !video || video.readyState < 2) return;
  const ts = performance.now();
  if (ts - lastTs < 45) return; // ~20 fps is plenty and saves battery
  lastTs = ts;
  const w = video.videoWidth, h = video.videoHeight;
  if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
  let res;
  try { res = landmarker.detectForVideo(video, ts); } catch { return; }
  const lm = res.landmarks?.[0];
  ctx.clearRect(0, 0, w, h);
  const out = lm ? onFrame?.(pointsFromLandmarks(lm, w / h)) : onFrame?.(null);
  if (lm) drawSkeleton(lm, w, h, out?.color || '#fff');
}

function drawSkeleton(lm, w, h, color) {
  ctx.lineWidth = Math.max(4, w / 110); ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.fillStyle = color;
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.3 || (lm[b].visibility ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
  }
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lm[i].visibility ?? 1) < 0.3) continue;
    ctx.beginPath(); ctx.arc(lm[i].x * w, lm[i].y * h, ctx.lineWidth * 1.1, 0, 7); ctx.fill();
  }
}
