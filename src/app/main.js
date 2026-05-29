import { operations, runRecipe } from "../core/recipe.js";
import { getProteinStats, getSequenceStats, normalizeDna } from "../core/sequence.js";

const SAMPLE_SEQUENCE = `>insert_alpha
ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG`;

const elements = {
  input: document.querySelector("#sequence-input"),
  output: document.querySelector("#sequence-output"),
  inputLength: document.querySelector("#input-length"),
  inputGc: document.querySelector("#input-gc"),
  inputAmbiguous: document.querySelector("#input-ambiguous"),
  outputLength: document.querySelector("#output-length"),
  outputGc: document.querySelector("#output-gc"),
  outputAmbiguous: document.querySelector("#output-ambiguous"),
  outputTitle: document.querySelector("#output-title"),
  outputStat1Label: document.querySelector("#output-stat-1-label"),
  outputStat2Label: document.querySelector("#output-stat-2-label"),
  outputStat3Label: document.querySelector("#output-stat-3-label"),
  runState: document.querySelector("#run-state"),
  recipeList: document.querySelector("#recipe-list"),
  notice: document.querySelector("#notice"),
  runButton: document.querySelector("#run-button"),
  clearRecipeButton: document.querySelector("#clear-recipe-button"),
  sampleButton: document.querySelector("#sample-button"),
  clearButton: document.querySelector("#clear-button"),
  copyButton: document.querySelector("#copy-button"),
  operationChoices: document.querySelectorAll("[data-operation]"),
};

let recipe = ["reverse-complement"];

function renderDnaStats(prefix, stats) {
  elements[`${prefix}Length`].textContent = `${stats.length} bp`;
  elements[`${prefix}Gc`].textContent = `${stats.gcPercent.toFixed(1)}%`;
  elements[`${prefix}Ambiguous`].textContent = String(stats.ambiguousCount);
}

function renderProteinStats(stats) {
  elements.outputStat1Label.textContent = "Length";
  elements.outputStat2Label.textContent = "Stops";
  elements.outputStat3Label.textContent = "Unknown";
  elements.outputLength.textContent = `${stats.length} aa`;
  elements.outputGc.textContent = String(stats.stopCount);
  elements.outputAmbiguous.textContent = String(stats.unknownCount);
}

function renderOutputStats(dish) {
  if (dish.type === "protein") {
    elements.outputTitle.textContent = "Protein";
    renderProteinStats(getProteinStats(dish.value));
    return;
  }

  elements.outputTitle.textContent = "DNA";
  elements.outputStat1Label.textContent = "Length";
  elements.outputStat2Label.textContent = "GC";
  elements.outputStat3Label.textContent = "Ambiguous";
  renderDnaStats("output", getSequenceStats(dish.value));
}

function formatType(type) {
  return type === "dna" ? "DNA" : "Protein";
}

function showNotice(message) {
  elements.notice.hidden = false;
  elements.notice.textContent = message;
}

function hideNotice() {
  elements.notice.hidden = true;
  elements.notice.textContent = "";
}

function renderInvalidNotice(invalid) {
  if (invalid.length === 0) {
    hideNotice();
    return;
  }

  const distinct = Array.from(new Set(invalid)).slice(0, 8).join(" ");
  showNotice(`Ignored ${invalid.length} unsupported character${invalid.length === 1 ? "" : "s"}: ${distinct}`);
}

function getRecipeOutputType() {
  let type = "dna";

  for (const operationId of recipe) {
    const operation = operations[operationId];

    if (!operation || operation.inputType !== type) {
      return null;
    }

    type = operation.outputType;
  }

  return type;
}

function renderRecipe() {
  elements.recipeList.replaceChildren();

  if (recipe.length === 0) {
    const emptyStep = document.createElement("li");
    emptyStep.className = "recipe-empty";
    emptyStep.textContent = "No steps";
    elements.recipeList.append(emptyStep);
  }

  recipe.forEach((operationId, index) => {
    const operation = operations[operationId];
    const step = document.createElement("li");
    step.className = "recipe-step";
    step.innerHTML = `
      <span class="step-number">${index + 1}</span>
      <div class="step-body">
        <strong>${operation.name}</strong>
        <span>${formatType(operation.inputType)} -> ${formatType(operation.outputType)}</span>
      </div>
      <button class="step-remove" type="button" data-step-index="${index}" aria-label="Remove ${operation.name}">x</button>
    `;
    elements.recipeList.append(step);
  });

  const outputType = getRecipeOutputType();

  for (const choice of elements.operationChoices) {
    const operation = operations[choice.dataset.operation];
    const canAppend = outputType === operation.inputType;
    choice.disabled = !canAppend;
    choice.classList.toggle("is-disabled", !canAppend);
  }
}

function run() {
  const normalized = normalizeDna(elements.input.value);
  renderDnaStats("input", normalized.stats);

  try {
    const recipeResult = runRecipe(elements.input.value, recipe);
    const dish =
      recipe.length === 0
        ? { type: "dna", value: normalized.sequence }
        : recipeResult.dish;

    elements.output.value = dish.value;
    renderOutputStats(dish);
    renderInvalidNotice(normalized.invalid);

    const status = normalized.stats.length > 0 ? "Complete" : "Ready";
    elements.runState.textContent = status;
  } catch (error) {
    elements.output.value = "";
    renderOutputStats({ type: "dna", value: "" });
    elements.runState.textContent = "Error";
    showNotice(error.message);
  }
}

async function copyOutput() {
  if (!elements.output.value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(elements.output.value);
    elements.runState.textContent = "Copied";
  } catch {
    elements.output.select();
    document.execCommand("copy");
    elements.runState.textContent = "Copied";
  }
}

elements.input.addEventListener("input", run);
elements.runButton.addEventListener("click", run);
elements.clearRecipeButton.addEventListener("click", () => {
  recipe = [];
  renderRecipe();
  run();
});
elements.sampleButton.addEventListener("click", () => {
  elements.input.value = SAMPLE_SEQUENCE;
  run();
});
elements.clearButton.addEventListener("click", () => {
  elements.input.value = "";
  run();
  elements.input.focus();
});
elements.copyButton.addEventListener("click", copyOutput);
for (const choice of elements.operationChoices) {
  choice.addEventListener("click", () => {
    if (choice.disabled) {
      return;
    }

    recipe = [...recipe, choice.dataset.operation];
    renderRecipe();
    run();
  });
}
elements.recipeList.addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-step-index]");

  if (!removeButton) {
    return;
  }

  recipe = recipe.filter((_, index) => index !== Number(removeButton.dataset.stepIndex));
  renderRecipe();
  run();
});

elements.input.value = SAMPLE_SEQUENCE;
renderRecipe();
run();
