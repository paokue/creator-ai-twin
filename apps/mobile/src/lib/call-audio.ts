import { createAudioPlayer, type AudioPlayer, type AudioSource } from 'expo-audio';

/**
 * A player for a call. Without `keepAudioSessionActive`, iPhones switch the sound off shortly after any player pauses or ends,
 * which also silences the next one while it is still loading (the voice right after the ring).
 */
export const callPlayer = (source: AudioSource) => createAudioPlayer(source, { keepAudioSessionActive: true });

/** remove() alone leaves the sound playing on phones. */
export function stopPlayer(p: AudioPlayer | null) {
  p?.pause();
  p?.remove();
}

/** Plays to the end. Starts once the sound is loaded; fails if nothing is heard in time. `current` turns false when the call moved on. */
export function playToEnd(p: AudioPlayer, current: () => boolean, startWithin = 12_000): Promise<void> {
  return new Promise((done, fail) => {
    const since = Date.now();
    let started = false;
    let problem: string | null | undefined;
    const finish = (then: () => void) => {
      clearInterval(timer);
      sub.remove();
      then();
    };
    const sub = p.addListener('playbackStatusUpdate', (st) => {
      if (st.playing) started = true;
      problem = st.error ? String(st.error) : problem;
      if (st.didJustFinish) finish(done);
    });
    const timer = setInterval(() => {
      if (!current()) return finish(() => {});
      if (started) return;
      if (p.playing) started = true;
      else if (Date.now() - since > startWithin) {
        console.warn('call audio did not start', { problem, loaded: p.isLoaded, buffering: p.isBuffering });
        finish(() => fail(new Error('audio')));
      }
      else if (p.isLoaded) p.play();
    }, 150);
  });
}
