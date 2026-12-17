/**
 * Sound cues made with the browser's audio engine, so there are no files to
 * load. Every cue is short and quiet enough to sit under a room's chatter.
 */
export type Cue = 'next' | 'bid' | 'tick' | 'lastTick' | 'sold' | 'unsold';

let context: AudioContext | null = null;

const audio = (): AudioContext | null => {
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  // browsers keep audio suspended until the page has been clicked or typed in
  if (context.state === 'suspended') void context.resume();
  return context;
};

interface Note {
  freq: number;
  /** Seconds after the cue starts. */
  at: number;
  length: number;
  wave?: OscillatorType;
  volume?: number;
}

const CUES: Record<Cue, Note[]> = {
  // a new player comes up: two quick rising notes
  next: [
    { freq: 523, at: 0, length: 0.09 },
    { freq: 784, at: 0.09, length: 0.14 },
  ],
  bid: [{ freq: 660, at: 0, length: 0.07, volume: 0.1 }],
  tick: [{ freq: 880, at: 0, length: 0.05, wave: 'square', volume: 0.05 }],
  lastTick: [{ freq: 1320, at: 0, length: 0.12, wave: 'square', volume: 0.06 }],
  // a low knock like a gavel, then a rising chord
  sold: [
    { freq: 150, at: 0, length: 0.12, wave: 'triangle', volume: 0.3 },
    { freq: 523, at: 0.14, length: 0.14 },
    { freq: 659, at: 0.26, length: 0.14 },
    { freq: 784, at: 0.38, length: 0.14 },
    { freq: 1047, at: 0.5, length: 0.4 },
  ],
  // two falling notes
  unsold: [
    { freq: 440, at: 0, length: 0.18, wave: 'triangle' },
    { freq: 330, at: 0.18, length: 0.3, wave: 'triangle' },
  ],
};

export const playCue = (cue: Cue): void => {
  try {
    const ctx = audio();
    if (!ctx) return;
    const start = ctx.currentTime + 0.01;
    for (const note of CUES[cue]) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const peak = note.volume ?? 0.15;
      oscillator.type = note.wave ?? 'sine';
      oscillator.frequency.value = note.freq;
      // quick fade in and out so notes do not click
      gain.gain.setValueAtTime(0.0001, start + note.at);
      gain.gain.exponentialRampToValueAtTime(peak, start + note.at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.length);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(start + note.at);
      oscillator.stop(start + note.at + note.length + 0.02);
    }
  } catch {
    // sound is a nicety; the auction carries on without it
  }
};
