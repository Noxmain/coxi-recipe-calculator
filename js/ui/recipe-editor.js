// @ts-check
// Form for one recipe: name, type, servings, portion weight, ingredients and working steps.
// The form shows and reads the data. The rules are in js/core/recipe-editing.js. The page
// decides what happens with a checked recipe: it stores it, closes the form or exports it.
// Ingredients that do not exist yet are listed above the save button.
import {
  buildRecipeFile,
  comparableName,
  createUniqueId,
  findIngredientByName,
  resolveNewIngredients,
  scaleFactorForChange,
  validateRecipeDraft,
} from "../core/recipe-editing.js";
import { compareText, indexById } from "../core/utils.js";
import { el } from "./dom.js";
import { createIcon } from "./icon.js";

/** @typedef {import("../core/types.js").Ingredient} Ingredient */
/** @typedef {import("../core/types.js").Recipe} Recipe */
/** @typedef {import("../core/recipe-editing.js").DraftIngredient} DraftIngredient */
/** @typedef {import("../core/recipe-editing.js").RecipeDraft} RecipeDraft */

/**
 * @typedef {Object} EditorOptions
 * @property {(recipe: Recipe, created: Ingredient[]) => void} onSave Receives the checked
 *   recipe and the ingredients that it creates. The page stores both.
 * @property {(id: string) => void} onDiscard Asks the page to discard or delete the saved
 *   version of the recipe.
 */

/**
 * @typedef {Object} OpenOptions
 * @property {Recipe | null} recipe Null for a new recipe.
 * @property {Ingredient[]} ingredients All ingredients that exist now.
 * @property {Set<string> | null} takenIds Ids a new recipe must not use. Null when editing.
 * @property {string | null} discardLabel Tooltip and label of the discard button, or null to hide it.
 */

/**
 * @typedef {Object} CheckedRecipe
 * @property {Recipe} recipe The recipe file, with an id for every row.
 * @property {Ingredient[]} created Ingredients that the recipe creates.
 */

/**
 * Connects the recipe form in recipes/index.html.
 * @param {EditorOptions} options
 * @returns {{
 *   open: (options: OpenOptions) => void,
 *   check: () => CheckedRecipe | null,
 *   markSaved: () => void,
 *   hasUnsavedChanges: () => boolean
 * }} check() validates the form and gives the recipe its id. markSaved() remembers the
 *   current form content as saved, after the page has stored it.
 */
