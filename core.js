// ============================================================================
// Ratil.saher - Core JavaScript (Fixed Tajweed & Strict Sequential Matching)
// ============================================================================

const $ = id => document.getElementById(id);
const norm = s => String(s || "")
  .normalize("NFC")
  .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا")
  .replace(/ى/g, "ي")
  .replace(/[^\u0621-\u064A]/g, "");

function sim(a, b) {
  if (a === b) return 1;
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let p = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let c = [i];
    for (let j = 1; j <= n; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    p = c;
  }
  return 1 - p[n] / Math.max(m, n);
}

const ad = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
let words = [], st = [], pos = 0, baseSt = [], basePos = 0, rec = null, listening = false;

function htmlOf(i) {
  return words[i] ? words[i].t : "";
}

// تجاهل الكلمات المكررة من نهاية المقطع السابق، دون تخطي الكلمة الحالية.
function isRecentConfirmedToken(token, cursor) {
  const from = Math.max(0, cursor - 3);
  for (let i = from; i < cursor; i++) {
    if (words[i] && words[i].n === token && st[i] === "ok") return true;
  }
  return false;
}

// مطابقة تسلسلية: لا نتقدم إلا عند تطابق الكلمة الحالية، مع معالجة تداخل المقاطع.
function alignBest(cands) {
  if (!words.length || !Array.isArray(cands) || !cands.length) return;

  let selected = null;
  let selectedScore = -Infinity;

  for (const rawTokens of cands) {
    const tokens = (rawTokens || []).map(norm).filter(Boolean);
    if (!tokens.length) continue;

    let cursor = pos;
    let matched = 0;
    let overlap = 0;
    let mismatch = false;

    for (const token of tokens) {
      if (cursor >= words.length) break;
      if (token === words[cursor].n) {
        matched++;
        cursor++;
      } else if (isRecentConfirmedToken(token, cursor)) {
        overlap++;
      } else {
        mismatch = true;
        break;
      }
    }

    const score = matched * 100 + overlap * 2 - (mismatch ? 40 : 0);
    if (score > selectedScore) {
      selectedScore = score;
      selected = tokens;
    }
  }

  if (!selected) return;

  let cursor = pos;
  let changed = false;

  for (const token of selected) {
    if (cursor >= words.length) break;

    if (token === words[cursor].n) {
      st[cursor] = "ok";
      cursor++;
      changed = true;
      continue;
    }

    if (isRecentConfirmedToken(token, cursor)) continue;

    const score = sim(words[cursor].n, token);
    st[cursor] = score >= 0.72 ? "near" : "miss";
    changed = true;
    break;
  }

  if (changed) {
    pos = cursor;
    render();
  }
}

window.alignBest = alignBest;

// تحميل الآيات
function load() {
  const verses = ((LIB[$("riwaya").value] || {})[$("surah").value] || []);
  words = [];
  const box = $("text");
  if (!box) return;
  box.innerHTML = "";

  const surahNumber = Number($("surah") && $("surah").value) || 1;
  const surahName = (typeof NAMES !== "undefined" && NAMES[surahNumber - 1]) || "";
  const title = document.createElement("div");
  title.className = "surah-title";
  title.textContent = "سُورَةُ " + surahName;
  box.appendChild(title);
  
  verses.forEach((v, vi) => {
    const line = document.createElement("div");
    line.className = "v";

    // Split the source text into individual Quranic words.
    const verseWords = String(v || "")
      .normalize("NFC")
      .split(/[\p{White_Space}\u200B\u200C\u2060\uFEFF]+/u)
      .filter(Boolean);

    let hasPreviousWord = false;
    verseWords.forEach(t => {
      const n = norm(t);

      // Keep an isolated Quranic mark attached to the previous word.
      if (!n) {
        if (hasPreviousWord && words.length && words[words.length - 1].el.parentNode === line) {
          words[words.length - 1].t += t;
          words[words.length - 1].el.textContent += t;
        }
        return;
      }

      // Add a real text-space between word spans (not only a visual CSS gap).
      if (hasPreviousWord) line.appendChild(document.createTextNode(" "));

      const s = document.createElement("span");
      s.className = "w todo";
      s.textContent = t;
      line.appendChild(s);
      words.push({ el: s, n, t, v: vi });
      hasPreviousWord = true;
    });

    const num = document.createElement("span");
    num.className = "num";
    num.textContent = "۝" + ad(vi + 1);
    line.appendChild(num);
    box.appendChild(line);
  });
  
  st = words.map(() => "todo");
  pos = 0;
  if (typeof paint === "function") paint();
  if (typeof memReset === "function") memReset();
  render();
}

