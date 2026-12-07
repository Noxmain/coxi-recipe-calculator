// @ts-check
// Inventory page. Edits the amounts of all ingredients. Every change is saved in the
// local storage of this browser, so the main page uses it. The JSON file is used to
// share an inventory. New ingredients can be created in the section Uncategorized. They
// are saved in this browser when the user presses "Save new ingredients". An ingredient
// that already exists gets the amount added, if its unit is the same.
import {
  UNCATEGORIZED_TITLE,
  createIngredientsFromDrafts,
  groupByCategory,
} from "../core/ingredient-editing.js";
import { DEFAULT_INVENTORY_NAME, buildInventoryFile, parseInventory } from "../core/inventory.js";
import { compareText, indexById, slugify } from "../core/utils.js";
import { loadAppData } from "../data.js";
import { buildInventoryPdf } from "../pdf/documents.js";
import { loadStoredInventory, saveLocalIngredient, saveStoredInventory } from "../storage.js";
import { downloadJson, downloadPdf, el, showNotices } from "../ui/dom.js";
import { fitInputWidth } from "../ui/fit-input.js";
import { createIcon } from "../ui/icon.js";

/** @typedef {import("../core/types.js").Ingredient} Ingredient */
/** @typedef {import("../core/types.js").Inventory} Inventory */
/** @typedef {import("../core/ingredient-editing.js").NewIngredientDraft} NewIngredientDraft */

const nameInput = /** @type {HTMLInputElement} */ (document.querySelector("#inventory-name"));
const searchInput = /** @type {HTMLInputElement} */ (document.querySelector("#inventory-search"));
const listBox = /** @type {HTMLElement} */ (document.querySelector("#inventory-list"));
const exportJsonButton = /** @type {HTMLButtonElement} */ (document.querySelector("#export-json"));
const exportPdfButton = /** @type {HTMLButtonElement} */ (document.querySelector("#export-pdf"));
const fileInput = /** @type {HTMLInputElement} */ (document.querySelector("#inventory-file"));

main();

/** Loads the ingredients (merged with the saved ones), then starts the page. */
async function main() {
  try {
    const { ingredients } = await loadAppData("../");
    start(ingredients);
  } catch (error) {
    showNotices([`The data could not be loaded. ${/** @type {Error} */ (error).message}`]);
  }
}

/**
 * @param {Ingredient[]} allIngredients
 */
