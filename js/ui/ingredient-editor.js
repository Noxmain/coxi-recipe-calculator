// @ts-check
// Editor of one ingredient. It opens below the line of the ingredient in the list, or below the
// search field for a new ingredient. The form shows and reads the data. The rules are in
// js/core/ingredient-editing.js. A changed unit asks for the conversion factor inside the form.
// Saving hands the checked ingredient and the factor to the page, which stores it and converts
// the recipes and the stored inventory.
import {
  buildIngredientRecord,
  createIngredientId,
  roundAmount,
  validateIngredientDraft,
} from "../core/ingredient-editing.js";
import { compareText, existingSpelling } from "../core/utils.js";
import { el } from "./dom.js";
import { unitChangeText } from "./unit-dialog.js";

/** @typedef {import("../core/types.js").Ingredient} Ingredient */
/** @typedef {import("../core/ingredient-editing.js").IngredientDraft} IngredientDraft */

/**
 * @typedef {Object} EditorOptions
 * @property {(ingredient: Ingredient, factor: number | null) => void} onSave Receives the checked
 *   ingredient and the factor of a unit change, or null. The page stores both.
 * @property {(id: string) => void} onDiscard Asks the page to discard or delete the saved version.
 */

/**
 * @typedef {Object} OpenOptions
 * @property {Ingredient | null} ingredient Null for a new ingredient.
 * @property {Ingredient[]} ingredients All ingredients that exist now.
 * @property {string[]} usingRecipeNames Names of the recipes that use the ingredient.
 * @property {string | null} discardLabel Tooltip and label of the discard button, or null to hide it.
 */

/**
 * @typedef {Object} CheckedIngredient
 * @property {Ingredient} ingredient
 * @property {number | null} factor
 */

/**
 * Connects the ingredient editor in ingredients/index.html.
 * @param {EditorOptions} options
 * @returns {{
 *   open: (options: OpenOptions) => void,
 *   showErrors: (messages: string[]) => void,
 *   markSaved: () => void,
 *   hasUnsavedChanges: () => boolean
 * }}
 */