// تحديث حالة الكلمات والواجهة مع تفعيل التجويد بشكل دائم عند اختيار الزر
function render() {
  let ok = 0, near = 0, miss = 0;
  
  words.forEach((w, i) => {
    const hintIdx = typeof window.hintIdx !== "undefined" ? window.hintIdx : -1;
    const memOn = typeof window.memOn !== "undefined" ? window.memOn : false;

    w.el.className = "w " + st[i] + (i === pos && listening ? " cur" : "") + (i === hintIdx ? " hint" : "");
    w.el.innerHTML = htmlOf(i);

    if (st[i] === "ok") ok++;
    else if (st[i] === "near") near++;
    else if (st[i] === "miss") miss++;
  });

  if ($("sOk")) $("sOk").textContent = ok;
  if ($("sNear")) $("sNear").textContent = near;
  if ($("sMiss")) $("sMiss").textContent = miss;
  if ($("sPct")) $("sPct").textContent = (words.length ? Math.round(pos / words.length * 100) : 0) + "%";
  
  const tot = ok + near + miss;
  const acc = tot ? Math.round((ok + near * .5) / tot * 100) : 0;
  if ($("gm")) $("gm").style.left = (tot ? acc : 0) + "%";
  if ($("gt")) $("gt").textContent = !tot ? "ابدأ التلاوة لمتابعة المطابقة النصية" : "مؤشر المطابقة النصية: " + acc + "% — لا يقيّم التجويد الصوتي";
  
  if (listening && words[pos]) words[pos].el.scrollIntoView({ block: "center", behavior: "smooth" });

  // Reapply tajweed markup after render updates word states.
  if ($("tjw") && $("tjw").checked && typeof paint === "function") paint();
  
  // تفعيل أو إلغاء تفعيل خصائص التجويد والحفظ على حاوية النص الرئيسية
  const memOn = typeof window.memOn !== "undefined" ? window.memOn : false;
  if ($("text")) {
    $("text").classList.toggle("mem", memOn && window.memPhase === "recite" && !window.memReviewVisible);
    if ($("mMask")) $("text").classList.toggle("fl", $("mMask").value === "fl");
    
    // ربط زر أحكام التجويد بصرياً بشكل مباشر
    const tjCheckbox = $("tjw");
    if (tjCheckbox) {
      $("text").classList.toggle("tj", tjCheckbox.checked);
    }
  }
}

function msg(t, err) {
  const m = $("msg");
  if (m) {
    m.textContent = t;
    m.className = err ? "err" : "";
  }
}

// بدء التعرف الصوتي
let speechRestartTimer = null;
let speechNoResultTimer = null;
let speechFatal = false;
let speechRestartCount = 0;
let ratilMicStream = null;
let ratilMicTrack = null;

function setMicButton(active) {
  const button = $("mic");
  if (!button) return;
  button.textContent = active ? "⏹ Stop" : "🎙 Start";
  button.classList.toggle("rec", !!active);
}

function releaseRatilMic() {
  if (speechNoResultTimer) {
    clearTimeout(speechNoResultTimer);
    speechNoResultTimer = null;
  }
  if (ratilMicStream) {
    ratilMicStream.getTracks().forEach(track => {
      try { track.stop(); } catch (_) {}
    });
  }
  ratilMicStream = null;
  ratilMicTrack = null;
}

function speechFailure(message) {
  speechFatal = true;
  listening = false;
  if (speechRestartTimer) {
    clearTimeout(speechRestartTimer);
    speechRestartTimer = null;
  }
  releaseRatilMic();
  setMicButton(false);
  msg(message, true);
  render();
}

async function acquireRatilMic() {
  if (ratilMicTrack && ratilMicTrack.readyState === "live") return ratilMicTrack;

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("المتصفح لا يتيح getUserMedia. افتح الموقع من Chrome عبر HTTPS.");
  }

  ratilMicStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  ratilMicTrack = ratilMicStream.getAudioTracks()[0];

  if (!ratilMicTrack || ratilMicTrack.readyState !== "live") {
    releaseRatilMic();
    throw new Error("لم يتم العثور على مسار صوت حي من الميكروفون.");
  }

  ratilMicTrack.onended = () => {
    if (listening) speechFailure("انقطع اتصال الميكروفون أثناء القراءة. افحص جهاز الإدخال ثم اضغط Start.");
  };

  return ratilMicTrack;
}

