from pathlib import Path

ROOT = Path("teacher")

def replace_once(path: Path, old: str, new: str) -> None:
    source = path.read_text(encoding="utf-8")
    count = source.count(old)
    if count != 1:
        raise SystemExit(f"{path}: expected exactly one matching block, found {count}")
    path.write_text(source.replace(old, new, 1), encoding="utf-8")

def replace_n(path: Path, old: str, new: str, expected: int) -> None:
    source = path.read_text(encoding="utf-8")
    count = source.count(old)
    if count != expected:
        raise SystemExit(f"{path}: expected {expected} matching blocks, found {count}")
    path.write_text(source.replace(old, new), encoding="utf-8")

html_path = ROOT / "index.html"
app_path = ROOT / "app.js"
inference_path = ROOT / "inference.js"
css_path = ROOT / "app.css"
i18n_path = ROOT / "i18n.js"

for required in (html_path, app_path, inference_path, css_path, i18n_path,
                 ROOT / "LICENSE", ROOT / "NOTICE",
                 ROOT / "data" / "manifest.json",
                 ROOT / "vendor" / "litert" / "litert_wasm_internal.wasm"):
    if not required.is_file():
        raise SystemExit(f"Required Quran Muaalem web asset is missing: {required}")

replace_once(html_path, "<title>المعلم القرآني</title>",
             "<title>رتّل · التصحيح الصوتي المتقدم</title>")

replace_once(html_path, "</header>", """</header>
<a class="ratil-home" href="../">↩ العودة إلى رتّل</a>
<div class="ratil-engine-note" role="note">
  <strong>حدود التصحيح الحالي:</strong>
  هذا المحرك التجريبي مخصص لحفص عن عاصم. يعرض الفونيمات أثناء القراءة، لكن تحليل الأخطاء الكامل يظهر بعد الضغط على «إيقاف».
  أصلح أول موضع يظهر ثم أعد قراءة المقطع نفسه لعرض الموضع التالي. النموذج كبير وقد يكون بطيئًا على الأجهزة القديمة، ويحتاج تنزيل ملفاته أول مرة.
</div>""")

replace_once(html_path, '<div id="bestExplain" class="errors"></div>',
             '<div id="sequentialHint" class="sequential-hint" role="status" aria-live="polite"></div>\n    <div id="bestExplain" class="errors"></div>')

replace_once(html_path, "</nav>", """  <span aria-hidden="true">·</span>
      <a href="LICENSE" target="_blank" rel="noopener noreferrer">الترخيص QML 1.1</a>
      <span aria-hidden="true">·</span>
      <a href="NOTICE" target="_blank" rel="noopener noreferrer">إشعار الذكاء الاصطناعي</a>
    </nav>""")

# The upstream bilingual tables currently contain the same English advisory twice.
# Both copies must carry every required element of QML 1.1.
i18n = i18n_path.read_text(encoding="utf-8")
replace_once(i18n_path, '"header.title": "المعلم القرآني",',
             '"header.title": "رتّل · التصحيح الصوتي المتقدم",')
replace_once(i18n_path, '"app.title": "المعلم القرآني",',
             '"app.title": "رتّل · التصحيح الصوتي المتقدم",')
replace_once(i18n_path, '"header.title": "The Quranic Teacher",',
             '"header.title": "Ratil · Advanced Recitation Correction",')
replace_once(i18n_path, '"app.title": "The Quranic Teacher",',
             '"app.title": "Ratil · Advanced Recitation Correction",')

old_en_advisory = "This Quranic Teacher is an AI model that may make mistakes. It is an aid only and must not be relied upon or used as a substitute for an authorized teacher."
new_en_advisory = "This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is intended for assistance only and must not be relied upon. It is not a replacement for a proficient, authorized teacher, because the Quran is only received through oral transmission (mushafahah)."
replace_n(i18n_path, old_en_advisory, new_en_advisory, 2)

