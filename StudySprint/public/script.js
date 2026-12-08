const $ = (id) => document.getElementById(id);

const form = $("prep-form");
const topicInput = $("topic-input");
const fileInput = $("file-input");
const fileStatus = $("file-status");
const timeValueInput = $("time-value-input");
const generateBtn = $("generate-btn");
const statusBox = $("status-box");

const resultSection = $("result-section");
const resultTitle = $("result-title");
const firstFocusText = $("first-focus-text");
const stepsList = $("steps-list");
const progressText = $("progress-text");
const progressBar = $("progress-bar");

const completeTopicBtn = $("complete-topic-btn");
const nextTopicBtn = $("next-topic-btn");
const topicDoneMsg = $("topic-done-msg");

const cardsContainer = $("flashcards-list");
const quizContainer = $("quiz-list");
const quizScoreEl = $("quiz-score");
const retryQuizBtn = $("retry-quiz-btn");

let format = "Іспит";
let unit = "днів";
let level = "Базовий";
let currentData = null;

function bindGroup(selector, apply) {
  document.querySelectorAll(selector).forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(selector).forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      apply(btn);
    });
  });
}

bindGroup("#format-group .chip", (b) => (format = b.dataset.value || b.textContent.trim()));
bindGroup("#time-unit-group .unit-btn", (b) => (unit = b.dataset.unit || b.textContent.trim()));
bindGroup("#level-group .seg-btn", (b) => (level = b.dataset.value || b.textContent.trim()));

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $("tab-" + btn.dataset.tab)?.classList.add("active");
  });
});

fileInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (topicInput) topicInput.value = String(reader.result || "").trim();
    if (fileStatus) fileStatus.textContent = "Файл: " + file.name;
  };
  reader.readAsText(file, "UTF-8");
});

function showStatus(text, isError = false) {
  if (!statusBox) return;
  if (!text) return statusBox.classList.add("hidden");
  statusBox.textContent = text;
  statusBox.style.borderColor = isError ? "#dc2626" : "#059669";
  statusBox.style.background = isError ? "#fef2f2" : "#ecfdf5";
  statusBox.style.color = isError ? "#991b1b" : "#065f46";
  statusBox.classList.remove("hidden");
}

function updateProgress() {
  if (!stepsList) return;
  const boxes = stepsList.querySelectorAll('input[type="checkbox"]');
  const total = boxes.length;
  const done = Array.from(boxes).filter((b) => b.checked).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  if (progressText) progressText.textContent = `${pct}% (${done}/${total})`;
  if (progressBar) progressBar.style.width = `${pct}%`;
}

function renderPlan(data) {
  topicDoneMsg?.classList.add("hidden");
  const focus = Array.isArray(data.first_focus) ? data.first_focus[0] : data.first_focus;
  if (firstFocusText) {
    firstFocusText.textContent = focus || "Розберись з базовим поняттям та простим прикладом.";
  }
  if (!stepsList) return;
  stepsList.innerHTML = "";

  (data.steps || []).forEach((step, i) => {
    const label = document.createElement("label");
    label.className = "step-item";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.addEventListener("change", () => {
      label.classList.toggle("done", cb.checked);
      updateProgress();
    });

    const body = document.createElement("div");
    const cleanTitle = String(step?.title || `Крок ${i + 1}`).replace(/^\d+\.\s*/, "");
    body.innerHTML = `<div class="step-title"><strong>${i + 1}. ${cleanTitle}</strong></div><div class="muted">${step?.description || ""}</div>`;
    label.append(cb, body);
    stepsList.appendChild(label);
  });

  updateProgress();
}

