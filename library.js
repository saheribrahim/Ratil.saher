// Library: riwaya/surah menus, import file, download riwayat from Quranpedia
function fillR(sel){
  const cur = sel || $("riwaya").value;
  $("riwaya").innerHTML = "";
  [...new Set([...RIW, ...Object.keys(LIB)])].forEach(k => {
    const o = document.createElement("option");
    o.value = k;
    o.textContent = k;
    $("riwaya").appendChild(o);
  });
  $("riwaya").value = cur || RIW[0];
}

function fillS(){
  const r = LIB[$("riwaya").value] || {};
  $("surah").innerHTML = "";
  NAMES.forEach((n, i) => {
    const o = document.createElement("option");
    o.value = i + 1;
    o.textContent = (i + 1) + ". " + n;
    $("surah").appendChild(o);
  });
  $("surah").value = Object.keys(r)[0] || 1;
}

function parse(t){
  const o = {};
  try {
    const j = JSON.parse(t);
    if(Array.isArray(j)){
      j.forEach(x => {
        const s = x.sura || x.surah || x.chapter, a = x.aya || x.ayah || x.verse;
        if(s && a && x.text)(o[s] = o[s] || [])[a - 1] = x.text;
      });
    } else {
      Object.keys(j).forEach(k => { if(Array.isArray(j[k])) o[k] = j[k]; });
    }
    return o;
  } catch(_) {}
  t.split(/\r?\n/).forEach(l => {
    const m = l.match(/^(\d+)\|(\d+)\|(.+)$/);
    if(m)(o[+m[1]] = o[+m[1]] || [])[+m[2] - 1] = m[3].trim();
  });
  return o;
}

fillR();
fillS();
$("full").href = /^https?:/.test(location.href) ? location.href : "https://claude.ai/artifact/XhxVM7WZSB9m4Kht8RVatw";

if(!(window.SpeechRecognition || window.webkitSpeechRecognition)) {
  msg("This browser doesn’t support speech recognition. Open the page in Chrome or Safari.", true);
}

$("imp").onclick = () => $("file").click();

const MID = {"حفص عن عاصم": 1, "ورش": 4, "قالون": 7, "الدوري": 6, "السوسي": 10, "شعبة": 9, "البزي": 5, "قنبل": 8};

// Versioned Quranpedia cache: reject stale text that does not preserve word separators.
const QP_TEXT_CACHE_VERSION = "ratil_qp_20261204_v15_all_riwayat_working";

