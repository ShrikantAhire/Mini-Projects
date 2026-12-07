// The preview's PlaybackEngine, shared so the timeline and shortcuts can seek / play.
export const engineRef = { current: null };

export function seek(t) {
  engineRef.current?.seek(t);
}
