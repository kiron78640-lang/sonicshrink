// Dedicated one-job worker. Buffers are transferred, never shared across tools.
'use strict';
self.onmessage=({data})=>{
    if(data.kind==='gif'){
        self.postMessage(buildAnimatedGifBlob(...data.args));
        return;
    }
    const {options,sr,forceMono,applyManualTrim,channels}=data;
    const right=channels[1];
    let ch0=channels[0], ch1=forceMono?null:right;
    if (forceMono && right) {
      const rightSrc = right;
      for (let i = 0; i < ch0.length; i++) ch0[i] = (ch0[i] + rightSrc[i]) * 0.5;
    }

    if (applyManualTrim && options.activeDuration > 0) {
      const sIdx = Math.max(0, Math.floor(options.trimStart * sr));
      const eIdx = Math.min(ch0.length, Math.floor(options.trimEnd * sr));
      if (eIdx > sIdx + sr * 0.1) {
        ch0 = ch0.subarray(sIdx, eIdx);
        if (ch1) ch1 = ch1.subarray(sIdx, eIdx);
      }
    }

    const audioSpeed = options.speed;
    if (audioSpeed !== 1) {
      ch0 = fastResampleByFactor(ch0, audioSpeed);
      if (ch1) ch1 = fastResampleByFactor(ch1, audioSpeed);
    }

    if (options.voiceClarityToggle || options.audioFx === "vocal_studio") {
      applyHighPassFilter(ch0, sr, 95);
      if (ch1) applyHighPassFilter(ch1, sr, 95);
    }
    if (options.audioFx !== "flat") {
      applyAudioStudioEffect(ch0, sr, options.audioFx);
      if (ch1) applyAudioStudioEffect(ch1, sr, options.audioFx);
    }

    if (options.trimSilenceToggle) {
      const thresh = 0.008;
      let start = 0, end = ch0.length - 1;
      while (start < end && Math.abs(ch0[start]) < thresh) start++;
      while (end > start && Math.abs(ch0[end]) < thresh) end--;
      start = Math.max(0, start - Math.floor(sr * 0.08));
      end = Math.min(ch0.length, end + Math.floor(sr * 0.12));
      if (end > start + sr * 0.2) {
        ch0 = ch0.subarray(start, end);
        if (ch1) ch1 = ch1.subarray(start, end);
      }
    }

    if (options.normalizeToggle) {
      let peak = 0;
      for (let i = 0; i < ch0.length; i++) { const a = Math.abs(ch0[i]); if (a > peak) peak = a; if(ch1)peak=Math.max(peak,Math.abs(ch1[i])); }
      if (peak > 0.01 && peak < 0.96) {
        const gain = 0.96 / peak;
        for (let i = 0; i < ch0.length; i++) ch0[i] *= gain;
        if (ch1) for (let i = 0; i < ch1.length; i++) ch1[i] *= gain;
      }
    }

    if (options.fadeToggle) {
      const fadeLen = Math.min(Math.floor(sr * 0.6), Math.floor(ch0.length / 4));
      for (let i = 0; i < fadeLen; i++) {
        const g = i / fadeLen;
        ch0[i] *= g; ch0[ch0.length - 1 - i] *= g;
        if (ch1) { ch1[i] *= g; ch1[ch1.length - 1 - i] *= g; }
      }
    }


    const result=ch1?[ch0,ch1]:[ch0];
    self.postMessage(result,result.map(c=>c.buffer));
};
function applyAudioStudioEffect(samples, sampleRate, fx) {
  if (fx === "reverse_clip") {
    samples.reverse();
    return;
  }
  if (fx === "bass_punch") {
    const alpha = Math.min(0.85, (2 * Math.PI * 130) / (sampleRate + 2 * Math.PI * 130));
    let lp = samples[0] || 0;
    for (let i = 0; i < samples.length; i++) {
      lp = lp + alpha * (samples[i] - lp);
      samples[i] = Math.max(-1, Math.min(1, samples[i] + lp * 0.65));
    }
  } else if (fx === "lofi_warm") {
    const alpha = Math.min(0.75, (2 * Math.PI * 3400) / (sampleRate + 2 * Math.PI * 3400));
    let lp = samples[0] || 0;
    for (let i = 0; i < samples.length; i++) {
      lp = lp + alpha * (samples[i] - lp);
      samples[i] = Math.tanh(lp * 1.18);
    }
  } else if (fx === "bright_air" || fx === "vocal_studio") {
    let prev = samples[0] || 0;
    const boost = fx === "bright_air" ? 0.38 : 0.24;
    for (let i = 1; i < samples.length; i++) {
      const curr = samples[i];
      const hp = curr - prev;
      prev = curr;
      samples[i] = Math.max(-1, Math.min(1, curr + hp * boost));
    }
  }
}

