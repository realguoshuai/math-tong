/**
 * Web Audio API 轻音效与庆祝彩带引擎（零音频文件依赖、静音可控、iOS Safari 安全）
 */

import { store } from '../store.js';

let audioCtx = null;

function getAudioContext() {
  if (!store.getState().soundEnabled) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(freq, duration = 0.11, type = 'sine', gainPeak = 0.08, delay = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // 静默跳过受限环境
  }
}

export const sfx = {
  tap() {
    playTone(520, 0.055, 'sine', 0.045);
  },
  correct() {
    playTone(587.33, 0.09, 'sine', 0.08, 0);
    playTone(880, 0.14, 'sine', 0.085, 0.075);
  },
  combo(streak = 2) {
    const boost = Math.min(streak, 6) * 45;
    playTone(620 + boost, 0.08, 'triangle', 0.08, 0);
    playTone(920 + boost, 0.15, 'sine', 0.09, 0.07);
  },
  wrong() {
    playTone(260, 0.11, 'triangle', 0.07, 0);
    playTone(210, 0.14, 'triangle', 0.065, 0.085);
  },
  ko() {
    playTone(523.25, 0.08, 'triangle', 0.085, 0);
    playTone(659.25, 0.08, 'triangle', 0.085, 0.07);
    playTone(783.99, 0.1, 'triangle', 0.09, 0.14);
    playTone(1046.5, 0.22, 'sine', 0.095, 0.22);
  },
  victory() {
    playTone(523.25, 0.1, 'sine', 0.08, 0);
    playTone(659.25, 0.1, 'sine', 0.08, 0.09);
    playTone(783.99, 0.12, 'sine', 0.085, 0.18);
    playTone(1046.5, 0.26, 'sine', 0.09, 0.28);
  }
};

/**
 * 轻量 CSS 彩带粒子庆祝（纯 DOM，1.1 秒后自动销毁）
 */
export function burstConfetti() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.className = 'confetti-layer';
  const colors = ['#2563EB', '#10B981', '#F59E0B', '#E11D48', '#8B5CF6'];
  for (let i = 0; i < 24; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
    const dist = 70 + Math.random() * 110;
    piece.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    piece.style.setProperty('--dy', `${Math.sin(angle) * dist - 40}px`);
    piece.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 540)}deg`);
    piece.style.background = colors[i % colors.length];
    host.appendChild(piece);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 1100);
}
