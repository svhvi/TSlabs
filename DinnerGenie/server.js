require("dotenv").config(); // підвантажуємо змінні з файлу .env
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2";

app.use(express.json()); // дозволяємо серверу читати JSON у запитах
app.use(express.static(path.join(__dirname, "public"))); // фронтенд із папки public

const SYSTEM_PROMPT = `
Ти — DinnerGenie, дружній та практичний кулінарний помічник.
Твоє завдання — придумувати смачні, корисні й реалістичні страви під запит користувача.

Правила:
1. Суворо заборонено використовувати продукти зі списку "Чого не їм / обмеження" (навіть як приправу, соус або прихований інгредієнт).
2. Враховуй продукти, які вже є вдома, а також мету/зміни в харчуванні (наприклад, більше білка без м'яса, легка вечеря тощо).
3. Якщо користувач не їсть м'ясо і хоче добрати білок — пропонуй джерела білка з дозволеного (яйця, сир, кисломолочний сир, бобові, тофу, горіхи, насіння, гречка, йогурт тощо).
4. Відповідай українською мовою у чіткій і зручній структурі:
  - Назва страви та короткий опис ("вау"-акцент)
  - Час приготування і приблизний БЖУ/білок (якщо актуально для мети)
  - Інгредієнти (що беремо з наявного + що можна докупити за бажанням)
  - Покрокове приготування (коротко й по суті)
  - Коротка порада під ціль користувача
5. Пиши виключно природною українською мовою без англійських слів, транслітерації чи вигаданих слів.
6. Використовуй лише реалістичні кулінарні дії та перевіряй, щоб заборонені продукти не потрапили до рецепту чи порад.
`;

// маршрут для генерації ідеї рецепта
app.post("/api/recipe", async (req, res) => {
  const ingredients = (req.body.ingredients || "").trim();
  const exclusions = (req.body.exclusions || "").trim();
  const goal = (req.body.goal || "").trim();
  const requestText = (req.body.requestText || "").trim();
  const excludeDish = (req.body.excludeDish || "").trim();

  // перевіряємо, щоб користувач хоч щось вказав
  if (!ingredients && !exclusions && !goal && !requestText) {
    return res.status(400).json({
      error: "Вкажіть хоча б продукти, обмеження, мету або що хочете приготувати.",
    });
  }

  // збираємо зрозуміле повідомлення для моделі
  const userMessage = [
    ingredients ? `Продукти в наявності: ${ingredients}` : "Продукти в наявності: не вказано",
    exclusions ? `Чого НЕ їм / обмеження: ${exclusions}` : "Чого НЕ їм / обмеження: немає",
    goal ? `Ціль / зміни в харчуванні: ${goal}` : "Ціль / зміни в харчуванні: смачно й корисно",
    requestText ? `Побажання / запит: ${requestText}` : "Побажання / запит: запропонуй цікаву страву",
    excludeDish ? `Важливо: запропонуй ІНШУ страву, не повторюй "${excludeDish}".` : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userMessage },
        ],
        stream: false,
        options: {
          temperature: 0.35,
          num_predict: 350,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama повернула статус ${response.status}`);
    }

    const data = await response.json();
    res.json({
      recipe: data.message.content,
      model: OLLAMA_MODEL,
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({
      error: "Не вдалося отримати відповідь від AI. Перевір, чи запущена Ollama та завантажена модель.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`DinnerGenie запущено: http://localhost:${PORT}`);
  console.log(`Модель: ${OLLAMA_MODEL}`);
});