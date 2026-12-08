// @ts-check
// Dialog that asks for the conversion factors when the unit of an ingredient changes. The
// ingredient page uses it when it saves a changed unit and when it imports an ingredient list
// with other units. The factor is "amount in the new unit / amount in the old unit", e.g.
// 1 clove = 3 g gives 3. The page applies the factor to recipes, package sizes and the stored
// inventory.
import { el } from "./dom.js";

/**
 * @typedef {Object} UnitChange
 * @property {string} name
 * @property {string} oldUnit
 * @property {string} newUnit
 * @property {string[]} usingNames Names of the recipes that use the ingredient.
 */

/**
 * Text under a unit conversion. With factor 1 the amounts stay the same.
 * @param {number} factor
 * @param {string[]} recipeNames
 * @returns {string}
 */
export function unitChangeText(factor, recipeNames) {
  if (factor === 1) {
    return "The unit changes, the amounts stay the same.";
  }
  const recipes =
    recipeNames.length === 0
      ? "No recipe uses this ingredient."
      : `This also changes the amounts in ${recipeNames.length} recipe(s): ${recipeNames.join(", ")}.`;
  return `${recipes} Inventory amounts change too.`;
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
 * Asks how the units convert. Resolves with one factor per change, in the same order, or with
 * null if the user cancels or closes the dialog.
 * @param {UnitChange[]} changes
 * @returns {Promise<number[] | null>}
 */
export function askUnitConversions(changes) {
  const dialog = /** @type {HTMLDialogElement} */ (document.querySelector("#unit-dialog"));
  const body = /** @type {HTMLElement} */ (document.querySelector("#unit-dialog-body"));
  const errorsBox = /** @type {HTMLElement} */ (document.querySelector("#unit-dialog-errors"));
  const applyButton = /** @type {HTMLButtonElement} */ (document.querySelector("#unit-dialog-apply"));
  const cancelButton = /** @type {HTMLButtonElement} */ (document.querySelector("#unit-dialog-cancel"));

  const items = changes.map((change) => {
    const { line, oldInput, newInput } = conversionLine(change.oldUnit, change.newUnit);
    const affected = el("p", "muted", "");
    const block = el(
      "div",
      "unit-change",
      el("p", "", `${change.name}: the unit changes.`),
      line,
      affected,
    );

    const refresh = () => {
      const factor = factorFrom(oldInput, newInput);
      affected.textContent =
        factor === null ? "Both amounts must be greater than 0." : unitChangeText(factor, change.usingNames);
    };
    oldInput.addEventListener("input", refresh);
    newInput.addEventListener("input", refresh);
    refresh();
    return { block, oldInput, newInput };
  });

  body.replaceChildren(...items.map((item) => item.block));
  errorsBox.replaceChildren();
  dialog.showModal();

  return new Promise((resolve) => {
    applyButton.onclick = () => {
      const factors = items.map((item) => factorFrom(item.oldInput, item.newInput));
      if (factors.some((factor) => factor === null)) {
        errorsBox.replaceChildren(el("li", "", "Both amounts of every unit change must be greater than 0."));
        return;
      }
      dialog.close();
      resolve(/** @type {number[]} */ (factors));
    };
    cancelButton.onclick = () => {
      dialog.close();
      resolve(null);
    };
    // Escape closes the dialog without a choice, which cancels the change.
    dialog.oncancel = () => resolve(null);
  });
}

/**
 * Creates the amount fields of a conversion, "[1] old = [1] new", both starting at 1.
 * @param {string} oldUnit
 * @param {string} newUnit
 * @returns {{ line: HTMLElement, oldInput: HTMLInputElement, newInput: HTMLInputElement }}
 */
function conversionLine(oldUnit, newUnit) {
  const oldInput = numberInput(`Amount in ${oldUnit}`);
  const newInput = numberInput(`Amount in ${newUnit}`);
  const line = el("p", "unit-conversion", oldInput, ` ${oldUnit} = `, newInput, ` ${newUnit}`);
  return { line, oldInput, newInput };
}

/**
 * @param {string} label
 * @returns {HTMLInputElement}
 */
function numberInput(label) {
  const input = el("input");
  input.type = "number";
  input.min = "0";
  input.step = "any";
  input.value = "1";
  input.setAttribute("aria-label", label);
  return input;
}
