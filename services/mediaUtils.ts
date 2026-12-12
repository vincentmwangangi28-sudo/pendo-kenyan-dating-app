const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_IMAGE_BYTES = 8 * 1024 * 1024; // 8MB upload limit before compression
const DEFAULT_MAX_DIMENSION = 800;
const DEFAULT_MAX_DATA_URL_BYTES = 140_000;

export async function validateAndCompressImage(
  file: File,
  options?: { maxDimension?: number; maxDataUrlBytes?: number }
): Promise<{ dataUrl: string; byteLength: number }> {
  if (!file || !ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Please choose a valid JPEG, PNG, or WebP photo.');
  }
  if (file.size > MAX_INPUT_IMAGE_BYTES) {
    throw new Error('Image is too large (max 8MB). Please choose a smaller photo.');
  }

  const maxDimension = options?.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxDataUrlBytes = options?.maxDataUrlBytes ?? DEFAULT_MAX_DATA_URL_BYTES;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected photo.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode selected image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round((img.width || maxDimension) * scale));
  const targetHeight = Math.max(1, Math.round((img.height || maxDimension) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is unavailable in this browser.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = 0.84;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > maxDataUrlBytes && quality > 0.46) {
    quality -= 0.1;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > maxDataUrlBytes * 1.4) {
    // Second downscale pass if still large
    const smallerCanvas = document.createElement('canvas');
    smallerCanvas.width = Math.max(1, Math.round(targetWidth * 0.72));
    smallerCanvas.height = Math.max(1, Math.round(targetHeight * 0.72));
    const smallCtx = smallerCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
      output = smallerCanvas.toDataURL('image/jpeg', 0.65);
    }
  }

  return { dataUrl: output, byteLength: output.length };
}

export async function blobToBoundedAudioDataUrl(
  blob: Blob,
  maxBytes = 320_000
): Promise<string> {
  if (!blob || blob.size === 0) {
    throw new Error('Recorded audio is empty.');
  }
  if (blob.size > maxBytes) {
    throw new Error('Audio clip is too large to save reliably. Keep recordings under 15 seconds.');
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!result.startsWith('data:audio/') && !result.startsWith('data:application/ogg')) {
        reject(new Error('Unsupported recorded audio format.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
    reader.readAsDataURL(blob);
  });
}

export async function decodeGeminiSpeechToAudioBuffer(
  audioCtx: AudioContext,
  base64Audio: string
): Promise<AudioBuffer> {
  const binaryString = atob(base64Audio);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Detect standard WAV (RIFF....WAVE) returned by Gemini 3.8 TTS v1beta unary generateContent
  const isWav =
    len >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46;   // F

  if (isWav) {
    const copy = bytes.buffer.slice(0);
    return audioCtx.decodeAudioData(copy);
  }

  // Fallback for headerless 24kHz 16-bit mono PCM streams
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const int16 = new Int16Array(bytes.buffer, 0, sampleCount);
  const audioBuffer = audioCtx.createBuffer(1, sampleCount, 24000);
  const channelData = audioBuffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = int16[i] / 32768.0;
  }
  return audioBuffer;
}