function applyHighPassFilter(samples, sampleRate, cutoffHz = 85) {
  const rc = 1 / (2 * Math.PI * cutoffHz), dt = 1 / sampleRate, alpha = rc / (rc + dt);
  let prevIn = samples[0] || 0, prevOut = 0;
  for (let i = 1; i < samples.length; i++) {
    const curr = samples[i];
    prevOut = alpha * (prevOut + curr - prevIn);
    prevIn = curr; samples[i] = prevOut;
  }
}

function fastResampleByFactor(input, factor) {
  if (!factor || Math.abs(factor - 1) < 0.005) return input;
  const outLen = Math.max(1, Math.floor(input.length / factor));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * factor;
    const idx = pos | 0;
    const frac = pos - idx;
    const s0 = input[idx] || 0;
    const s1 = input[idx + 1] !== undefined ? input[idx + 1] : s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function buildAnimatedGifBlob(frames, width, height, delayCs, loopReverse = false) {
  const list = loopReverse && frames.length > 2
    ? [...frames, ...frames.slice(1, -1).reverse()]
    : frames;

  const out = [];
  const pushStr = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); };
  const pushU16 = (n) => { out.push(n & 0xff, (n >> 8) & 0xff); };

  pushStr("GIF89a");
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0, 0);

  for (let idx = 0; idx < 256; idx++) {
    const r = Math.round(((idx >> 5) & 0x07) * 255 / 7);
    const g = Math.round(((idx >> 2) & 0x07) * 255 / 7);
    const b = Math.round((idx & 0x03) * 255 / 3);
    out.push(r, g, b);
  }

  out.push(0x21, 0xff, 0x0b);
  pushStr("NETSCAPE2.0");
  out.push(0x03, 0x01);
  pushU16(0);
  out.push(0x00);

  function lzwEncode8(pixels) {
    const minCode = 8, clearCode = 256, eoiCode = 257;
    let codeSize = minCode + 1;
    let nextCode = 258;
    let dict = new Map();
    const resetDict = () => {
      dict = new Map();
      codeSize = minCode + 1;
      nextCode = 258;
    };
    resetDict();

    const bytes = [];
    let bitBuf = 0, bitCnt = 0;
    const emit = (code) => {
      bitBuf |= (code << bitCnt);
      bitCnt += codeSize;
      while (bitCnt >= 8) {
        bytes.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCnt -= 8;
      }
    };

    emit(clearCode);
    let cur = pixels[0] & 0xff;
    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i] & 0xff;
      const key = (cur << 8) | k;
      if (dict.has(key)) {
        cur = dict.get(key);
      } else {
        emit(cur);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
        } else {
          emit(clearCode);
          resetDict();
        }
        cur = k;
      }
    }
    emit(cur);
    emit(eoiCode);
    if (bitCnt > 0) bytes.push(bitBuf & 0xff);

    const packed = [minCode];
    for (let p = 0; p < bytes.length; p += 255) {
      const sl = bytes.slice(p, Math.min(bytes.length, p + 255));
      packed.push(sl.length, ...sl);
    }
    packed.push(0x00);
    return packed;
  }

  for (const rgba of list) {
    const indexed = new Uint8Array(width * height);
    for (let i = 0, p = 0; i < width * height; i++, p += 4) {
      const r3 = Math.min(7, (rgba[p] * 7 + 127) >> 8);
      const g3 = Math.min(7, (rgba[p + 1] * 7 + 127) >> 8);
      const b2 = Math.min(3, (rgba[p + 2] * 3 + 127) >> 8);
      indexed[i] = (r3 << 5) | (g3 << 2) | b2;
    }
    out.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(Math.max(2, delayCs));
    out.push(0x00, 0x00);

    out.push(0x2c);
    pushU16(0); pushU16(0);
    pushU16(width); pushU16(height);
    out.push(0x00);

    const lzw = lzwEncode8(indexed);
    for (let b = 0; b < lzw.length; b++) out.push(lzw[b]);
  }

  out.push(0x3b);
  return new Blob([new Uint8Array(out)], { type: "image/gif" });
}
