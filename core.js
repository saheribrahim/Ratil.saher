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
let speechFatal = false;
let speechRestartCount = 0;

function setMicButton(active) {
  const button = $("mic");
  if (!button) return;
  button.textContent = active ? "⏹ Stop" : "🎙 Start";
  button.classList.toggle("rec", !!active);
}

function speechFailure(message) {
  speechFatal = true;
  listening = false;
  if (speechRestartTimer) {
    clearTimeout(speechRestartTimer);
    speechRestartTimer = null;
  }
  setMicButton(false);
  msg(message, true);
  render();
}

function start() {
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

  msg("جارٍ تشغيل الاستماع. اسمح للمتصفح باستخدام الميكروفون ثم ابدأ القراءة.");
  spawn(SR);
}

function spawn(SR) {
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
  instance.maxAlternatives = 3;

  instance.onresult = event => {
    const heardParts = [];

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const alternatives = [];

      for (let k = 0; k < result.length; k++) {
        const transcript = String(result[k].transcript || "").trim();
        if (transcript) alternatives.push(transcript);
      }

      if (result.isFinal) {
        // لا نُصحّح ولا نلوّن من التخمين المؤقت؛ نعتمد فقط على المقطع النهائي.
        if (window.memOn) {
          if (window.memAttemptActive && typeof window.memHandleCandidates === "function") {
            window.memHandleCandidates(alternatives);
          } else if (window.memAttemptActive && typeof window.memHandleTranscript === "function") {
            window.memHandleTranscript(alternatives[0] || "");
          }
        } else if (alternatives.length) {
          alignBest(alternatives.map(text => text.split(/\s+/).map(norm).filter(Boolean)));
        }

        if (alternatives[0]) heardParts.push(alternatives[0]);
      } else if (alternatives[0]) {
        // عرض حي فقط، من غير تغيير حالة الكلمات.
        heardParts.push(alternatives[0]);
      }
    }

    const heard = heardParts.join(" ").trim();
    if ($("live") && heard) $("live").textContent = heard;
  };

  instance.onstart = () => {
    if (listening) msg("بدأت خدمة الاستماع. اقرأ الآن.");
  };
  instance.onaudiostart = () => {
    if (listening) msg("الميكروفون متصل بالمتصفح. ابدأ التلاوة.");
  };
  instance.onspeechstart = () => {
    if (listening) msg("تم التقاط صوتك. جارٍ تحويله إلى كلمات...");
  };
  instance.onnomatch = () => {
    if (listening) msg("وصل صوت، لكن خدمة التعرّف لم تستخرج كلمات واضحة. جرّب القراءة بوضوح وبسرعة أبطأ.", true);
  };

  instance.onerror = event => {
    const error = event && event.error ? event.error : "unknown";
    console.error("Ratil speech recognition error:", error, event && event.message ? event.message : "");

    if (error === "aborted") return;
    if (error === "no-speech") {
      if (listening) msg("لم ألتقط كلامًا واضحًا بعد. ابدأ القراءة، وسيحاول رتّل الاستماع مجددًا.");
      return;
    }

    if (error === "not-allowed" || error === "service-not-allowed") {
      speechFailure("المتصفح منع خدمة التعرّف الصوتي. راجع إذن الميكروفون وإعدادات الموقع في Chrome.");
    } else if (error === "audio-capture") {
      speechFailure("خدمة التعرّف لا تستطيع الوصول إلى جهاز الميكروفون. اختر الميكروفون الصحيح في إعدادات Windows وChrome.");
    } else if (error === "network") {
      speechFailure("الميكروفون قد يكون متصلًا، لكن خدمة تحويل الصوت إلى نص أعادت خطأ اتصال (network). لا يمكن استخراج الكلمات حتى تستجيب الخدمة.");
    } else if (error === "language-not-supported") {
      speechFailure("خدمة التعرّف في المتصفح لا تدعم إعداد اللغة العربية الحالي.");
    } else {
      speechFailure("حدث خطأ في خدمة التعرّف الصوتي: " + error);
    }
  };

  instance.onend = () => {
    if (rec === instance) rec = null;

    if (!listening || speechFatal) {
      setMicButton(false);
      render();
      return;
    }

    // Chrome قد ينهي الجلسة تلقائيًا؛ أعد تشغيلها بتأخير، ولا تكرر أخطاء الشبكة/الأذونات.
    const delay = Math.min(400 + speechRestartCount * 250, 1600);
    speechRestartCount++;
    if (speechRestartTimer) clearTimeout(speechRestartTimer);
    speechRestartTimer = setTimeout(() => {
      speechRestartTimer = null;
      if (listening && !speechFatal && !rec) spawn(SR);
    }, delay);
  };

  try {
    instance.start();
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

  setMicButton(false);
  render();
  if (pos >= words.length) msg("Finished. Tap Reset to try again.");
}

if ($("mic")) $("mic").onclick = () => listening ? stop() : start();
if ($("reset")) $("reset").onclick = () => { stop(); if ($("live")) $("live").textContent = ""; load(); msg("Reset. Tap Start when ready."); };
if ($("surah")) $("surah").onchange = () => { stop(); if ($("live")) $("live").textContent = ""; load(); };