function armSpeechNoResultNotice() {
  if (speechNoResultTimer) clearTimeout(speechNoResultTimer);
  speechNoResultTimer = setTimeout(() => {
    if (listening && !speechFatal) {
      msg("الميكروفون متصل وتم التقاط الصوت، لكن خدمة التعرّف لم تُرجع كلمات بعد. قد تكون خدمة التعرف في المتصفح متأخرة أو غير متاحة.", true);
    }
  }, 12000);
}

async function start() {
  if (listening) return;

  if (speechRestartTimer) {
    clearTimeout(speechRestartTimer);
    speechRestartTimer = null;
  }
  speechFatal = false;
  speechRestartCount = 0;
  listening = true;
  setMicButton(true);

  if (window.RatilQuranAI) {
    msg("جارٍ تشغيل نموذج التعرّف القرآني على جهازك...");
    window.RatilQuranAI.start().catch(error => {
      console.error("Ratil Quran AI start failed:", error);
      if (listening) stop();
      msg(error && error.message ? error.message : "تعذّر تشغيل نموذج التعرّف القرآني.", true);
    });
    return;
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    speechFailure("التعرّف الصوتي غير متاح في هذا المتصفح. افتح رتّل بآخر إصدار من Chrome.");
    return;
  }

  msg("جاري الاتصال بالميكروفون...");
  try {
    const audioTrack = await acquireRatilMic();
    // قد يكون المستخدم أوقف الاستماع أثناء ظهور نافذة إذن الميكروفون.
    if (!listening) {
      releaseRatilMic();
      return;
    }
    msg("تم توصيل الميكروفون. جاري تشغيل التعرّف الصوتي...");
    spawn(SR, audioTrack);
  } catch (error) {
    console.error("Ratil microphone acquisition failed:", error);
    const name = error && error.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      speechFailure("المتصفح رفض إذن الميكروفون. اسمح للموقع باستخدامه من إعدادات Chrome.");
    } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      speechFailure("لم يتم العثور على ميكروفون متصل بالجهاز.");
    } else if (name === "NotReadableError" || name === "TrackStartError") {
      speechFailure("الميكروفون موجود لكنه مستخدم أو محجوب من برنامج آخر.");
    } else {
      speechFailure("تعذّر فتح الميكروفون: " + (error && error.message ? error.message : String(error)));
    }
  }
}

