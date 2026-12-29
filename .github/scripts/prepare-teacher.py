from pathlib import Path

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
i18n_path = ROOT / "i18n.js"

replace_once(html_path, "<title>المعلم القرآني</title>", "<title>رتّل · التصحيح الصوتي المتقدم</title>")
replace_once(html_path, "</header>", """</header>
<a class="ratil-home" href="../">↩ العودة إلى رتّل</a>
<div class="ratil-engine-note" role="note">
  <strong>حدود التصحيح الحالي:</strong>
  يعمل المحرك المتخصص حاليًا مع رواية حفص عن عاصم فقط. يسجّل المقطع أولًا ثم يحلّله بعد الضغط على «إيقاف»؛ لا يصحّح لحظة بلحظة أثناء الكلام.
  يعرض موضع خطأ واحدًا في كل محاولة، وبعد إعادة قراءة المقطع يُظهر أول خطأ ما زال موجودًا.
  يمكن أن يعمل ببطء على الأجهزة القديمة، ويحتاج تنزيل النموذج أول مرة.
</div>""")
replace_once(html_path, "</nav>", """  <span aria-hidden="true">·</span>
      <a href="LICENSE" target="_blank" rel="noopener noreferrer">الترخيص QML 1.1</a>
      <span aria-hidden="true">·</span>
      <a href="NOTICE" target="_blank" rel="noopener noreferrer">إشعار الذكاء الاصطناعي</a>
    </nav>""")

# Keep the mandatory QML advisory complete in both offered languages.
i18n = i18n_path.read_text(encoding="utf-8")
i18n = i18n.replace(
    '"header.title": "المعلم القرآني",',
    '"header.title": "رتّل · التصحيح الصوتي المتقدم",',
    1,
)
i18n = i18n.replace(
    '"app.title": "المعلم القرآني",',
    '"app.title": "رتّل · التصحيح الصوتي المتقدم",',
    1,
)
i18n = i18n.replace(
    '"header.title": "The Quranic Teacher",',
    '"header.title": "Ratil · Advanced Recitation Correction",',
    1,
)
i18n = i18n.replace(
    '"app.title": "The Quranic Teacher",',
    '"app.title": "Ratil · Advanced Recitation Correction",',
    1,
)
old_en = "This Quranic Teacher is an AI model that may make mistakes. It is an aid only and must not be relied upon or used as a substitute for an authorized teacher."
new_en = "This Quranic Teacher is an artificial-intelligence model that may make mistakes. It is intended for assistance only and must not be relied upon. It is not a replacement for a proficient, authorized teacher, because the Quran is only received through oral transmission (mushafahah)."
if i18n.count(old_en) != 1:
    raise SystemExit("Could not find the one English QML advisory string.")
i18n = i18n.replace(old_en, new_en, 1)

old_ar_note = "لتصحيح التلاوة، يجب أن يكون البدء صحيحًا والوقف صحيحًا، وألا يكون في المقطع الواحد أكثر من وقف واحد؛ لأن ميزة التصحيح تعمل على مقطع واحد. النموذج يدعم التسميع، لكن التصحيح أثناء التسميع ميزة مستقبلية إن شاء الله."
new_ar_note = "ابدأ من موضع صحيح واختم عند وقف صحيح، واجعل المقطع قصيرًا ولا تكثر من الوقف. بعد الضغط على إيقاف يحلّل المحرك الصوت ويعرض أول موضع يحتاج إلى تصحيح فقط. أعد تلاوة المقطع بعد إصلاحه لعرض الموضع التالي؛ التصحيح ليس لحظيًا أثناء الكلام."
if i18n.count(old_ar_note) != 1:
    raise SystemExit("Could not find the one Arabic recording note.")
i18n = i18n.replace(old_ar_note, new_ar_note, 1)

old_en_note = "For recitation correction, start at a correct point and stop at a valid stopping point. Do not use more than one stop within the same segment, because correction works on one segment. The model supports recitation, but live correction during recitation is a future feature, in shaa Allah."
new_en_note = "Start at a valid point and stop at a valid stopping point. Keep the segment short. After you press Stop, the engine analyzes the recording and shows only the first issue. Correct it and recite the same segment again to reveal the next issue; feedback is not live while you speak."
if i18n.count(old_en_note) != 1:
    raise SystemExit("Could not find the one English recording note.")
i18n = i18n.replace(old_en_note, new_en_note, 1)
i18n_path.write_text(i18n, encoding="utf-8")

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
  // The user repeats the same segment; corrected earlier errors disappear from the next report.
  const errors = allErrors.slice(0, 1);
  const stepNote = $("sequentialHint");
  if (stepNote) {
    stepNote.textContent = allErrors.length
      ? "هذا أول موضع يحتاج إلى تصحيح. أصلح النطق ثم أعد تلاوة المقطع نفسه؛ سيظهر الموضع التالي بعد اختفاء هذا الخطأ من التحليل."
      : "لم يرصد التحليل اختلافًا فونيميًا في هذه المحاولة. هذا لا يثبت وحده اكتمال جميع صفات التجويد.";
  }"""
if app.count(old_sort) != 1:
    raise SystemExit(f"{app_path}: expected one error-sort block, found {app.count(old_sort)}")
app = app.replace(old_sort, new_sort, 1)
app = app.replace(
    '  $("bestExplain").replaceChildren();',
    '  $("bestExplain").replaceChildren();',
    1
)
app_path.write_text(app, encoding="utf-8")

inference = inference_path.read_text(encoding="utf-8")
old_threads = "const MODEL_THREADS = 4;"
new_threads = "const MODEL_THREADS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));"
if inference.count(old_threads) != 1:
    raise SystemExit(f"{inference_path}: expected one MODEL_THREADS setting")
inference_path.write_text(inference.replace(old_threads, new_threads, 1), encoding="utf-8")

with css_path.open("a", encoding="utf-8") as f:
    f.write("""
\n/* Ratil integration: clear navigation, QML notices, and sequential feedback. */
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

print("Prepared Quran Muaalem integration with truthful sequential review and QML 1.1 notices.")
