import { reportStats } from "../core/analysis.js";
import { operationOrder, operations, recipePresets, runRecipe } from "../core/recipe.js";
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
  presetList: document.querySelector("#preset-list"),
  operationList: document.querySelector(".operation-list"),
  notice: document.querySelector("#notice"),
  runButton: document.querySelector("#run-button"),
  clearRecipeButton: document.querySelector("#clear-recipe-button"),
  sampleButton: document.querySelector("#sample-button"),
  clearButton: document.querySelector("#clear-button"),
  copyButton: document.querySelector("#copy-button"),
};

let recipe = ["reverse-complement"];
let dragState = null;
let dropIndex = null;
let pointerDrag = null;
let suppressNextClick = false;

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

  if (dish.type === "report") {
    const stats = reportStats(dish.value);

    elements.outputTitle.textContent = "Report";
    elements.outputStat1Label.textContent = "Lines";
    elements.outputStat2Label.textContent = "Sections";
    elements.outputStat3Label.textContent = "Chars";
    elements.outputLength.textContent = String(stats.lines);
    elements.outputGc.textContent = String(stats.sections);
    elements.outputAmbiguous.textContent = String(stats.chars);
    return;
  }

  elements.outputTitle.textContent = "DNA";
  elements.outputStat1Label.textContent = "Length";
  elements.outputStat2Label.textContent = "GC";
  elements.outputStat3Label.textContent = "Ambiguous";
  renderDnaStats("output", getSequenceStats(dish.value));
}

