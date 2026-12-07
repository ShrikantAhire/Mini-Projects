/**
 * PlaybackEngine drives a hidden <video> element through the edit list and paints
 * each frame onto a canvas with renderFrame().
 *
 * Timeline time is the master clock. While playing, we read video.currentTime,
 * convert it back to timeline time, and jump to the next clip's in-point when the
 * current clip runs out. Audio goes through Web Audio so clip volume can exceed 100%.
 *
 * The same class powers the real-time MediaRecorder export fallback.
 */
import { locate, totalDuration, clipLength } from './time.js';
import { renderFrame, drawSource, transitionState } from './render.js';
import { timelineWords, buildChunks } from './captions/timeline.js';
import { DEFAULT_SETTINGS } from './captions/styles.js';

export class PlaybackEngine {
  /**
   * @param o.video       HTMLVideoElement with the source loaded
   * @param o.canvas      output canvas (its width/height define the render size)
   * @param o.getProject  () => project
   * @param o.getAssets   () => { imageKey: HTMLImageElement }
   * @param o.onTime      (t) => void, called every frame while playing
   * @param o.onState     (playing) => void
   * @param o.audioDestination optional AudioNode to route audio to (export); default = speakers
   * @param o.holdFrameAt optional async (srcTime) => CanvasImageSource for scrubbing into dissolves
   */
  constructor(o) {
    Object.assign(this, o);
    this.ctx = this.canvas.getContext('2d');
    this.t = 0;
    this.playing = false;
    this.index = 0;
    this.hitBoxes = [];
    this.hold = document.createElement('canvas');
    this.holdValid = false;
    this._chunkKey = null;
    this._raf = 0;
    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
    this.video.addEventListener('seeked', () => this.draw());
    this.video.addEventListener('loadeddata', () => this.draw());
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    this.pause();
    try {
      this.audioCtx?.close();
    } catch {}
  }

  /** Lazily build the Web Audio graph (must happen after a user gesture). */
  ensureAudio() {
    if (this.gain) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = this.audioDestination ? this.audioDestination.context : new AC();
    const src = this.audioCtx.createMediaElementSource(this.video);
    this.gain = this.audioCtx.createGain();
    src.connect(this.gain);
    this.gain.connect(this.audioDestination || this.audioCtx.destination);
  }

  get duration() {
    return totalDuration(this.getProject().clips);
  }

  chunks() {
    const p = this.getProject();
    const max = p.captions.settings?.maxWords ?? DEFAULT_SETTINGS.maxWords;
    const key = [p.clips, p.captions.words, max];
    if (!this._chunkKey || key.some((k, i) => k !== this._chunkKey[i])) {
      this._chunkKey = key;
      this._chunks = buildChunks(timelineWords(p.clips, p.captions.words), max);
    }
    return this._chunks;
  }

  async play() {
    const p = this.getProject();
    if (!p.clips.length) return;
    this.ensureAudio();
    if (this.audioCtx.state === 'suspended') await this.audioCtx.resume();
    if (this.t >= this.duration - 0.02) this.t = 0;
    const loc = locate(p.clips, this.t);
    this.index = loc.index;
    this.video.currentTime = loc.src;
    this.video.playbackRate = loc.clip.speed;
    this.applyGain(loc.clip, true);
    this.playing = true;
    this.onState?.(true);
    try {
      await this.video.play();
    } catch (e) {
      this.playing = false;
      this.onState?.(false);
      throw e;
    }
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.video.pause();
    this.onState?.(false);
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  seek(t) {
    const p = this.getProject();
    this.t = Math.max(0, Math.min(t, this.duration));
    this.onTime?.(this.t);
    if (!p.clips.length) return this.draw();
    const loc = locate(p.clips, this.t);
    this.index = loc.index;
    if (this.playing) {
      this.video.playbackRate = loc.clip.speed;
      this.applyGain(loc.clip, true);
    }
    if (Math.abs(this.video.currentTime - loc.src) > 0.001) this.video.currentTime = loc.src;
    this.holdValid = false;
    this.prepareHold(loc);
    this.draw();
  }

  applyGain(clip, immediate) {
    if (!this.gain) return;
    const v = clip.muted ? 0 : clip.volume;
    if (immediate) this.gain.gain.value = v;
    else this.gain.gain.setTargetAtTime(v, this.audioCtx.currentTime, 0.01);
  }

  /** When scrubbing into a dissolve, fetch the previous clip's last frame for blending. */
  async prepareHold(loc) {
    const p = this.getProject();
    if (!this.holdFrameAt || loc.index === 0) return;
    if (transitionState(p.clips, loc).dissolve <= 0) return;
    const prev = p.clips[loc.index - 1];
    const frame = await this.holdFrameAt(prev.srcOut - 0.04);
    if (frame) this.captureHold(frame, frame.width, frame.height, prev);
  }

  captureHold(frame, fw, fh, clip) {
    const { width: W, height: H } = this.canvas;
    this.hold.width = W;
    this.hold.height = H;
    const hctx = this.hold.getContext('2d');
    hctx.fillStyle = '#000';
    hctx.fillRect(0, 0, W, H);
    drawSource(hctx, frame, fw, fh, clip, this.getProject().crop, W, H);
    this.holdValid = true;
    this.draw();
  }

  _loop() {
    this._raf = requestAnimationFrame(this._loop);
    if (this.playing) this._advance();
    this.draw();
  }

  _advance() {
    const p = this.getProject();
    let clip = p.clips[this.index];
    if (!clip) return this.pause();
    const s = this.video.currentTime;
    // look ~1 frame ahead so we don't flash content that was cut
    const lookahead = (1 / 60) * clip.speed;
    if (s + lookahead >= clip.srcOut || this.video.ended) {
      const next = p.clips[this.index + 1];
      if (!next) {
        this.t = this.duration;
        this.pause();
        this.onTime?.(this.t);
        this.onEnded?.();
        return;
      }
      // remember the outgoing frame for cross-dissolves
      this.captureHold(this.video, this.video.videoWidth, this.video.videoHeight, clip);
      this.index++;
      clip = next;
      if (Math.abs(s - next.srcIn) > 0.05) this.video.currentTime = next.srcIn;
      this.video.playbackRate = next.speed;
      this.applyGain(next, false);
      let start = 0;
      for (let i = 0; i < this.index; i++) start += clipLength(p.clips[i]);
      this.t = start;
    } else {
      let start = 0;
      for (let i = 0; i < this.index; i++) start += clipLength(p.clips[i]);
      if (s >= clip.srcIn - 0.25) this.t = start + Math.max(0, s - clip.srcIn) / clip.speed;
      this.applyGain(clip, false);
    }
    this.onTime?.(this.t);
  }

  draw() {
    const { width: W, height: H } = this.canvas;
    const v = this.video;
    this.hitBoxes = [];
    renderFrame(this.ctx, {
      W,
      H,
      t: this.t,
      project: this.getProject(),
      frame: v.readyState >= 2 ? v : null,
      fw: v.videoWidth,
      fh: v.videoHeight,
      hold: this.holdValid ? this.hold : null,
      chunks: this.chunks(),
      assets: this.getAssets?.() || {},
      hitBoxes: this.hitBoxes,
    });
  }
}
