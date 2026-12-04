// Ratil live acoustic analysis through the official Quran Lab TajweedFormer Web SDK.
// The SDK is an inference engine, not a scorer. This module never invents pass/fail tajweed labels.
(() => {
  const $ = id => document.getElementById(id);
  const HEAD_LABELS = {
    log_probs: "التعرّف الصوتي",
    inter1_log_probs: "التعرّف الصوتي المساند",
    timing_log_probs: "توقيت الحركات والمدّ (إشارة)",
    attr_qalqalah: "إشارة القلقلة (تحتاج معايرة)",
    gem: "إشارة التشديد (تحتاج معايرة)",
    attr_ghunna: "إشارة الغنة الخام فقط — بلا حكم",
    attr_tafkheem: "إشارة التفخيم الخام فقط — بلا حكم",
    conf: "ثقة التعرّف"
  };
  let client = null;
  let model = null;
  let session = null;
  let chunkReader = null;
  let finishPromise = null;
  let initPromise = null;
  let heardText = "";

  function panelVisible() {
    const panel = $("tjAudioPanel");
    if (panel) panel.style.display = $("tjw") && $("tjw").checked ? "block" : "none";
  }

  function setStatus(status, note, isError = false) {
    const badge = $("tjAudioStatus");
    const info = $("tjAudioNote");
    if (badge) {
      badge.textContent = status;
      badge.classList.toggle("error", isError);
    }
    if (info) info.textContent = note || "";
  }

  function configuredKey() {
    const fromConfig = window.RATIL_TAJWEED_CONFIG && window.RATIL_TAJWEED_CONFIG.key;
    if (typeof fromConfig === "string" && fromConfig.trim()) return fromConfig.trim();
    try { return (localStorage.getItem("ratil_quranlab_web_key") || "").trim(); }
    catch (_) { return ""; }
  }

  async function ensureModel() {
    if (model) return model;
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const key = configuredKey();
      if (!key) {
        throw new Error("أدخل مفتاح Web من بوابة Quran Lab، أو ضعه في tajweed-ai-config.js لتفعيله لزوار الموقع.");
      }
      if (!window.QuranLab || !window.QuranLab.TajweedClient) {
        throw new Error("تعذّر تحميل محرك Quran Lab. تحقق من الاتصال ثم أعد تحميل الصفحة.");
      }
      client = await window.QuranLab.TajweedClient.create({
        key,
        appVersion: "ratil-1.0",
        storage: "ratil"
      });
      model = await client.model();
      const missing = [];
      if (!model.calibration) missing.push("المعايرة الصوتية");
      if (!model.reference) missing.push("مرجع الوحدات الصوتية");
      if (missing.length) {
        setStatus("المحرك جاهز — التقييم محدود",
          "المحرك تعرّف على الصوت، لكن " + missing.join(" و") +
          " غير متاحين في إصدار الويب الحالي؛ سيعرض رتّل ما سمعه والإشارات فقط، ولن يلوّن أخطاء تجويد.");
      } else {
        setStatus("المحرك جاهز — التحليل الصوتي متاح",
          "وصلت بيانات المحرك. لا يصدر رتّل حكم نجاح أو خطأ في التجويد حتى يكتمل محرك التقييم المعتمد.");
      }
      return model;
    })().catch(error => {
      initPromise = null;
      throw error;
    });
    return initPromise;
  }

  function currentRiwayaIsHafs() {
    const select = $("riwaya");
    const value = select ? String(select.value || "") : "";
    const label = select && select.selectedOptions && select.selectedOptions[0]
      ? select.selectedOptions[0].textContent : "";
    return /حفص/.test(value + " " + label);
  }

  function renderSignals(names) {
    const box = $("tjAudioSignals");
    if (!box) return;
    box.textContent = "";
    const available = Array.isArray(names) ? names : [];
    const list = document.createElement("ul");
    available.forEach(name => {
      const li = document.createElement("li");
      li.textContent = HEAD_LABELS[name] || name;
      list.appendChild(li);
    });
    if (!available.length) {
      box.textContent = "لم تصل إشارات صوتية قابلة للعرض في هذه المحاولة.";
    } else {
      box.appendChild(list);
    }
    if (!available.includes("attr_ghunna")) {
      const li = document.createElement("li");
      li.textContent = "الغنة: لا توجد إشارة متاحة في هذه المحاولة.";
      list.appendChild(li);
    }
    if (!available.includes("attr_tafkheem")) {
      const li = document.createElement("li");
      li.textContent = "التفخيم: لا توجد إشارة متاحة في هذه المحاولة.";
      list.appendChild(li);
    }
  }

  function renderLive(decoded) {
    if (!decoded) return;
    if (typeof decoded.text === "string") heardText = decoded.text;
    const output = $("tjAudioHeard");
    if (output) output.textContent = heardText || "المحرك يستمع إلى التلاوة...";
  }

  async function begin(sampleRate) {
    panelVisible();
    if (!$("tjw") || !$("tjw").checked) return false;
    if (session) await end();
    finishPromise = null;
    heardText = "";
    if ($("tjAudioHeard")) $("tjAudioHeard").textContent = "جارٍ الاستماع...";
    if ($("tjAudioSignals")) $("tjAudioSignals").textContent = "يتم تحليل الصوت الآن.";
    try {
      const activeModel = await ensureModel();
      session = activeModel.session({
        sampleRate,
        heads: [
          "log_probs",
          "inter1_log_probs",
          "timing_log_probs",
          "attr_qalqalah",
          "gem",
          "attr_ghunna",
          "attr_tafkheem",
          "conf"
        ],
        backend: "cpu"
      });
      const activeSession = session;
      chunkReader = (async () => {
        for await (const chunk of activeSession.chunks) {
          if (chunk && chunk.decoded) renderLive(chunk.decoded);
        }
      })().catch(error => {
        console.error("TajweedFormer chunk reader:", error);
      });
      setStatus("يحلّل التلاوة الآن",
        "يستقبل المحرك الصوت من الميكروفون نفسه. أوقف التلاوة بعد الآية لعرض الإشارات الصوتية.");
      return true;
    } catch (error) {
      console.error("TajweedFormer start:", error);
      setStatus("محرك التجويد غير مفعّل", error.message || "تعذّر بدء التحليل الصوتي.", true);
      return false;
    }
  }

  function push(samples) {
    if (!session || !(samples instanceof Float32Array)) return;
    try { session.push(samples); }
    catch (error) {
      console.warn("TajweedFormer push:", error);
      setStatus("توقّف التحليل الصوتي", "تعذّر تمرير مقطع الصوت إلى المحرك. سيستمر تصحيح الكلمات.", true);
    }
  }

  async function end() {
    if (finishPromise) return finishPromise;
    const activeSession = session;
    if (!activeSession) return;
    session = null;
    finishPromise = (async () => {
      try {
        const heads = await activeSession.finish();
        if (chunkReader) await chunkReader;
        const decoded = heads && typeof heads.decoded === "function" ? heads.decoded() : null;
        renderLive(decoded);
        const names = heads && Array.isArray(heads.names) ? heads.names : [];
        renderSignals(names);

        const notes = [];
        if (!currentRiwayaIsHafs()) {
          notes.push("مرجع التقييم المتاح في هذا المحرك خاص بحفص عن عاصم؛ لذلك لا يصدر حكم أخطاء للرواية المختارة.");
        }
        if (!model || !model.calibration) {
          notes.push("لا توجد معايرة متاحة في إصدار الويب الحالي؛ لذلك لا يمكن تمييز الخطأ من النطق الصحيح بأمان.");
        }
        if (!model || !model.reference) {
          notes.push("مرجع الوحدات الصوتية غير متاح؛ لذلك لا تتم مقارنة الأصوات المتوقعة بالمنطوقة.");
        }
        notes.push("هذه نسخة تحليل صوتي: لا تحكم على الغنة أو التفخيم، ولا تعرض علامة نجاح أو خطأ في المد أو القلقلة أو التشديد من دون محرك التقييم المعتمد.");
        setStatus("اكتمل تحليل الصوت", notes.join(" "));
      } catch (error) {
        console.error("TajweedFormer finish:", error);
        setStatus("تعذّر إكمال تحليل التجويد", error.message || "أعد المحاولة مع اتصال بالإنترنت.", true);
      } finally {
        chunkReader = null;
      }
    })();
    return finishPromise;
  }

  async function whenIdle() {
    if (finishPromise) await finishPromise;
  }

  function bindUI() {
    const toggle = $("tjw");
    const keyBox = $("tjAudioKeyBox");
    const keyInput = $("tjAudioKey");
    const save = $("tjAudioSave");
    const clear = $("tjAudioClear");

    const refreshKeyBox = () => {
      const configured = !!(window.RATIL_TAJWEED_CONFIG &&
        typeof window.RATIL_TAJWEED_CONFIG.key === "string" &&
        window.RATIL_TAJWEED_CONFIG.key.trim());
      if (keyBox) keyBox.style.display = configured ? "none" : "block";
      if (keyInput && !keyInput.value) keyInput.value = "";
    };
    if (toggle) {
      toggle.addEventListener("change", () => {
        panelVisible();
        if (toggle.checked) {
          setStatus("في انتظار بدء القراءة",
            "اضغط Start بعد تفعيل أحكام التجويد لبدء تحليل صوتك. يحتاج المحرك إلى اتصال في أول تشغيل.");
        }
      });
    }
    if (save) {
      save.addEventListener("click", () => {
        const key = keyInput ? keyInput.value.trim() : "";
        if (!key.startsWith("qlk_v1_")) {
          setStatus("المفتاح غير صحيح", "تأكد أن هذا مفتاح Web يبدأ بـ qlk_v1_.", true);
          return;
        }
        try { localStorage.setItem("ratil_quranlab_web_key", key); }
        catch (_) {
          setStatus("تعذّر حفظ المفتاح", "المتصفح منع التخزين المحلي. أضف المفتاح إلى tajweed-ai-config.js.", true);
          return;
        }
        initPromise = null;
        client = null;
        model = null;
        setStatus("تم حفظ المفتاح", "سيتم تفعيل المحرك عند الضغط على Start في المرة القادمة.");
        if (keyInput) keyInput.value = "";
      });
    }
    if (clear) {
      clear.addEventListener("click", () => {
        try { localStorage.removeItem("ratil_quranlab_web_key"); } catch (_) {}
        if (keyInput) keyInput.value = "";
        setStatus("تم مسح المفتاح المحلي", "أضف مفتاحًا جديدًا أو ضعه في tajweed-ai-config.js.");
      });
    }
    refreshKeyBox();
    panelVisible();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindUI, { once: true });
  } else bindUI();

  window.RatilTajweedAudio = { begin, push, end, whenIdle };
})();