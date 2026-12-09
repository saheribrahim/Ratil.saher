// Ratil Quran AI — on-device Quran-specific speech recognition.
// Audio is processed in this browser. Only model/library files are downloaded on first use.
(() => {
  const MODEL_ID = "whisper-base-ar-quran-onnx";
  let transcriber = null;
  let loadingPromise = null;
  let mediaStream = null;
  let audioContext = null;
  let inputNode = null;
  let processorNode = null;
  let muteNode = null;
  let activeSession = 0;
  let queue = Promise.resolve();
  let isStarting = false;
  let isCapturing = false;
  let speechStarted = false;
  let silenceMs = 0;
  let segmentParts = [];
  let segmentSamples = 0;
  let preRoll = [];

  const el = id => document.getElementById(id);
  function status(message, error = false) {
    const box = el("msg");
    if (!box) return;
    box.textContent = message;
    box.className = error ? "err" : "";
  }

  async function loadModel() {
    if (transcriber) return transcriber;
    if (!loadingPromise) {
      status("جارٍ تجهيز محرك التعرّف القرآني...");
      loadingPromise = import("./vendor/transformers/transformers.min.js").then(({ pipeline, env }) => {
        env.allowLocalModels = true;
        env.allowRemoteModels = false;
        env.localModelPath = new URL("./models/", import.meta.url).href;
        env.useBrowserCache = true;
        env.backends.onnx.wasm.wasmPaths = new URL("./vendor/transformers/", import.meta.url).href;
        return pipeline(
          "automatic-speech-recognition",
          MODEL_ID,
          {
            device: "wasm",
            dtype: "q8",
          }
        );
      }).then(pipe => {
        transcriber = pipe;
        status("محرك التعرّف القرآني جاهز. ابدأ القراءة.");
        return pipe;
      }).catch(error => {
        loadingPromise = null;
        throw error;
      });
    }
    return loadingPromise;
  }

  function concat(parts, total) {
    const out = new Float32Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }

  function resample(input, fromRate, toRate) {
    if (fromRate === toRate) return input;
    const ratio = fromRate / toRate;
    const length = Math.max(1, Math.floor(input.length / ratio));
    const output = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const at = i * ratio;
      const left = Math.floor(at);
      const right = Math.min(left + 1, input.length - 1);
      const frac = at - left;
      output[i] = input[left] * (1 - frac) + input[right] * frac;
    }
    return output;
  }

  function sendTranscript(text, session) {
    const transcript = String(text || "").trim();
    if (!transcript || session !== activeSession) return;
    const live = el("live");
    if (live) live.textContent = transcript;
    // Feed the Quran-specific transcript into the existing word-by-word aligner.
    if (window.memOn && window.memAttemptActive && typeof window.memHandleCandidates === "function") {
      window.memHandleCandidates([transcript]);
    } else if (!window.memOn && typeof window.alignBest === "function") {
      window.alignBest([transcript.split(/\s+/).map(token => token.replace(/[^\u0621-\u064A\u0671]/g, "")).filter(Boolean)]);
    }
  }

  function enqueueSegment(parts, total, sampleRate, session) {
    if (!parts.length || !total) return;
    const raw = concat(parts, total);
    const pcm = resample(raw, sampleRate, 16000);
    if (pcm.length < 16000 * 0.65) return;

    queue = queue.then(async () => {
      if (session !== activeSession) return;
      try {
        status("يحلل رتّل التلاوة محليًا ويطابق الكلمات مع الآية...");
        const model = await loadModel();
        const result = await model(pcm);
        if (session !== activeSession) return;
        const transcript = result && typeof result.text === "string" ? result.text : "";
        console.info("Ratil Quran transcript:", transcript || "(empty)", "audio seconds:", (pcm.length / 16000).toFixed(2));
        if (transcript.trim()) {
          sendTranscript(transcript, session);
          status("سمع رتّل: " + transcript + " — تمت مقارنة الكلمات.");
        } else {
          const live = el("live");
          if (live) live.textContent = "لم يتمكن المحرك من تمييز كلمات واضحة في هذا المقطع. جرّب القراءة بصوت أوضح وبجملة قصيرة.";
          status("وصل الصوت إلى المحرك، لكن لم يتعرّف على كلمات. جرّب الاقتراب من الميكروفون وقراءة آية قصيرة.", true);
        }
      } catch (error) {
        console.error("Ratil Quran ASR error:", error);
        status("تعذّر تحليل المقطع. تأكد من وجود ملفات المحرك داخل الموقع ثم أعد المحاولة.", true);
      }
    });
  }

  function flushSegment(session) {
    if (!speechStarted || !segmentParts.length) {
      segmentParts = [];
      segmentSamples = 0;
      speechStarted = false;
      silenceMs = 0;
      return;
    }
    const parts = segmentParts;
    const total = segmentSamples;
    const rate = audioContext ? audioContext.sampleRate : 48000;
    segmentParts = [];
    segmentSamples = 0;
    speechStarted = false;
    silenceMs = 0;
    enqueueSegment(parts, total, rate, session);
  }

  function captureBlock(samples, session) {
    if (!isCapturing || session !== activeSession) return;
    const copy = new Float32Array(samples);
    if (window.RatilTajweedAudio && el("tjw") && el("tjw").checked) {
      try { window.RatilTajweedAudio.push(copy); } catch (error) { console.warn("Tajweed audio push:", error); }
    }
    let power = 0;
    for (let i = 0; i < copy.length; i++) power += copy[i] * copy[i];
    const rms = Math.sqrt(power / Math.max(1, copy.length));
    const blockMs = copy.length / audioContext.sampleRate * 1000;
    const speaking = rms > 0.0045;

    if (!speechStarted) {
      preRoll.push(copy);
      if (preRoll.length > 3) preRoll.shift();
      if (speaking) {
        speechStarted = true;
        segmentParts = preRoll.slice();
        segmentSamples = segmentParts.reduce((sum, part) => sum + part.length, 0);
        preRoll = [];
        silenceMs = 0;
      }
    } else {
      segmentParts.push(copy);
      segmentSamples += copy.length;
      if (speaking) silenceMs = 0;
      else silenceMs += blockMs;

      if (silenceMs >= 950 || segmentSamples >= audioContext.sampleRate * 26) {
        flushSegment(session);
        preRoll = [];
      }
    }
  }

  async function start() {
    if (isStarting || isCapturing) return;
    isStarting = true;
    const session = ++activeSession;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("يحتاج الميكروفون إلى متصفح حديث واتصال HTTPS.");
      }
      status("اطلب إذن الميكروفون لبدء التسميع.");
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      if (session !== activeSession) return;
      if (session !== activeSession) return;

      // Start capturing immediately; do not make the microphone wait for the
      // large local Whisper model to finish loading.
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("المتصفح لا يدعم تحليل الصوت المطلوب.");
      audioContext = new AudioCtx();
      await audioContext.resume();
      inputNode = audioContext.createMediaStreamSource(mediaStream);
      processorNode = audioContext.createScriptProcessor(4096, 1, 1);
      muteNode = audioContext.createGain();
      muteNode.gain.value = 0;
      processorNode.onaudioprocess = event => captureBlock(event.inputBuffer.getChannelData(0), session);
      inputNode.connect(processorNode);
      processorNode.connect(muteNode);
      muteNode.connect(audioContext.destination);
      isCapturing = true;
      status("الميكروفون يعمل الآن. جهّز رتّل محرك التعرّف في الخلفية؛ ابدأ القراءة بعد ظهور رسالة الجاهزية.");

      // Initialize the audio Tajweed SDK independently so it can start as
      // soon as the microphone graph is live.
      if (window.RatilTajweedAudio && el("tjw") && el("tjw").checked) {
        window.RatilTajweedAudio.begin(audioContext.sampleRate).catch(error => {
          console.error("TajweedFormer initialization:", error);
        });
      }

      // Load Whisper in the background. Segment processing also awaits this
      // promise, so recognition begins as soon as the model is ready.
      loadModel().catch(error => {
        console.error("Ratil Quran model loading:", error);
        if (session === activeSession && isCapturing) {
          status("تعذّر تجهيز نموذج التعرّف. راجع ملفات المحرك واتصال الصفحة.", true);
        }
      });
    } catch (error) {
      console.error("Ratil Quran AI start error:", error);
      stop();
      throw error;
    } finally {
      isStarting = false;
    }
  }

  function stop() {
    const session = activeSession;
    if (isStarting) activeSession++;
    isCapturing = false;
    if (window.RatilTajweedAudio) {
      window.RatilTajweedAudio.end().catch(error => console.warn("Tajweed audio finish:", error));
    }
    if (speechStarted && segmentParts.length) flushSegment(session);
    if (processorNode) {
      processorNode.onaudioprocess = null;
      try { processorNode.disconnect(); } catch (_) {}
    }
    if (inputNode) { try { inputNode.disconnect(); } catch (_) {} }
    if (muteNode) { try { muteNode.disconnect(); } catch (_) {} }
    if (mediaStream) mediaStream.getTracks().forEach(track => track.stop());
    if (audioContext) {
      try { audioContext.close(); } catch (_) {}
    }
    processorNode = inputNode = muteNode = mediaStream = audioContext = null;
    preRoll = [];
    speechStarted = false;
    segmentParts = [];
    segmentSamples = 0;
    silenceMs = 0;
  }

  window.RatilQuranAI = {
    start,
    stop,
    whenIdle: async () => {
      await queue;
      if (window.RatilTajweedAudio) await window.RatilTajweedAudio.whenIdle();
    },
    modelName: MODEL_ID
  };
})();