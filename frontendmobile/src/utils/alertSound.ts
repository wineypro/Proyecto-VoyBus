import { Platform, Vibration } from 'react-native';

export function playStopAlertSound() {
  if (Platform.OS === 'web') {
    try {
      if (typeof window === 'undefined') return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq: number, startOffset: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.25, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration);
      };

      // Doble timbre corto de aviso de parada
      playTone(880, 0, 0.16);
      playTone(1174.66, 0.18, 0.22);
    } catch {
      // El navegador puede bloquear audio si aún no hubo interacción del usuario
    }
    return;
  }

  try {
    Vibration.vibrate([0, 220, 120, 220]);
  } catch {
    // Ignorar si el dispositivo no soporta vibración
  }
}