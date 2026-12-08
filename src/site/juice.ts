/**
 * ドパミン演出エンジン:
 *   - Web Audio API によるゼロ遅延チップチューン/シンセ効果音（外部音声ファイル不要！）
 *   - Canvas パーティクルによる Q.E.D. 紙吹雪 & ボス撃破スパーク
 */

let audioCtx: AudioContext | null = null;
let soundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

function getAudio(): AudioContext | null {
  if (!soundEnabled || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.12,
  delay = 0
): void {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playClick(): void {
  playTone(620, 0.05, 'sine', 0.06);
}

export function playCorrect(combo = 1): void {
  const boost = Math.min(combo - 1, 6) * 45;
  playTone(523.25 + boost, 0.11, 'triangle', 0.12, 0);
  playTone(659.25 + boost, 0.14, 'triangle', 0.12, 0.07);
  playTone(783.99 + boost, 0.2, 'sine', 0.13, 0.14);
}

export function playQed(combo = 1): void {
  const boost = Math.min(combo - 1, 5) * 30;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n + boost, idx === notes.length - 1 ? 0.42 : 0.12, 'triangle', 0.13, idx * 0.075);
  });
  playTone(1318.5 + boost, 0.35, 'sine', 0.08, 0.26);
}

export function playBossHit(): void {
  playTone(140, 0.18, 'sawtooth', 0.14, 0);
  playTone(92, 0.22, 'square', 0.1, 0.05);
  playTone(880, 0.18, 'triangle', 0.12, 0.08);
  playTone(1174.66, 0.28, 'sine', 0.13, 0.16);
}

export function playLevelUp(): void {
  const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1318.5];
  melody.forEach((freq, i) => {
    playTone(freq, i === melody.length - 1 ? 0.5 : 0.11, 'square', 0.075, i * 0.085);
  });
}

export function playError(): void {
  playTone(240, 0.12, 'sawtooth', 0.07, 0);
  playTone(185, 0.18, 'sawtooth', 0.07, 0.09);
}

// ---------- Canvas 紙吹雪パーティクルエンジン ----------

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  life: number;
  maxLife: number;
  shape: 'rect' | 'circle';
}

const CONFETTI_COLORS = ['#22d3ee', '#a855f7', '#10b981', '#f59e0b', '#fb7185', '#38bdf8', '#facc15'];

export function launchConfetti(intensity: 'normal' | 'epic' = 'normal'): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const count = intensity === 'epic' ? 140 : 65;
  const particles: Particle[] = [];
  const origins =
    intensity === 'epic'
      ? [
          { x: canvas.width * 0.25, y: canvas.height * 0.5 },
          { x: canvas.width * 0.5, y: canvas.height * 0.42 },
          { x: canvas.width * 0.75, y: canvas.height * 0.5 },
        ]
      : [{ x: canvas.width * 0.5, y: canvas.height * 0.45 }];

  for (let i = 0; i < count; i++) {
    const origin = origins[i % origins.length];
    const angle = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * (intensity === 'epic' ? 13 : 9);
    particles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (4 + Math.random() * 4),
      size: 5 + Math.random() * 6,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.3,
      life: 0,
      maxLife: 65 + Math.random() * 45,
      shape: Math.random() > 0.35 ? 'rect' : 'circle',
    });
  }

  let frame = 0;
  const tick = () => {
    frame++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of particles) {
      p.life++;
      if (p.life >= p.maxLife) continue;
      alive++;
      p.vy += 0.28; // gravity
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vRot;

      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (alive > 0 && frame < 180) {
      requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  };
  requestAnimationFrame(tick);
}