function normalizeQuranText(text) {
  return String(text || "")
    .normalize("NFC")
    // Convert all Unicode whitespace and invisible word separators to ordinary spaces.
    .replace(/[\p{White_Space}\u200B\u200C\u2060\uFEFF]+/gu, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

function setQuranpediaFont(name, sourceFont) {
  const mushafId = MID[name];
  const needsUthmaniV3 = [1, 2, 4, 5, 6, 7, 9, 10].includes(Number(mushafId));
  const fontUrl = needsUthmaniV3
    ? "https://api.quranpedia.net/assets/fonts/arabic/UthmanicHafs-v-3.0.ttf"
    : sourceFont;
  if (!fontUrl || !(fontUrl.startsWith("https://") || fontUrl.startsWith("http://"))) return;

  let style = document.getElementById("quranpedia-font-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "quranpedia-font-style";
    document.head.appendChild(style);
  }
  // Register the downloadable Quranpedia font as a fallback only.
  // The visible Mushaf typography is controlled by --qfont in style.css.
  style.textContent =
    '@font-face{font-family:"RatilQuranpedia";src:url("' + fontUrl + '") format("truetype");font-display:swap}';
}

function hasSeparatedQuranWords(data) {
  const fatiha = data && data[1];
  if (!Array.isArray(fatiha) || fatiha.length < 7) return false;

  // All seven ayahs must contain explicit word separators. Word counts vary
  // by riwaya, so do not apply Hafs-specific exact/minimum word counts.
  return fatiha.slice(0, 7).every(rawVerse => {
    const verse = normalizeQuranText(rawVerse);
    return verse.length > 0 && verse.split(" ").filter(Boolean).length >= 2;
  });
}

function hasCompleteSurahSet(data) {
  if (!data || typeof data !== "object") return false;
  for (let surah = 1; surah <= 114; surah++) {
    if (!Array.isArray(data[surah]) || !data[surah].length ||
        !data[surah].every(ayah => typeof ayah === "string" && ayah.trim())) return false;
  }
  return hasSeparatedQuranWords(data);
}

async function getRiwaya(name, force) {
  $("live").textContent = "";
  const mushafId = MID[name];
  if (!mushafId) {
    msg("الرواية المختارة غير مرتبطة حاليًا بمصحف متاح في Quranpedia.", true);
    return;
  }

  const cacheKey = QP_TEXT_CACHE_VERSION + "_" + mushafId;
  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (cached && hasCompleteSurahSet(cached.surahs)) {
        LIB[name] = cached.surahs;
        if (cached.hm) HM[name] = cached.hm;
        setQuranpediaFont(name, cached.fontUrl || "");
        fillR(name);
        fillS();
        load();
        msg("تم تحميل رواية " + name + " من الذاكرة المحلية.");
        return;
      }
    } catch (_) {}
  }

  msg("جاري تحميل رواية " + name + " من Quranpedia...");
  try {
    const response = await fetch("https://api.quranpedia.net/v1/mushafs/" + mushafId, {
      headers: {Accept: "application/json"},
      cache: force ? "reload" : "no-cache"
    });
    if (!response.ok) throw new Error("HTTP " + response.status);

    const payload = await response.json();
    const apiSurahs = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.surahs)
        ? payload.surahs
        : Array.isArray(payload.data && payload.data.surahs)
          ? payload.data.surahs
          : null;

    if (!apiSurahs) throw new Error("استجابة Quranpedia لا تحتوي على قائمة السور");

    const surahs = {}, hm = {};
    function storeSurah(surahObject, fallbackId) {
      if (!surahObject) return;
      const surahId = Number(surahObject.id || surahObject.surah || surahObject.number || fallbackId);
      const ayahList = Array.isArray(surahObject.ayahs)
        ? surahObject.ayahs
        : Array.isArray(surahObject)
          ? surahObject
          : [];
      if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !ayahList.length) return;

      const ayahs = [], numbers = [];
      ayahList.forEach((ayah, index) => {
        const number = Number(ayah && ayah.number) || index + 1;
        const text = typeof ayah === "string" ? ayah : ayah && ayah.text;
        if (number > 0 && typeof text === "string") {
          ayahs[number - 1] = normalizeQuranText(text);
          numbers[number - 1] = ayah.number_in_hafs || number;
        }
      });
      if (ayahs.some(Boolean)) {
        surahs[surahId] = ayahs;
        hm[surahId] = numbers;
      }
    }

    apiSurahs.forEach(surah => storeSurah(surah));

    // Some mushaf responses may omit a surah in the full-corpus response.
    // Recover only the missing surahs through Quranpedia's documented per-surah endpoint.
    const missing = [];
    for (let id = 1; id <= 114; id++) {
      if (!Array.isArray(surahs[id]) || !surahs[id].some(Boolean)) missing.push(id);
    }

    if (missing.length) {
      let next = 0;
      let firstError = null;
      async function worker() {
        while (next < missing.length) {
          const surahId = missing[next++];
          try {
            const partResponse = await fetch(
              "https://api.quranpedia.net/v1/mushafs/" + mushafId + "/" + surahId,
              {headers: {Accept: "application/json"}, cache: "no-cache"}
            );
            if (!partResponse.ok) throw new Error("HTTP " + partResponse.status + " في السورة " + surahId);
            const partPayload = await partResponse.json();
            const partAyahs = Array.isArray(partPayload)
              ? partPayload
              : Array.isArray(partPayload.ayahs)
                ? partPayload.ayahs
                : Array.isArray(partPayload.data)
                  ? partPayload.data
                  : [];
            storeSurah({id: surahId, ayahs: partAyahs}, surahId);
          } catch (error) {
            if (!firstError) firstError = error;
          }
        }
      }
      await Promise.all(Array.from({length: Math.min(6, missing.length)}, () => worker()));
      if (firstError) throw firstError;
    }

    if (!hasCompleteSurahSet(surahs)) {
      throw new Error("بيانات الرواية ناقصة أو أن فواصل الكلمات غير موجودة في الفاتحة");
    }

    LIB[name] = surahs;
    HM[name] = hm;
    setQuranpediaFont(name, payload.font_file || "");
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        surahs,
        hm,
        fontUrl: payload.font_file || "",
        source: "Quranpedia",
        version: QP_TEXT_CACHE_VERSION,
        mushafId
      }));
      localStorage.removeItem("ratil_lib_" + name);
    } catch (_) {}

    fillR(name);
    fillS();
    load();
    msg("✅ تم تحميل رواية " + name + " كاملة (114 سورة) مع فواصل الكلمات.");
  } catch (error) {
    console.error("Quranpedia text refresh failed for " + name + " (mushaf " + mushafId + "):", error);
    LIB[name] = {};
    $("text").innerHTML = "";
    const detail = error && error.message ? " — " + error.message : "";
    msg("تعذّر تحميل رواية " + name + " من Quranpedia" + detail + ". جرّب مرة أخرى وتأكد من الاتصال.", true);
  }
}
$("net").onclick = () => getRiwaya($("riwaya").value, true);
$("riwaya").onchange = () => { stop(); getRiwaya($("riwaya").value); };

$("file").onchange = e => {
  const f = e.target.files[0];
  if(!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const o = parse(String(rd.result)), n = Object.keys(o).length;
    if(!n) {
      msg("Couldn’t read that file. Use Tanzil’s pipe format (sura|aya|text) or JSON.", true);
      return;
    }
    const name = $("riwaya").value;
    LIB[name] = o;
    try {
      localStorage.setItem("ratil_lib_" + name, JSON.stringify(o));
    } catch(_){}
    fillR(name);
    fillS();
    stop();
    load();
    msg("تم استيراد " + n + " سورة بنجاح لـ " + name + ".");
  };
  rd.readAsText(f, "utf-8");
  e.target.value = "";
};

document.addEventListener("DOMContentLoaded", () => {
  const def = $("riwaya").value || "حفص عن عاصم";
  getRiwaya(def, false);
});
