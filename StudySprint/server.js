const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const MODEL = process.env.OLLAMA_MODEL || "llama3.2";

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

function repairJson(text) {
  let s = String(text || "")
    .replace(/```json|```/gi, "")
    .trim();

  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start !== -1 && end > start) {
    s = s.slice(start, end + 1);
  }

  // Прибираємо зайві коми перед закриваючими дужками
  s = s.replace(/,\s*([}\]])/g, "$1");

  // Доставляємо пропущені коми між елементами масивів/об'єктів
  s = s
    .replace(/"\s*\n\s*"/g, '",\n"')
    .replace(/"\s*\n\s*\{/g, '",\n{')
    .replace(/\}\s*\n\s*\{/g, "},\n{")
    .replace(/\]\s*\n\s*"/g, '],\n"')
    .replace(/"\s*\n\s*\[/g, '",\n[');

  return s;
}

function parseJson(text) {
  const repaired = repairJson(text);
  try {
    return JSON.parse(repaired);
  } catch {
    throw new Error(
      "Модель повернула битий JSON — спробуй ще раз або скороти опис теми."
    );
  }
}

function normalizeSteps(steps, topic) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return [
      {
        title: `Ключові поняття теми «${topic}»`,
        description: "Розбери базові визначення, позначення та умови застосування."
      },
      {
        title: "Типові приклади та розв'язання",
        description: "Проаналізуй 2–3 базові задачі крок за кроком і перевір логіку."
      },
      {
        title: "Самоперевірка та закріплення",
        description: "Пройди картки й міні-тест, щоб виявити слабкі місця."
      }
    ];
  }

  return steps.map((item, idx) => {
    if (typeof item === "string") {
      return {
        title: item.trim() || `Крок ${idx + 1}`,
        description: ""
      };
    }
    return {
      title: String(item?.title || item?.step || `Крок ${idx + 1}`).trim(),
      description: String(item?.description || item?.details || "").trim()
    };
  });
}

function normalizeFlashcards(cards) {
  if (!Array.isArray(cards)) return [];
  return cards
    .map((card) => ({
      question: String(card?.question || card?.front || "").trim(),
      answer: String(card?.answer || card?.back || "").trim()
    }))
    .filter((card) => card.question && card.answer);
}

function normalizeQuiz(quiz) {
  if (!Array.isArray(quiz)) return [];
  return quiz
    .map((q) => {
      const options = Array.isArray(q?.options)
        ? q.options.map((opt) => String(opt || "").trim()).filter(Boolean)
        : [];
      const rawIndex = Number.isInteger(q?.correctIndex) ? q.correctIndex : 0;
      const correctIndex =
        options.length > 0 ? Math.min(Math.max(rawIndex, 0), options.length - 1) : 0;

      return {
        question: String(q?.question || "").trim(),
        options,
        correctIndex,
        explanation: String(q?.explanation || "").trim()
      };
    })
    .filter((q) => q.question && q.options.length >= 2);
}

function buildPrompt({ topic, format, timeText, level }) {
  return `
Ти — навчальний асистент StudySprint. Створи матеріал для підготовки українською мовою.
Тема або конспект: ${topic}
Формат підготовки: ${format || "Іспит"}
Доступний час: ${timeText || "2 год"}
Рівень: ${level || "Базовий"}

Поверни ВИКЛЮЧНО валідний JSON без markdown-обгорток та зайвого тексту за такою схемою:
{
  "focus": "Короткий стартовий фокус на 1-2 речення українською",
  "steps": [
    { "title": "Назва кроку українською", "description": "Що саме зробити на цьому кроці" }
  ],
  "flashcards": [
    { "question": "Питання по суті теми українською", "answer": "Повна і зрозуміла відповідь українською" }
  ],
  "quiz": [
    {
      "question": "Питання тесту українською",
      "options": [
        "Точне визначення або правильна відповідь по темі",
        "Хибне твердження з іншим змістом",
        "Інше невірне твердження за темою",
        "Ще один змістовний дистрактор"
      ],
      "correctIndex": 0,
      "explanation": "Пояснення правильної відповіді українською"
    }
  ]
}

Вимоги:
- Усі тексти строго українською мовою.
- У quiz кожен елемент масиву options має містити конкретну змістовну відповідь по темі (без нумерації та шаблонних назв).
- Зроби 4-6 кроків у steps, 5-6 карток у flashcards та 4-5 питань у quiz.
`.trim();
}

app.post("/api/generate", async (req, res) => {
  try {
    const topic = String(req.body?.topic || "").trim();
    if (!topic) {
      return res.status(400).json({ error: "Вкажи тему або конспект." });
    }

    const format = String(req.body?.format || "Іспит").trim();
    const level = String(req.body?.level || "Базовий").trim();
    const timeValue = req.body?.timeValue ?? req.body?.time ?? 2;
    const timeUnit = String(req.body?.timeUnit || "год").trim();
    const timeText = `${timeValue} ${timeUnit}`.trim();

    const prompt = buildPrompt({ topic, format, timeText, level });

    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        format: "json",
        options: {
          temperature: 0.25,
          num_predict: 1500
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({
        error: `Помилка Ollama (${response.status}): ${errText || "перевір, чи запущено ollama serve"}`
      });
    }

    const data = await response.json();
    const parsed = parseJson(data?.response);

    const result = {
      topic,
      format,
      level,
      timeText,
      focus: String(parsed?.focus || `Сфокусуйся на ключових ідеях теми «${topic}».`).trim(),
      steps: normalizeSteps(parsed?.steps, topic),
      flashcards: normalizeFlashcards(parsed?.flashcards),
      quiz: normalizeQuiz(parsed?.quiz)
    };

    return res.json(result);
  } catch (err) {
    console.error("Помилка /api/generate:", err);
    return res.status(500).json({
      error: err?.message || "Внутрішня помилка сервера під час генерації."
    });
  }
});

app.listen(PORT, () => {
  console.log(`StudySprint сервер запущено: http://localhost:${PORT} (модель: ${MODEL})`);
});