function spawn(SR, audioTrack) {
  if (!listening || speechFatal) return;

  baseSt = st.slice();
  basePos = pos;

  let instance;
  try {
    instance = new SR();
  } catch (error) {
    console.error("Ratil speech constructor failed:", error);
    speechFailure("تعذّر إنشاء خدمة التعرّف الصوتي: " + (error.message || error));
    return;
  }

  rec = instance;
  instance.lang = "ar-SA";
  instance.continuous = true;
  instance.interimResults = true;
  instance.maxAlternatives = 1; // لا تطلب بدائل قد تطابق القرآن بالتخمين.

  instance.onresult = event => {
    const heardParts = [];
    let gotText = false;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const primary = result && result[0];
      const transcript = String(primary && primary.transcript || "").trim();
      if (!transcript) continue;

      heardParts.push(transcript);
      gotText = true;

      if (!result.isFinal) continue;

      // استخدم أفضل نتيجة واحدة فقط؛ لا تختَر بديلًا لأنه يشبه نص الآية.
      const confidence = Number(primary.confidence);
      const hasConfidence = Number.isFinite(confidence) && confidence > 0;
      const confidenceTooLow = hasConfidence && confidence < 0.55;

      if (confidenceTooLow) {
        msg("سمعت كلمة غير مؤكدة (" + Math.round(confidence * 100) + "%). لم أحسبها صحيحة؛ أعد قراءتها بوضوح.", true);
        continue;
      }

      if (window.memOn) {
        if (window.memAttemptActive && typeof window.memHandleTranscript === "function") {
          window.memHandleTranscript(transcript);
        }
      } else {
        const tokens = transcript.split(/\\s+/).map(norm).filter(Boolean);
        if (tokens.length) alignBest([tokens]);
      }
    }

    if (gotText && speechNoResultTimer) {
      clearTimeout(speechNoResultTimer);
      speechNoResultTimer = null;
    }

    const heard = heardParts.join(" ").trim();
    if ($("live") && heard) $("live").textContent = heard;
  };

  instance.onstart = () => {
    if (listening) msg("بدأ التعرف الصوتي. اقرأ الآن.");
  };
  instance.onaudiostart = () => {
    if (listening) msg("تم توصيل مسار الصوت من الميكروفون إلى خدمة التعرف.");
  };
  instance.onsoundstart = () => {
    if (listening) {
      msg("تم التقاط صوت من الميكروفون. جاري تحويله إلى كلمات...");
      armSpeechNoResultNotice();
    }
  };
  instance.onspeechstart = () => {
    if (listening) {
      msg("تم اكتشاف كلام. جاري التعرف على الكلمات...");
      armSpeechNoResultNotice();
    }
  };
  instance.onspeechend = () => {
    if (listening && !speechNoResultTimer) armSpeechNoResultNotice();
  };
  instance.onnomatch = () => {
    if (listening) msg("تم التقاط الصوت، لكن محرك المتصفح لم يتعرف على كلمات واضحة.", true);
  };

  instance.onerror = event => {
    const error = event && event.error ? event.error : "unknown";
    console.error("Ratil speech recognition error:", error, event && event.message ? event.message : "");

    if (error === "aborted") return;
    if (error === "no-speech") {
      if (listening) msg("الميكروفون متصل، لكن لم يتم اكتشاف كلام. اقرأ بالقرب من الميكروفون.");
      return;
    }

    if (error === "not-allowed" || error === "service-not-allowed") {
      speechFailure("خدمة التعرف الصوتي رفضت التشغيل. راجع أذونات الميكروفون في المتصفح.");
    } else if (error === "audio-capture") {
      speechFailure("خدمة التعرف لم تستطع استخدام مسار الميكروفون.");
    } else if (error === "network") {
      speechFailure("تم توصيل الميكروفون، لكن خدمة تحويل الصوت إلى نص فشلت بسبب الاتصال بالشبكة.");
    } else if (error === "language-not-supported") {
      speechFailure("خدمة التعرف لا تدعم اللغة العربية المحددة على هذا المتصفح.");
    } else {
      speechFailure("حدث خطأ في خدمة التعرف الصوتي: " + error);
    }
  };

  instance.onend = () => {
    if (rec === instance) rec = null;

    if (!listening || speechFatal) {
      setMicButton(false);
      render();
      return;
    }

    if (!audioTrack || audioTrack.readyState !== "live") {
      speechFailure("انتهى مسار الميكروفون. اضغط Start لتوصيله من جديد.");
      return;
    }

    const delay = Math.min(500 + speechRestartCount * 300, 1800);
    speechRestartCount++;
    if (speechRestartTimer) clearTimeout(speechRestartTimer);
    speechRestartTimer = setTimeout(() => {
      speechRestartTimer = null;
      if (listening && !speechFatal && !rec) spawn(SR, audioTrack);
    }, delay);
  };

  try {
    // Chrome 135+ يقبل مسار الميكروفون مباشرة بدل اختيار جهاز إدخال مستقل.
    try {
      instance.start(audioTrack);
    } catch (trackError) {
      console.warn("SpeechRecognition audioTrack input failed; trying default mic:", trackError);
      instance.start();
    }
  } catch (error) {
    console.error("Ratil speech start failed:", error);
    speechFailure("تعذّر بدء خدمة الاستماع: " + (error.message || error));
  }

  render();
}

function stop() {
  listening = false;
  if (speechRestartTimer) {
    clearTimeout(speechRestartTimer);
    speechRestartTimer = null;
  }

  if (window.RatilQuranAI) window.RatilQuranAI.stop();

  const current = rec;
  rec = null;
  if (current) {
    current.onend = null;
    current.onerror = null;
    current.onresult = null;
    try { current.stop(); } catch (_) {}
  }

  releaseRatilMic();
  setMicButton(false);
  render();
  if (pos >= words.length) msg("Finished. Tap Reset to try again.");
}

if ($("mic")) $("mic").onclick = () => listening ? stop() : start();
if ($("reset")) $("reset").onclick = () => { stop(); if ($("live")) $("live").textContent = ""; load(); msg("Reset. Tap Start when ready."); };
if ($("surah")) $("surah").onchange = () => { stop(); if ($("live")) $("live").textContent = ""; load(); };
