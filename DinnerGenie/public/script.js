const form = document.getElementById("recipe-form");
const ingredientsInput = document.getElementById("ingredients");
const exclusionsInput = document.getElementById("exclusions");
const goalInput = document.getElementById("goal");
const requestInput = document.getElementById("requestText");
const submitBtn = document.getElementById("submit-btn");
const outputBox = document.getElementById("output");
const actionsBox = document.getElementById("actions");
const anotherBtn = document.getElementById("another-btn");
const saveBtn = document.getElementById("save-btn");
const favoritesBtn = document.getElementById("favorites-btn");
const favoritesList = document.getElementById("favorites-list");

let lastRecipe = "";
let favorites = JSON.parse(localStorage.getItem("favorites") || "[]");
const getTitle = (t) => t.split("\n")[0]?.replace(/[#*]/g, "").trim() || "Страва";

function renderFavorites() {
  localStorage.setItem("favorites", JSON.stringify(favorites));
  favoritesBtn.textContent = `Збережені страви (${favorites.length})`;
  favoritesList.innerHTML = favorites.length
    ? favorites.map((item, i) => `<div class="favorite-card"><h4>${item.title}</h4><pre>${item.text}</pre><button type="button" data-index="${i}">Видалити</button></div>`).join("")
    : "<p>Поки що порожньо.</p>";
}

async function loadRecipe(excludeDish = "") {
  const payload = {
    ingredients: ingredientsInput.value.trim(),
    exclusions: exclusionsInput.value.trim(),
    goal: goalInput.value.trim(),
    requestText: requestInput.value.trim(),
    excludeDish,
  };
  if (!payload.ingredients && !payload.exclusions && !payload.goal && !payload.requestText) {
    outputBox.className = "output error";
    outputBox.textContent = "Заповни хоча б одне поле.";
    return;
  }
  submitBtn.disabled = anotherBtn.disabled = true;
  actionsBox.hidden = true;
  outputBox.className = "output";
  outputBox.textContent = "DinnerGenie думає...";
  try {
    const res = await fetch("/api/recipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Помилка сервера.");
    lastRecipe = data.recipe.trim();
    outputBox.textContent = lastRecipe;
    saveBtn.textContent = "Зберегти в обране";
    actionsBox.hidden = false;
  } catch (err) {
    outputBox.className = "output error";
    outputBox.textContent = err.message;
  } finally {
    submitBtn.disabled = anotherBtn.disabled = false;
  }
}

form.addEventListener("submit", (e) => { e.preventDefault(); loadRecipe(); });
anotherBtn.addEventListener("click", () => loadRecipe(getTitle(lastRecipe)));
saveBtn.addEventListener("click", () => {
  if (!lastRecipe) return;
  favorites.unshift({ title: getTitle(lastRecipe), text: lastRecipe });
  saveBtn.textContent = "Збережено ✓";
  renderFavorites();
});
favoritesBtn.addEventListener("click", () => { favoritesList.hidden = !favoritesList.hidden; });
favoritesList.addEventListener("click", (e) => {
  if (e.target.tagName !== "BUTTON") return;
  favorites.splice(Number(e.target.dataset.index), 1);
  renderFavorites();
});

renderFavorites();