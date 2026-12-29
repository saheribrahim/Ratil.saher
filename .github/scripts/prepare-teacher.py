from pathlib import Path
import re

ROOT = Path("teacher")

def replace_once(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"{path}: expected one matching block, found {count}")
    path.write_text(text.replace(old, new, 1), encoding="utf-8")

html_path = ROOT / "index.html"
app_path = ROOT / "app.js"
inference_path = ROOT / "inference.js"
css_path = ROOT / "app.css"

replace_once(
    html_path,
    "<title>المعلم القرآني</title>",
    "<title>رتّل · التصحيح الصوتي المتقدم</title>",
)
replace_once(
    html_path,
    '<h1 data-i18n="header.title">المعلم القرآني</h1>',
    '<h1 data-i18n="header.title">رتّل · التصحيح الصوتي المتقدم</h1>',
)
replace_once(
    html_path,
    "</header>",
    """</header>
<a class="ratil-home" href="../">↩ العودة إلى رتّل</a>
<div class="ratil-engine-note" role="note">
  <strong>حدود الإصدار الحالي:</strong>
  محرك التصحيح الصوتي المتخصص متاح حاليًا لرواية حفص عن عاصم فقط.
  يعرض أخطاء الفونيمات والحروف والحركات والقواعد التي يمكن استنتاجها من الرسم الصوتي.
  لا تعتمد على النتيجة وحدها لإثبات كل صفات التجويد؛ وبعض الأجهزة القديمة ذات ذاكرة 3GB
  قد تعمل ببطء أثناء تنزيل النموذج وتشغيله.
</div>""",
)
replace_once(
    html_path,
    '<section id="resultSection" class="case-card" hidden>',
    '''<section id="resultSection" class="case-card" hidden>
    <p id="sequentialHint" class="sequential-hint" role="status" aria-live="polite">
      يعرض رتّل أول موضع يحتاج إلى تصحيح. أعد تلاوة المقطع بعد التصحيح حتى يظهر الموضع التالي.
    </p>''',
)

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

  // Sequential feedback: reveal only the earliest remaining error in each attempt.
  // The learner repeats the same passage; once this error disappears, the next one is shown.
  const errors = allErrors.slice(0, 1);
  const stepNote = $("sequentialHint");
  if (stepNote) {
    stepNote.textContent = allErrors.length
      ? "الموضع الحالي يحتاج إلى تصحيح. أعد تلاوة المقطع نفسه بعد التصحيح؛ لن يظهر الموضع التالي حتى يختفي هذا الخطأ من التحليل."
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
\n/* Ratil integration: clear navigation, Hafs scope, and sequential feedback. */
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

print("Prepared Quran Muaalem page with sequential first-error feedback.")