function formatType(type) {
  if (type === "dna") {
    return "DNA";
  }

  if (type === "protein") {
    return "Protein";
  }

  return "Report";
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

function getRecipeValidation(nextRecipe) {
  let type = "dna";

  for (let index = 0; index < nextRecipe.length; index += 1) {
    const operation = operations[nextRecipe[index]];

    if (!operation) {
      return {
        valid: false,
        message: `Unknown operation at step ${index + 1}`,
      };
    }

    if (operation.inputType !== type) {
      return {
        valid: false,
        message: `${operation.name} expects ${formatType(operation.inputType)}, but step ${index + 1} receives ${formatType(type)}.`,
      };
    }

    type = operation.outputType;
  }

  return {
    outputType: type,
    valid: true,
  };
}

function getAppendValidation(operationId) {
  return getRecipeValidation([...recipe, operationId]);
}

function commitRecipe(nextRecipe) {
  const validation = getRecipeValidation(nextRecipe);

  if (!validation.valid) {
    showNotice(validation.message);
    return false;
  }

  recipe = nextRecipe;
  renderRecipe();
  run();
  return true;
}

function removeRecipeStep(index) {
  return commitRecipe(recipe.filter((_, stepIndex) => stepIndex !== index));
}

function insertRecipeStep(operationId, index) {
  const nextRecipe = [...recipe];
  nextRecipe.splice(index, 0, operationId);
  return commitRecipe(nextRecipe);
}

function moveRecipeStep(fromIndex, targetIndex) {
  const nextRecipe = [...recipe];
  const [operationId] = nextRecipe.splice(fromIndex, 1);
  const adjustedIndex = targetIndex > fromIndex ? targetIndex - 1 : targetIndex;

  nextRecipe.splice(adjustedIndex, 0, operationId);
  return commitRecipe(nextRecipe);
}

function clearDropTarget() {
  dropIndex = null;
  elements.recipeList.classList.remove("is-drag-over");
  elements.operationList.classList.remove("is-remove-target");
  elements.recipeList.querySelectorAll(".is-drop-before, .is-drop-after").forEach((step) => {
    step.classList.remove("is-drop-before", "is-drop-after");
  });
}

function getDropIndex(event) {
  const step = event.target.closest(".recipe-step");

  if (!step) {
    return recipe.length;
  }

  const index = Number(step.dataset.stepIndex);
  const rect = step.getBoundingClientRect();
  const midpoint = rect.top + rect.height / 2;

  return event.clientY < midpoint ? index : index + 1;
}

function getPointerDropIndex(x, y) {
  const target = document.elementFromPoint(x, y);

  if (!target || !elements.recipeList.contains(target)) {
    return null;
  }

  const step = target.closest(".recipe-step");

  if (!step) {
    return recipe.length;
  }

  const index = Number(step.dataset.stepIndex);
  const rect = step.getBoundingClientRect();
  const midpoint = rect.top + rect.height / 2;

  return y < midpoint ? index : index + 1;
}

function isPointerOverOperationList(x, y) {
  const target = document.elementFromPoint(x, y);
  return Boolean(target && elements.operationList.contains(target));
}

function renderRemoveTarget() {
  clearDropTarget();
  elements.operationList.classList.add("is-remove-target");
}

function renderDropTarget(index) {
  clearDropTarget();
  dropIndex = index;
  elements.recipeList.classList.add("is-drag-over");

  if (recipe.length === 0) {
    return;
  }

  const stepIndex = index >= recipe.length ? recipe.length - 1 : index;
  const step = elements.recipeList.querySelector(`[data-step-index="${stepIndex}"]`);

  if (!step) {
    return;
  }

  step.classList.add(index >= recipe.length ? "is-drop-after" : "is-drop-before");
}

function startPointerDrag(sourceElement, source, event) {
  if (event.button !== 0) {
    return;
  }

  pointerDrag = {
    sourceElement,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
    ...source,
  };
}

function activatePointerDrag() {
  if (!pointerDrag || pointerDrag.active) {
    return;
  }

  pointerDrag.active = true;
  dragState = {
    operationId: pointerDrag.operationId,
    source: pointerDrag.source,
    stepIndex: pointerDrag.stepIndex,
  };
  suppressNextClick = true;
  document.body.classList.add("is-pointer-dragging");
  pointerDrag.sourceElement.classList.add("is-dragging");
}

function finishPointerDrag(event) {
  if (!pointerDrag) {
    return;
  }

  if (pointerDrag.active) {
    const shouldRemove =
      pointerDrag.source === "recipe" && isPointerOverOperationList(event.clientX, event.clientY);
    const targetIndex = shouldRemove ? null : getPointerDropIndex(event.clientX, event.clientY);

    if (shouldRemove) {
      removeRecipeStep(pointerDrag.stepIndex);
    } else if (targetIndex !== null) {
      if (pointerDrag.source === "library") {
        insertRecipeStep(pointerDrag.operationId, targetIndex);
      } else {
        moveRecipeStep(pointerDrag.stepIndex, targetIndex);
      }
    }
  }

  pointerDrag.sourceElement.classList.remove("is-dragging");
  document.body.classList.remove("is-pointer-dragging");
  pointerDrag = null;
  dragState = null;
  clearDropTarget();

  setTimeout(() => {
    suppressNextClick = false;
  }, 0);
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
    step.draggable = true;
    step.dataset.stepIndex = String(index);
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

  for (const choice of elements.operationList.querySelectorAll("[data-operation]")) {
    const canAppend = getAppendValidation(choice.dataset.operation).valid;
    choice.draggable = true;
    choice.classList.toggle("is-append-blocked", !canAppend);
    choice.dataset.appendBlocked = String(!canAppend);
    choice.title = canAppend ? "Add to recipe" : "Drag into a valid position or remove later steps";
  }
}

function operationButton(operation) {
  const button = document.createElement("button");
  button.className = "operation-choice";
  button.type = "button";
  button.dataset.operation = operation.id;
  button.innerHTML = `
    <span class="add-mark">+</span>
    <span>
      <strong>${operation.name}</strong>
      <small>${formatType(operation.inputType)} -> ${formatType(operation.outputType)}</small>
    </span>
  `;
  return button;
}

function renderOperationLibrary() {
  elements.operationList.replaceChildren(
    ...operationOrder.map((operationId) => operationButton(operations[operationId])),
  );
}

function renderPresetList() {
  elements.presetList.replaceChildren(
    ...recipePresets.map((preset, index) => {
      const button = document.createElement("button");
      button.className = "preset-choice";
      button.type = "button";
      button.dataset.presetIndex = String(index);
      button.textContent = preset.name;
      return button;
    }),
  );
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
  commitRecipe([]);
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
elements.presetList.addEventListener("click", (event) => {
  const presetButton = event.target.closest("[data-preset-index]");

  if (!presetButton) {
    return;
  }

  const preset = recipePresets[Number(presetButton.dataset.presetIndex)];
  commitRecipe([...preset.recipe]);
});
elements.operationList.addEventListener("click", (event) => {
  const choice = event.target.closest("[data-operation]");

  if (!choice || suppressNextClick) {
    return;
  }

  if (!getAppendValidation(choice.dataset.operation).valid) {
    showNotice("That operation cannot be appended to the current recipe. Drag it into an earlier valid position, or remove later steps first.");
    return;
  }

  insertRecipeStep(choice.dataset.operation, recipe.length);
});
elements.operationList.addEventListener("dragstart", (event) => {
  const choice = event.target.closest("[data-operation]");

  if (!choice) {
    return;
  }

  dragState = {
    operationId: choice.dataset.operation,
    source: "library",
  };
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("text/plain", choice.dataset.operation);
  choice.classList.add("is-dragging");
});
elements.operationList.addEventListener("pointerdown", (event) => {
  const choice = event.target.closest("[data-operation]");

  if (!choice) {
    return;
  }

  startPointerDrag(
    choice,
    {
      operationId: choice.dataset.operation,
      source: "library",
    },
    event,
  );
});
elements.operationList.addEventListener("dragend", (event) => {
  const choice = event.target.closest("[data-operation]");

  dragState = null;

  if (choice) {
    choice.classList.remove("is-dragging");
  }

  clearDropTarget();
});
elements.recipeList.addEventListener("click", (event) => {
  if (suppressNextClick) {
    return;
  }

  const removeButton = event.target.closest("[data-step-index]");

  if (!removeButton) {
    return;
  }

  removeRecipeStep(Number(removeButton.dataset.stepIndex));
});
elements.recipeList.addEventListener("dragstart", (event) => {
  const step = event.target.closest(".recipe-step");

  if (!step) {
    return;
  }

  dragState = {
    source: "recipe",
    stepIndex: Number(step.dataset.stepIndex),
  };
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", step.dataset.stepIndex);
  step.classList.add("is-dragging");
});
elements.recipeList.addEventListener("pointerdown", (event) => {
  if (event.target.closest("button")) {
    return;
  }

  const step = event.target.closest(".recipe-step");

  if (!step) {
    return;
  }

  startPointerDrag(
    step,
    {
      source: "recipe",
      stepIndex: Number(step.dataset.stepIndex),
    },
    event,
  );
});
elements.recipeList.addEventListener("dragover", (event) => {
  if (!dragState) {
    return;
  }

  event.preventDefault();
  event.dataTransfer.dropEffect = dragState.source === "library" ? "copy" : "move";
  renderDropTarget(getDropIndex(event));
});
elements.recipeList.addEventListener("dragleave", (event) => {
  if (!elements.recipeList.contains(event.relatedTarget)) {
    clearDropTarget();
  }
});
elements.recipeList.addEventListener("drop", (event) => {
  if (!dragState) {
    return;
  }

  event.preventDefault();
  const targetIndex = dropIndex ?? getDropIndex(event);
  const committed =
    dragState.source === "library"
      ? insertRecipeStep(dragState.operationId, targetIndex)
      : moveRecipeStep(dragState.stepIndex, targetIndex);

  if (!committed) {
    clearDropTarget();
  }

  dragState = null;
});
elements.recipeList.addEventListener("dragend", () => {
  dragState = null;
  clearDropTarget();
});
elements.operationList.addEventListener("dragover", (event) => {
  if (dragState?.source !== "recipe") {
    return;
  }

  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  renderRemoveTarget();
});
elements.operationList.addEventListener("dragleave", (event) => {
  if (!elements.operationList.contains(event.relatedTarget)) {
    clearDropTarget();
  }
});
elements.operationList.addEventListener("drop", (event) => {
  if (dragState?.source !== "recipe") {
    return;
  }

  event.preventDefault();
  removeRecipeStep(dragState.stepIndex);
  dragState = null;
  clearDropTarget();
});
document.addEventListener("pointermove", (event) => {
  if (!pointerDrag) {
    return;
  }

  const deltaX = event.clientX - pointerDrag.startX;
  const deltaY = event.clientY - pointerDrag.startY;
  const distance = Math.hypot(deltaX, deltaY);

  if (!pointerDrag.active && distance < 6) {
    return;
  }

  activatePointerDrag();
  if (pointerDrag.source === "recipe" && isPointerOverOperationList(event.clientX, event.clientY)) {
    renderRemoveTarget();
    return;
  }

  const targetIndex = getPointerDropIndex(event.clientX, event.clientY);

  if (targetIndex === null) {
    clearDropTarget();
  } else {
    renderDropTarget(targetIndex);
  }
});
document.addEventListener("pointerup", finishPointerDrag);
document.addEventListener("pointercancel", finishPointerDrag);

elements.input.value = SAMPLE_SEQUENCE;
renderOperationLibrary();
renderPresetList();
renderRecipe();
run();