export function createIngredientEditor({ onSave, onDiscard }) {
  const nameInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-name"));
  const unitInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-unit"));
  const categoryInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-category"));
  const sizeInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-package-size"));
  const priceInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-package-price"));
  const shopInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-shop"));
  const unitChange = /** @type {HTMLElement} */ (document.querySelector("#unit-change"));
  const oldUnitText = /** @type {HTMLElement} */ (document.querySelector("#unit-old"));
  const newUnitText = /** @type {HTMLElement} */ (document.querySelector("#unit-new"));
  const oldAmountInput = /** @type {HTMLInputElement} */ (document.querySelector("#unit-old-amount"));
  const newAmountInput = /** @type {HTMLInputElement} */ (document.querySelector("#unit-new-amount"));
  const affectedText = /** @type {HTMLElement} */ (document.querySelector("#unit-affected"));
  const errorsBox = /** @type {HTMLElement} */ (document.querySelector("#editor-errors"));
  const saveButton = /** @type {HTMLButtonElement} */ (document.querySelector("#save-ingredient"));
  const discardButton = /** @type {HTMLButtonElement} */ (document.querySelector("#discard-ingredient"));

  /** The ingredient as it is saved now. Null for a new ingredient. */
  let stored = /** @type {Ingredient | null} */ (null);
  /** All ingredients that exist now. */
  let known = /** @type {Ingredient[]} */ ([]);
  /** @type {string[]} */
  let usingNames = [];
  /** The form content when the ingredient was opened or saved. */
  let savedState = "";

  saveButton.addEventListener("click", save);
  discardButton.addEventListener("click", () => {
    if (stored !== null) onDiscard(stored.id);
  });
  unitInput.addEventListener("input", updateUnitChange);
  oldAmountInput.addEventListener("input", updateUnitChange);
  newAmountInput.addEventListener("input", updateUnitChange);

  /**
   * Fills the form with the given ingredient, or with an empty form for a new one.
   * @param {OpenOptions} options
   */
  function open({ ingredient, ingredients, usingRecipeNames, discardLabel }) {
    stored = ingredient;
    known = [...ingredients];
    usingNames = usingRecipeNames;

    nameInput.value = ingredient?.name ?? "";
    unitInput.value = ingredient?.unit ?? "";
    categoryInput.value = ingredient?.category ?? "";
    sizeInput.value = ingredient?.packageSize === undefined ? "" : String(ingredient.packageSize);
    priceInput.value = ingredient?.packagePrice === undefined ? "" : String(ingredient.packagePrice);
    shopInput.value = ingredient?.whereToBuy ?? "";
    oldAmountInput.value = "1";
    newAmountInput.value = "1";

    fillSuggestions();
    // The discard button is an icon only. Its label is kept in the tooltip and for screen readers.
    discardButton.hidden = discardLabel === null;
    discardButton.title = discardLabel ?? "";
    discardButton.setAttribute("aria-label", discardLabel ?? "");
    showErrors([]);
    updateUnitChange();
    markSaved();
  }

  /** Remembers the current form content as saved. */
  function markSaved() {
    savedState = snapshot();
  }

  /** @returns {string} The visible form content as text. Equal texts mean nothing was changed. */
  function snapshot() {
    return JSON.stringify([
      nameInput.value,
      unitInput.value,
      categoryInput.value,
      sizeInput.value,
      priceInput.value,
      shopInput.value,
    ]);
  }

  /** Fills the suggestions of the fields with the saved values. */
  function fillSuggestions() {
    fillList("unit-options", known.map((item) => item.unit));
    fillList("category-options", known.flatMap((item) => (item.category ? [item.category] : [])));
    fillList("shop-options", known.flatMap((item) => (item.whereToBuy ? [item.whereToBuy] : [])));
  }

  /** @returns {boolean} True when an existing ingredient gets another unit. */
  function unitChanged() {
    const unit = unitInput.value.trim();
    return stored !== null && unit !== "" && unit !== stored.unit;
  }

  /** Shows the conversion panel as soon as the unit differs from the saved unit. */
  function updateUnitChange() {
    const changed = unitChanged();
    unitChange.hidden = !changed;
    if (!changed || stored === null) return;

    oldUnitText.textContent = stored.unit;
    newUnitText.textContent = unitInput.value.trim();
    const factor = factorFrom(oldAmountInput, newAmountInput);
    affectedText.textContent =
      factor === null ? "Both amounts must be greater than 0." : unitChangeText(factor, usingNames);
  }

  /**
   * Checks the form and builds the ingredient. Shows the problems and returns null if something
   * is wrong. The package size is converted with the unit only if it was not changed here.
   * @returns {CheckedIngredient | null}
   */
  function check() {
    const name = nameInput.value.trim();
    const categories = known.flatMap((item) => (item.category ? [item.category] : []));
    const shops = known.flatMap((item) => (item.whereToBuy ? [item.whereToBuy] : []));

    /** @type {IngredientDraft} */
    const draft = {
      id: stored ? stored.id : createIngredientId(name, new Set(known.map((item) => item.id))),
      name,
      unit: unitInput.value.trim(),
      // A category or shop that differs only in case or spaces from an existing one
      // takes the spelling that is already in use.
      category: existingSpelling(categoryInput.value, categories),
      packageSize: optionalNumber(sizeInput),
      packagePrice: optionalNumber(priceInput),
      whereToBuy: existingSpelling(shopInput.value, shops),
    };
    const errors = validateIngredientDraft(draft, null, known);

    /** @type {number | null} */
    let factor = null;
    if (unitChanged()) {
      factor = factorFrom(oldAmountInput, newAmountInput);
      if (factor === null) {
        errors.push("Both amounts of the unit change must be greater than 0.");
      }
    }
    if (
      factor !== null &&
      stored !== null &&
      draft.packageSize !== undefined &&
      draft.packageSize === stored.packageSize
    ) {
      draft.packageSize = roundAmount(draft.packageSize * factor);
    }

    showErrors(errors);
    if (errors.length > 0) return null;
    return { ingredient: buildIngredientRecord(draft), factor };
  }

  /** Checks the form and hands the ingredient to the page. */
  function save() {
    const result = check();
    if (result) onSave(result.ingredient, result.factor);
  }

  /** @param {string[]} messages */
  function showErrors(messages) {
    errorsBox.replaceChildren(...messages.map((message) => el("li", "", message)));
  }

  return {
    open,
    showErrors,
    markSaved,
    hasUnsavedChanges: () => snapshot() !== savedState,
  };
}

/**
 * Factor from "oldAmount old unit = newAmount new unit".
 * @param {HTMLInputElement} oldInput
 * @param {HTMLInputElement} newInput
 * @returns {number | null} Null if an amount is not greater than 0.
 */
function factorFrom(oldInput, newInput) {
  const oldValue = Number(oldInput.value);
  const newValue = Number(newInput.value);
  if (!(oldValue > 0) || !(newValue > 0)) return null;
  return newValue / oldValue;
}

/**
 * Fills a datalist with the sorted, distinct values.
 * @param {string} id Id of the datalist.
 * @param {string[]} values
 */
function fillList(id, values) {
  const list = /** @type {HTMLDataListElement} */ (document.querySelector(`#${id}`));
  list.replaceChildren(
    ...[...new Set(values)].sort(compareText).map((value) => {
      const option = document.createElement("option");
      option.value = value;
      return option;
    }),
  );
}

/**
 * @param {HTMLInputElement} input
 * @returns {number | undefined} The number, or undefined for an empty field.
 */
function optionalNumber(input) {
  const text = input.value.trim();
  return text === "" ? undefined : Number(text);
}