export function createRecipeEditor({ onSave, onDiscard }) {
  const nameInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-name"));
  const typeSelect = /** @type {HTMLSelectElement} */ (document.querySelector("#recipe-type"));
  const servingsInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-servings"));
  const portionInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-portion-weight"));
  const scaleButton = /** @type {HTMLButtonElement} */ (document.querySelector("#scale-button"));
  const ingredientsBox = /** @type {HTMLElement} */ (document.querySelector("#editor-ingredients"));
  const stepsInput = /** @type {HTMLTextAreaElement} */ (document.querySelector("#editor-steps"));
  const unitOptions = /** @type {HTMLDataListElement} */ (document.querySelector("#recipe-unit-options"));
  const newIngredientNote = /** @type {HTMLElement} */ (document.querySelector("#new-ingredient-note"));
  const errorsBox = /** @type {HTMLElement} */ (document.querySelector("#editor-errors"));
  const saveButton = /** @type {HTMLButtonElement} */ (document.querySelector("#save-recipe"));
  const discardButton = /** @type {HTMLButtonElement} */ (document.querySelector("#discard-recipe"));
  const addButton = /** @type {HTMLButtonElement} */ (document.querySelector("#add-ingredient"));

  /** Ingredients that exist. Set by open(). */
  let known = /** @type {Ingredient[]} */ ([]);
  /** Id of the recipe. Null for a new recipe until its first check. */
  let currentId = /** @type {string | null} */ (null);
  /** @type {Set<string> | null} */
  let takenIds = null;
  /**
   * Servings and portion weight the amounts in the form belong to. The scale button
   * appears when the form differs from this and disappears after scaling.
   * @type {{ servings: number, portionWeight: number | undefined }}
   */
  let base = { servings: 1, portionWeight: undefined };
  /** The form content (without the id) when the recipe was opened or saved. */
  let savedState = "";

  addButton.addEventListener("click", () => {
    addIngredientRow(null).focus();
  });
  servingsInput.addEventListener("input", updateScaleButton);
  portionInput.addEventListener("input", updateScaleButton);
  scaleButton.addEventListener("click", scaleToNewValues);
  saveButton.addEventListener("click", save);
  discardButton.addEventListener("click", () => {
    if (currentId !== null) onDiscard(currentId);
  });

  /**
   * Fills the form with the given recipe, or with an empty form for a new recipe.
   * @param {OpenOptions} options
   */
  function open({ recipe, ingredients, takenIds: taken, discardLabel }) {
    known = [...ingredients];
    takenIds = taken;
    currentId = recipe ? recipe.id : null;
    nameInput.value = recipe ? recipe.name : "";
    typeSelect.value = recipe ? recipe.type : "main";
    servingsInput.value = String(recipe?.servings ?? 1);
    portionInput.value = recipe?.portionWeight === undefined ? "" : String(recipe.portionWeight);
    base = { servings: recipe?.servings ?? 1, portionWeight: recipe?.portionWeight };
    fillUnitOptions();

    ingredientsBox.replaceChildren();
    for (const entry of recipe?.ingredients ?? []) {
      addIngredientRow(entry);
    }
    if (ingredientsBox.children.length === 0) {
      addIngredientRow(null);
    }

    stepsInput.value = recipe?.steps ?? "";

    // The discard button is an icon only. Its label is kept in the tooltip and for screen readers.
    discardButton.hidden = discardLabel === null;
    discardButton.title = discardLabel ?? "";
    discardButton.setAttribute("aria-label", discardLabel ?? "");
    showErrors([]);
    updateScaleButton();
    updateNewIngredientNote();
    markSaved();
  }

  /** Remembers the current form content as saved. */
  function markSaved() {
    savedState = snapshot();
  }

  /** Fills the unit suggestions with the units of all known ingredients. */
  function fillUnitOptions() {
    const units = [...new Set(known.map((ingredient) => ingredient.unit))].sort(compareText);
    unitOptions.replaceChildren(
      ...units.map((unit) => {
        const option = document.createElement("option");
        option.value = unit;
        return option;
      }),
    );
  }

  /** @returns {{ servings: number, portionWeight: number | undefined }} The values as typed now. */
  function currentScaleValues() {
    const weightText = portionInput.value.trim();
    return {
      servings: Number(servingsInput.value),
      portionWeight: weightText === "" ? undefined : Number(weightText),
    };
  }

  /** Shows the scale button when servings or portion weight differ from the base and a scaling makes sense. */
  function updateScaleButton() {
    const next = currentScaleValues();
    const changed = next.servings !== base.servings || next.portionWeight !== base.portionWeight;
    const factor = scaleFactorForChange(base, next);
    scaleButton.hidden = !changed || !Number.isFinite(factor) || !(factor > 0) || factor === 1;
  }

  /** Scales all amounts live. Nothing is saved, and the new values become the base. */
  function scaleToNewValues() {
    const next = currentScaleValues();
    scaleAmounts(scaleFactorForChange(base, next));
    base = next;
    updateScaleButton();
  }

  /** @param {number} factor */
  function scaleAmounts(factor) {
    for (const input of amountInputs()) {
      const value = Number(input.value);
      if (value > 0) {
        // toPrecision removes floating point noise such as 0.30000000000000004.
        input.value = String(Number((value * factor).toPrecision(12)));
      }
    }
  }

  /** @returns {HTMLInputElement[]} */
  function amountInputs() {
    return /** @type {HTMLInputElement[]} */ ([...ingredientsBox.querySelectorAll(".row-portions-input")]);
  }

  /**
   * Adds one ingredient row: a search field, an amount and the unit. The unit is shown as text
   * for a known ingredient and as a text field for every other row.
   * @param {{ ingredientId: string, amount: number } | null} entry
   * @returns {HTMLInputElement} The search field of the new row.
   */
  function addIngredientRow(entry) {
    const search = el("input", "row-recipe");
    search.type = "text";
    search.placeholder = "Search ingredient…";
    search.autocomplete = "off";
    search.setAttribute("aria-label", "Ingredient");
    const options = el("ul", "row-options");
    options.hidden = true;
    const field = el("div", "row-recipe-field", search, options);

    const amount = el("input", "row-portions-input");
    amount.type = "number";
    amount.min = "0";
    amount.step = "any";
    amount.setAttribute("aria-label", "Amount");
    const amountLabel = el("label", "row-portions", amount);

    const unitText = el("span", "form-unit muted");
    const unitInput = el("input", "form-unit-input");
    unitInput.type = "text";
    unitInput.placeholder = "Unit";
    unitInput.setAttribute("list", "recipe-unit-options");
    unitInput.setAttribute("aria-label", "Unit");

    const remove = el("button", "row-delete", createIcon("close"));
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove ingredient");

    const item = el("li", "row form-row", field, amountLabel, unitText, unitInput, remove);

    /** Shows the unit as text for a known ingredient, and as a text field for every other row. */
    function showUnit() {
      const isKnown = Boolean(item.dataset.ingredientId);
      unitText.hidden = !isKnown;
      unitInput.hidden = isKnown;
    }

    /** @param {Ingredient} ingredient */
    function choose(ingredient) {
      item.dataset.ingredientId = ingredient.id;
      search.value = ingredient.name;
      unitText.textContent = ingredient.unit;
      options.hidden = true;
      showUnit();
      // Setting the value does not fire an input event, so the note is updated here.
      updateNewIngredientNote();
    }

    function showOptions() {
      // A chosen ingredient shows the full list, so another one can be picked.
      const typed = item.dataset.ingredientId ? "" : comparableName(search.value);
      const matches = [...known]
        .sort((a, b) => compareText(a.name, b.name))
        .filter((ingredient) => comparableName(ingredient.name).includes(typed));
      options.replaceChildren(
        ...matches.map((ingredient) => {
          const option = el("li", "option", ingredient.name);
          // mousedown keeps the focus in the search field until the choice is made.
          option.addEventListener("mousedown", (event) => {
            event.preventDefault();
            choose(ingredient);
          });
          return option;
        }),
      );
      options.hidden = matches.length === 0;
    }

    search.addEventListener("input", () => {
      const match = findIngredientByName(known, search.value);
      if (match) {
        item.dataset.ingredientId = match.id;
        unitText.textContent = match.unit;
      } else {
        delete item.dataset.ingredientId;
        unitText.textContent = "";
      }
      showUnit();
      showOptions();
      updateNewIngredientNote();
    });
    search.addEventListener("focus", showOptions);
    search.addEventListener("click", showOptions);
    search.addEventListener("keydown", (event) => {
      if (event.key === "Escape") options.hidden = true;
    });
    item.addEventListener("focusout", (event) => {
      if (!item.contains(/** @type {Node | null} */ (event.relatedTarget))) {
        options.hidden = true;
      }
    });
    unitInput.addEventListener("input", updateNewIngredientNote);
    remove.addEventListener("click", () => {
      item.remove();
      updateNewIngredientNote();
    });

    if (entry) {
      const ingredient = known.find((candidate) => candidate.id === entry.ingredientId);
      if (ingredient) choose(ingredient);
      amount.value = String(entry.amount);
    }
    showUnit();

    ingredientsBox.append(item);
    return search;
  }

  /**
   * Reads the content of the form, not checked yet. A row that is completely empty is left
   * out without a message. A row with a name that matches no ingredient is a new ingredient
   * with the typed name and unit. A row with an amount or unit but no name is passed on, so
   * validation reports it.
   * @returns {RecipeDraft}
   */
  function readDraft() {
    /** @type {DraftIngredient[]} */
    const entries = [];
    for (const child of [...ingredientsBox.children]) {
      const item = /** @type {HTMLElement} */ (child);
      const typed = /** @type {HTMLInputElement} */ (item.querySelector(".row-recipe")).value.trim();
      const unit = /** @type {HTMLInputElement} */ (item.querySelector(".form-unit-input")).value.trim();
      const amountText = /** @type {HTMLInputElement} */ (item.querySelector(".row-portions-input")).value.trim();
      const amount = Number(amountText);

      if (typed === "" && unit === "" && amountText === "") continue;
      if (typed === "") {
        entries.push({ ingredientId: "", amount });
        continue;
      }

      const ingredientId = item.dataset.ingredientId ?? findIngredientByName(known, typed)?.id;
      if (ingredientId) {
        entries.push({ ingredientId, amount });
      } else {
        entries.push({ ingredientId: "", amount, newIngredient: { name: typed, unit } });
      }
    }

    const { servings, portionWeight } = currentScaleValues();

    return {
      id: currentId ?? "",
      name: nameInput.value.trim(),
      type: /** @type {RecipeDraft["type"]} */ (typeSelect.value),
      servings,
      portionWeight,
      ingredients: entries,
      steps: stepsInput.value,
    };
  }

  /**
   * The form content without the id, as text. Two equal texts mean that nothing was changed.
   * @returns {string}
   */
  function snapshot() {
    const { id, ...content } = readDraft();
    return JSON.stringify(content);
  }

  /**
   * Lists the ingredients that the recipe creates, above the save button. Names that differ
   * only in case or spaces are listed once.
   */
  function updateNewIngredientNote() {
    /** @type {Map<string, string>} */
    const names = new Map();
    for (const entry of readDraft().ingredients) {
      if (entry.newIngredient) {
        const key = comparableName(entry.newIngredient.name);
        if (!names.has(key)) names.set(key, entry.newIngredient.name);
      }
    }
    newIngredientNote.hidden = names.size === 0;
    newIngredientNote.textContent = `New ingredients: ${[...names.values()].join(", ")}. Created locally when saved.`;
  }

  /**
   * Checks the form and gives the recipe its id. Shows the problems and returns null if
   * something is wrong.
   * @returns {CheckedRecipe | null}
   */
  function check() {
    const draft = readDraft();
    // The id is fixed by the first save, so later name changes keep it.
    draft.id = currentId ?? createUniqueId(draft.name, takenIds ?? new Set());
    const errors = validateRecipeDraft(draft, indexById(known), takenIds);
    showErrors(errors);
    if (errors.length > 0) return null;

    const resolved = resolveNewIngredients(draft, known);
    currentId = draft.id;
    // The id is fixed now. Later checks must not count it as a new, taken id.
    takenIds = null;
    return { recipe: buildRecipeFile(resolved.draft), created: resolved.created };
  }

  /** Checks the form and hands the recipe to the page. */
  function save() {
    const result = check();
    if (result) onSave(result.recipe, result.created);
  }

  /** @param {string[]} messages */
  function showErrors(messages) {
    errorsBox.replaceChildren(...messages.map((message) => el("li", "", message)));
  }

  return {
    open,
    check,
    markSaved,
    hasUnsavedChanges: () => snapshot() !== savedState,
  };
}