function renderCards(cards) {
  if (!cardsContainer) return;
  cardsContainer.innerHTML = "";
  const list = Array.isArray(cards) ? cards : [];

  if (!list.length) {
    cardsContainer.innerHTML = `<div class="card muted">Картки не згенерувалися — спробуй ще раз.</div>`;
    return;
  }

  list.forEach((card, i) => {
    const qText = String(card?.question || card?.front || "").trim();
    const aText = String(card?.answer || card?.back || "").trim();

    const box = document.createElement("div");
    box.className = "card";

    const input = document.createElement("textarea");
    input.rows = 2;
    input.className = "flashcard-input";
    input.placeholder = "Напиши відповідь...";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "secondary-btn";
    btn.textContent = "Перевірити";

    const verdict = document.createElement("div");
    verdict.className = "verdict hidden";

    btn.addEventListener("click", () => {
      const userAns = input.value.trim();
      const lowerAns = userAns.toLowerCase();
      const keywords = aText
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 4);
      const ok = lowerAns.length >= 3 && keywords.some((w) => lowerAns.includes(w));

      verdict.className = `verdict ${ok ? "ok" : "bad"}`;
      verdict.innerHTML = `
        <div><strong>${ok ? "✓ Добре" : "✕ Звірся з відповіддю"}</strong></div>
        <div><strong>Відповідь:</strong> ${aText}</div>
        <div class="muted">Твоя відповідь: ${userAns || "—"}</div>
      `;
    });

    box.innerHTML = `<div class="muted">Картка ${i + 1}</div><p class="flashcard-question"><strong>${qText}</strong></p>`;
    box.append(input, btn, verdict);
    cardsContainer.appendChild(box);
  });
}

function renderQuiz(questions) {
  if (!quizContainer) return;
  quizContainer.innerHTML = "";
  const list = Array.isArray(questions) ? questions : [];

  if (!list.length) {
    if (quizScoreEl) quizScoreEl.textContent = "Питань немає.";
    return;
  }

  let doneCount = 0;
  let rightCount = 0;
  if (quizScoreEl) quizScoreEl.textContent = `Пройдено: 0 з ${list.length}`;

  list.forEach((q, qi) => {
    const options = Array.isArray(q?.options) ? q.options : [];
    const correctIndex = Number.isInteger(q?.correctIndex) ? q.correctIndex : 0;

    const box = document.createElement("div");
    box.className = "card";
    box.innerHTML = `<div><strong>${qi + 1}. ${q?.question || ""}</strong></div>`;

    const explain = document.createElement("div");
    explain.className = "quiz-explain hidden";
    const btns = [];

    options.forEach((opt, oi) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";
      btn.textContent = String(opt);

      btn.addEventListener("click", () => {
        btns.forEach((b) => (b.disabled = true));
        doneCount += 1;

        if (oi === correctIndex) {
          btn.classList.add("correct");
          rightCount += 1;
        } else {
          btn.classList.add("wrong");
          if (btns[correctIndex]) btns[correctIndex].classList.add("correct");
        }

        if (q?.explanation) {
          explain.textContent = "Пояснення: " + q.explanation;
          explain.classList.remove("hidden");
        }

        if (quizScoreEl) {
          quizScoreEl.textContent = `Пройдено: ${doneCount} з ${list.length} • Правильних: ${rightCount}`;
        }
      });

      btns.push(btn);
      box.appendChild(btn);
    });

    box.appendChild(explain);
    quizContainer.appendChild(box);
  });
}

retryQuizBtn?.addEventListener("click", () => {
  if (currentData?.quiz) renderQuiz(currentData.quiz);
});

completeTopicBtn?.addEventListener("click", () => {
  if (!topicDoneMsg) return;
  const title = currentData?.title || topicInput?.value.trim() || "Тема";
  topicDoneMsg.textContent = `Тему «${title}» завершено ✓`;
  topicDoneMsg.classList.remove("hidden");
});

nextTopicBtn?.addEventListener("click", () => {
  if (topicInput) topicInput.value = "";
  if (fileStatus) fileStatus.textContent = "";
  topicDoneMsg?.classList.add("hidden");
  form?.scrollIntoView({ behavior: "smooth" });
});

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = topicInput?.value.trim() || "";
  if (!text) return showStatus("Введи тему або конспект.", true);

  if (generateBtn) {
    generateBtn.disabled = true;
    generateBtn.textContent = "Генеруємо...";
  }
  showStatus("Чекаємо відповідь від моделі...");

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: text,
        text,
        format,
        timeValue: Number(timeValueInput?.value) || 1,
        timeUnit: unit,
        level
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Помилка генерації.");

    currentData = data;
    if (resultTitle) resultTitle.textContent = data.title || "План підготовки";
    renderPlan(data);
    renderCards(data.flashcards);
    renderQuiz(data.quiz);

    resultSection?.classList.remove("hidden");
    showStatus("");
    resultSection?.scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    showStatus(err.message, true);
  } finally {
    if (generateBtn) {
      generateBtn.disabled = false;
      generateBtn.textContent = "Згенерувати підготовку";
    }
  }
});