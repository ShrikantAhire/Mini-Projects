/**
 * Web Worker: local speech-to-text with Whisper via transformers.js (ONNX Runtime Web).
 * The model is downloaded from the Hugging Face hub on first use and cached by the
 * browser; no API key, and the audio never leaves the machine.
 */
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;

let asr = null;
let loaded = '';

self.onmessage = async (e) => {
  const { audio, model, language, device } = e.data;
  try {
    const key = `${model}|${device}`;
    if (!asr || loaded !== key) {
      self.postMessage({ type: 'status', message: 'Loading model…' });
      asr = await pipeline('automatic-speech-recognition', model, {
        device,
        dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'fp32' } : 'q8',
        progress_callback: (p) => self.postMessage({ type: 'progress', ...p }),
      });
      loaded = key;
    }
    self.postMessage({ type: 'status', message: 'Transcribing…' });
    const multilingual = !model.includes('.en');
    const out = await asr(audio, {
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
      ...(multilingual && language ? { language, task: 'transcribe' } : {}),
    });
    self.postMessage({ type: 'done', text: out.text, chunks: out.chunks || [] });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