function start(allIngredients) {
  const ingredientsById = indexById(allIngredients);
  /** @type {Ingredient[]} */
  let ingredients = allIngredients;
  /** @type {NewIngredientDraft[]} */
  let drafts = [];
  /** @type {string[]} Warnings about the new-ingredient rows. Shown above their buttons. */
  let draftWarnings = [];

  // Suggestions for the unit field of a new ingredient, the same as on the ingredients page.
  const unitOptions = document.createElement("datalist");
  unitOptions.id = "unit-options";
  document.body.append(unitOptions);

  const stored = loadStoredInventory(ingredientsById);
  /** @type {Inventory} */
  let inventory = stored?.inventory ?? {};
  nameInput.value = stored?.name ?? "";

  fitInputWidth(nameInput, { fullWidthOnFocus: true });
  fillUnitOptions();
  renderList();

  nameInput.addEventListener("input", save);
  searchInput.addEventListener("input", renderList);
  exportJsonButton.addEventListener("click", exportJson);
  exportPdfButton.addEventListener("click", exportPdf);
  fileInput.addEventListener("change", loadFile);

  /** Saves the name and all amounts in the local storage. */
  function save() {
    saveStoredInventory(nameInput.value, inventory);
  }

  /**
   * Stores the amount of one ingredient. An empty field removes the entry.
   * Invalid text is ignored and keeps the last valid amount.
   * @param {string} id
   * @param {string} text
   */
  function setAmount(id, text) {
    const trimmed = text.trim();
    if (trimmed === "") {
      delete inventory[id];
    } else {
      const value = Number(trimmed);
      if (!Number.isFinite(value) || value < 0) return;
      inventory[id] = value;
    }
    save();
  }

  /** Fills the unit suggestions with all units of the ingredients, sorted, without duplicates. */
  function fillUnitOptions() {
    const units = [...new Set(ingredients.map((ingredient) => ingredient.unit))].sort(compareText);
    unitOptions.replaceChildren(
      ...units.map((unit) => {
        const option = document.createElement("option");
        option.value = unit;
        return option;
      }),
    );
  }

  /**
   * Shows all categories with the ingredients that match the search text. The group
   * Uncategorized is always shown, even when it is empty, and always comes last. Its new
   * rows, warnings and buttons follow the existing ingredients.
   */
  function renderList() {
    const query = searchInput.value.trim().toLowerCase();
    const sections = withUncategorized(groupByCategory(ingredients))
      .map((group) => ({
        title: group.title,
        ingredients: group.ingredients.filter((ingredient) =>
          ingredient.name.toLowerCase().includes(query),
        ),
      }))
      .filter(
        (section) => section.title === UNCATEGORIZED_TITLE || section.ingredients.length > 0,
      );

    listBox.replaceChildren(
      ...sections.map((section) => {
        const list = el("ul", "rows", ...section.ingredients.map(renderRow));
        const block = el("section", "planner-section", el("h3", "", section.title), list);

        if (section.title === UNCATEGORIZED_TITLE) {
          list.append(...drafts.map(renderDraft));
          if (draftWarnings.length > 0) {
            block.append(draftWarningBox());
          }
          block.append(draftButtons());
        }
        return block;
      }),
    );
  }

  /**
   * The buttons under the new-ingredient rows: "+ New ingredient" always, the save and
   * discard buttons only while there are rows.
   * @returns {HTMLElement}
   */
  function draftButtons() {
    const addButton = textButton("New ingredient", addDraft);
    addButton.prepend(createIcon("plus"));
    const bar = el("div", "inventory-actions", addButton);

    if (drafts.length > 0) {
      bar.append(
        textButton("Save new ingredients", saveDrafts),
        textButton("Discard new ingredients", discardDrafts),
      );
    }
    return bar;
  }

  /** Adds an empty row at the bottom of the new ingredients and puts the focus into its name. */
  function addDraft() {
    drafts = [...drafts, { name: "", unit: "", amount: "" }];
    renderList();
    const inputs = listBox.querySelectorAll(".draft-name");
    /** @type {HTMLInputElement | undefined} */ (inputs[inputs.length - 1])?.focus();
  }

  /**
   * Creates the new ingredients, adds the amounts to the stock and keeps the other rows
   * with their warnings. Rows with the name and unit of an existing ingredient add their
   * amount to it.
   */
  function saveDrafts() {
    const result = createIngredientsFromDrafts(drafts, ingredients);
    for (const ingredient of result.created) {
      saveLocalIngredient(ingredient);
      ingredientsById.set(ingredient.id, ingredient);
    }
    for (const [id, amount] of Object.entries(result.amounts)) {
      inventory[id] = (inventory[id] ?? 0) + amount;
    }
    ingredients = [...ingredients, ...result.created];
    drafts = result.remaining;
    draftWarnings = result.warnings;

    save();
    fillUnitOptions();
    renderList();
  }

  /** Removes all new-ingredient rows and their warnings. Nothing is saved. */
  function discardDrafts() {
    drafts = [];
    draftWarnings = [];
    renderList();
  }

  /** @returns {HTMLElement} The warnings about the new-ingredient rows. */
  function draftWarningBox() {
    return el("ul", "notices", ...draftWarnings.map((message) => el("li", "", message)));
  }

  /**
   * One row for a new ingredient that is not saved yet. The values are kept in the draft,
   * so they survive a new rendering of the list.
   * @param {NewIngredientDraft} draft
   * @returns {HTMLElement}
   */
  function renderDraft(draft) {
    const name = el("input", "row-recipe draft-name");
    name.type = "text";
    name.placeholder = "Name";
    name.setAttribute("aria-label", "Name of the new ingredient");
    name.value = draft.name;
    name.addEventListener("input", () => {
      draft.name = name.value;
    });

    const amount = amountInput("Amount of the new ingredient", draft.amount);
    amount.addEventListener("input", () => {
      draft.amount = amount.value;
    });

    const unit = el("input", "row-recipe");
    unit.type = "text";
    unit.placeholder = "Unit";
    unit.setAttribute("list", "unit-options");
    unit.setAttribute("aria-label", "Unit of the new ingredient");
    unit.value = draft.unit;
    unit.addEventListener("input", () => {
      draft.unit = unit.value;
    });

    return el("li", "row inventory-draft-row", name, amount, unit);
  }

  /**
   * @param {Ingredient} ingredient
   * @returns {HTMLElement}
   */
  function renderRow(ingredient) {
    const name = el("span", "inventory-name", ingredient.name);
    const current = Object.hasOwn(inventory, ingredient.id) ? String(inventory[ingredient.id]) : "";
    const amount = amountInput(`Amount of ${ingredient.name}`, current);
    amount.addEventListener("input", () => setAmount(ingredient.id, amount.value));
    const unit = el("span", "inventory-unit muted", ingredient.unit);
    return el("li", "row inventory-row", name, amount, unit);
  }

  function exportJson() {
    downloadJson(buildInventoryFile(nameInput.value, inventory), fileName("json"));
  }

  function exportPdf() {
    const sections = groupByCategory(ingredients)
      .map((group) => ({
        title: group.title,
        items: group.ingredients
          .filter((ingredient) => Object.hasOwn(inventory, ingredient.id))
          .map((ingredient) => ({
            name: ingredient.name,
            amount: inventory[ingredient.id],
            unit: ingredient.unit,
          })),
      }))
      .filter((section) => section.items.length > 0);

    const name = nameInput.value.trim() || DEFAULT_INVENTORY_NAME;
    downloadPdf(buildInventoryPdf(name, sections), fileName("pdf"));
  }

  /** Loads an inventory file into the page and saves it in this browser. */
  async function loadFile() {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      const result = parseInventory(JSON.parse(await file.text()), ingredientsById);
      nameInput.value = result.name;
      inventory = result.inventory;
      save();
      renderList();
      // Setting the value does not fire an input event, so the width is updated here.
      nameInput.dispatchEvent(new Event("input"));
      showNotices(result.warnings);
    } catch (error) {
      showNotices([`The inventory file could not be loaded. ${/** @type {Error} */ (error).message}`]);
    } finally {
      fileInput.value = "";
    }
  }

  /**
   * @param {string} extension
   * @returns {string} For example "inventory-pantry-may-2025.json".
   */
  function fileName(extension) {
    const name = nameInput.value.trim() || DEFAULT_INVENTORY_NAME;
    const slug = slugify(name);
    return slug ? `inventory-${slug}.${extension}` : `inventory.${extension}`;
  }
}

/**
 * Makes sure the group Uncategorized exists, so it is shown even without ingredients.
 * @param {{ title: string, ingredients: Ingredient[] }[]} groups Sorted by groupByCategory.
 * @returns {{ title: string, ingredients: Ingredient[] }[]}
 */
function withUncategorized(groups) {
  if (groups.some((group) => group.title === UNCATEGORIZED_TITLE)) {
    return groups;
  }
  return [...groups, { title: UNCATEGORIZED_TITLE, ingredients: [] }];
}

/**
 * A number input for an amount in the inventory.
 * @param {string} label
 * @param {string} value
 * @returns {HTMLInputElement}
 */
function amountInput(label, value) {
  const input = el("input", "row-portions-input");
  input.type = "number";
  input.min = "0";
  input.step = "any";
  input.placeholder = "0";
  input.setAttribute("aria-label", label);
  input.value = value;
  return input;
}

/**
 * A text button of the page, styled like the other text actions.
 * @param {string} label
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function textButton(label, onClick) {
  const button = el("button", "button-link", label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}