old_ar_note = "لتصحيح التلاوة، يجب أن يكون البدء صحيحًا والوقف صحيحًا، وألا يكون في المقطع الواحد أكثر من وقف واحد؛ لأن ميزة التصحيح تعمل على مقطع واحد. النموذج يدعم التسميع، لكن التصحيح أثناء التسميع ميزة مستقبلية إن شاء الله."
new_ar_note = "ابدأ من موضع صحيح واختم عند وقف صحيح، واجعل المقطع قصيرًا. تظهر الفونيمات أثناء القراءة، أما تحليل الأخطاء فيظهر بعد الضغط على إيقاف. أصلح أول موضع ثم أعد تلاوة المقطع نفسه لعرض الموضع التالي."
replace_once(i18n_path, old_ar_note, new_ar_note)

old_en_note = "For recitation correction, start at a correct point and stop at a valid stopping point. Do not use more than one stop within the same segment, because correction works on one segment. The model supports recitation, but live correction during recitation is a future feature, in shaa Allah."
new_en_note = "Start at a valid point and stop at a valid stopping point. Keep the segment short. Phonemes appear during recitation, while the full error analysis appears after you press Stop. Correct the first issue and recite the same segment again to reveal the next one."
replace_once(i18n_path, old_en_note, new_en_note)

app = app_path.read_text(encoding="utf-8")
old_sort = """  const errors = [...explanation.errors].sort(
    (a, b) =>
      a.uthmani_pos[0] - b.uthmani_pos[0] ||
      a.uthmani_pos[1] - b.uthmani_pos[1]
  );"""
new_sort = """  const allErrors = [...explanation.errors].sort(
    (a, b) =>
      a.uthmani_pos[0] - b.uthmani_pos[0] ||
      a.uthmani_pos[1] - b.uthmani_pos[1]
  );

  // Sequential review: show the earliest remaining error for this attempt.
  // Repeating the same segment lets the user review one correction at a time.
  const errors = allErrors.slice(0, 1);
  const stepNote = $("sequentialHint");
  if (stepNote) {
    stepNote.textContent = allErrors.length
      ? "هذا أول موضع يحتاج إلى تصحيح. أصلح النطق ثم أعد تلاوة المقطع نفسه؛ سيظهر الموضع التالي بعد اختفاء هذا الخطأ من التحليل."
      : "لم يرصد التحليل اختلافًا فونيميًا في هذه المحاولة. هذا لا يثبت وحده اكتمال جميع صفات التجويد.";
  }"""
if app.count(old_sort) != 1:
    raise SystemExit(f"{app_path}: expected one error-sort block, found {app.count(old_sort)}")
app_path.write_text(app.replace(old_sort, new_sort, 1), encoding="utf-8")

inference = inference_path.read_text(encoding="utf-8")
old_threads = "const MODEL_THREADS = 4;"
new_threads = "const MODEL_THREADS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));"
if inference.count(old_threads) != 1:
    raise SystemExit(f"{inference_path}: expected one MODEL_THREADS setting")
inference_path.write_text(inference.replace(old_threads, new_threads, 1), encoding="utf-8")

with css_path.open("a", encoding="utf-8") as f:
    f.write("""
/* Ratil integration: navigation, QML notices, and sequential feedback. */
.ratil-home {
  display: inline-block;
  margin: 0 auto 12px;
  padding: 9px 14px;
  border: 1px solid var(--line, #ddd);
  border-radius: 10px;
  color: var(--ink, #26332c);
  text-decoration: none;
  font-weight: 600;
}
.ratil-engine-note {
  max-width: 960px;
  margin: 0 auto 14px;
  padding: 12px 14px;
  border: 1px solid var(--line, #ddd);
  border-radius: 12px;
  background: var(--card, #fff);
  color: var(--ink, #26332c);
  line-height: 1.8;
  font-size: 14px;
}
.sequential-hint {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--card, #fff);
  border: 1px solid var(--line, #ddd);
  line-height: 1.8;
  font-size: 14px;
}
""")

print("Prepared Quran Muaalem with QML 1.1 notices and one-error-at-a-time review.")
