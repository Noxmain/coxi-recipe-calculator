// @ts-check
// Ingredient page. All ingredients are listed by category. A line shows the name and one
// detail that the user chooses. A click opens the editor below the line. Saved ingredients live
// in the local storage of this browser. A changed unit converts the recipes that use the
// ingredient and its stored inventory amount when the ingredient is saved. Repository files
// change only through pull requests.
import {
  buildIngredientsFile,
  convertRecipeAmounts,
  groupByCategory,
  isSameIngredient,
  mergeIngredients,
  readIngredientFile,
  usingRecipes,
} from "../core/ingredient-editing.js";
import { NO_PACKAGE_SIZE_TEXT as MISSING_TEXT, formatAmount, formatMoney } from "../core/format.js";
import { mergeRecipes } from "../core/recipes.js";
import { indexById } from "../core/utils.js";
import { loadAppData } from "../data.js";
import {
  convertStoredInventoryAmount,
  deleteLocalIngredient,
  readLocalIngredients,
  readLocalRecipes,
  saveLocalIngredient,
  saveLocalRecipes,
} from "../storage.js";
import { downloadJson, el, showNotices } from "../ui/dom.js";
import { createIngredientEditor } from "../ui/ingredient-editor.js";
import { askUnitConversions } from "../ui/unit-dialog.js";

/** @typedef {import("../core/types.js").Ingredient} Ingredient */
/** @typedef {import("../core/types.js").Recipe} Recipe */
/** @typedef {"unit" | "category" | "packageSize" | "packagePrice" | "whereToBuy"} InfoField */

const listBox = /** @type {HTMLElement} */ (document.querySelector("#ingredient-list"));
const searchInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-search"));
const newButton = /** @type {HTMLButtonElement} */ (document.querySelector("#new-ingredient"));
const importInput = /** @type {HTMLInputElement} */ (document.querySelector("#ingredient-file"));
const exportButton = /** @type {HTMLButtonElement} */ (document.querySelector("#export-ingredients"));
const infoSelect = /** @type {HTMLSelectElement} */ (document.querySelector("#info-field"));
const editorView = /** @type {HTMLElement} */ (document.querySelector("#editor-view"));
const noMatchNote = el("p", "muted", "No ingredients match your search.");
noMatchNote.hidden = true;

main();

/** Loads the repository data, then starts the page. */
async function main() {
  try {
    const { repoIngredients, repoRecipes } = await loadAppData("../");
    start(repoIngredients, repoRecipes);
  } catch (error) {
    showNotices([`The data could not be loaded. ${/** @type {Error} */ (error).message}`]);
  }
}

/**
 * @param {Ingredient[]} repoIngredients
 * @param {Recipe[]} repoRecipes
 */
function start(repoIngredients, repoRecipes) {
  const repoById = indexById(repoIngredients);
  /** All ingredients, merged with the saved ones. @type {Ingredient[]} */
  let ingredients = [];
  /** @type {Recipe[]} */
  let recipes = [];
  /**
   * Id of the open ingredient, or "" for a new one. Null when no ingredient is open.
   * @type {string | null}
   */
  let openedKey = null;

  const editor = createIngredientEditor({
    onSave: (ingredient, factor) => {
      const wasNew = openedKey === "";
      keepInView(openedKey, () => {
        if (factor !== null) convertUsage(ingredient.id, factor);
        const repo = repoById.get(ingredient.id);
        if (repo && isSameIngredient(repo, ingredient)) {
          deleteLocalIngredient(ingredient.id);
        } else {
          saveLocalIngredient(ingredient);
        }
        refresh();
        openedKey = null;
        buildList();
      });
      if (wasNew) findItem(ingredient.id)?.scrollIntoView({ block: "nearest" });
    },
    onDiscard: discard,
  });

  refresh();
  buildList();

  newButton.addEventListener("click", () => {
    if (!canLeave()) return;
    openIngredient("");
    buildList();
    editorView.scrollIntoView({ block: "start" });
  });
  searchInput.addEventListener("input", applySearch);
  infoSelect.addEventListener("change", buildList);
  exportButton.addEventListener("click", () =>
    downloadJson(buildIngredientsFile(ingredients), "ingredients.json"),
  );
  importInput.addEventListener("change", importFile);

  // Leaving the page with unsaved changes asks first (header links, browser back, closing the tab).
  window.addEventListener("beforeunload", (event) => {
    if (openedKey !== null && editor.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  /** Recomputes the merged lists from the repository data and the local storage. */
  function refresh() {
    ingredients = mergeIngredients(repoIngredients, readLocalIngredients());
    recipes = mergeRecipes(repoRecipes, readLocalRecipes());
  }

  /**
   * True if the open ingredient may be closed. Asks first when it has changes that are not saved.
   * @returns {boolean}
   */
  function canLeave() {
    if (openedKey === null || !editor.hasUnsavedChanges()) return true;
    return window.confirm(
      "This ingredient has changes that are not saved in this browser. Leave it without saving?",
    );
  }

  /**
   * Fills the editor with an ingredient and makes it the open one.
   * @param {string} key Id of the ingredient, or "" for a new one.
   */
  function openIngredient(key) {
    openedKey = key;
    if (key === "") {
      editor.open({ ingredient: null, ingredients, usingRecipeNames: [], discardLabel: null });
      return;
    }

    const ingredient = ingredients.find((item) => item.id === key);
    if (!ingredient) {
      openedKey = null;
      return;
    }
    let discardLabel = null;
    if (Object.hasOwn(readLocalIngredients(), key)) {
      discardLabel = repoById.has(key) ? "Discard local changes" : "Delete ingredient";
    }
    editor.open({
      ingredient,
      ingredients,
      usingRecipeNames: usingRecipes(recipes, key).map((recipe) => recipe.name),
      discardLabel,
    });
  }

  /**
   * Clicking a line opens its ingredient below it, or closes it if it is already open.
   * The clicked line keeps its place on the screen.
   * @param {string} id
   */
  function onRowClick(id) {
    if (!canLeave()) return;
    keepInView(id, () => {
      if (openedKey === id) {
        openedKey = null;
      } else {
        openIngredient(id);
      }
      buildList();
    });
    const button = findItem(id)?.querySelector(".list-toggle");
    if (button instanceof HTMLElement) button.focus({ preventScroll: true });
  }

  /**
   * Runs a change of the list and keeps the item with the given key at the same height on
   * the screen, so the clicked ingredient does not jump away.
   * @param {string | null} key
   * @param {() => void} change
   */
  function keepInView(key, change) {
    const before = key === null ? undefined : findItem(key)?.getBoundingClientRect().top;
    change();
    const after = key === null ? undefined : findItem(key)?.getBoundingClientRect().top;
    if (before !== undefined && after !== undefined) {
      window.scrollBy(0, after - before);
    }
  }

  /**
   * @param {string} key
   * @returns {HTMLElement | null} The list item of the ingredient.
   */
  function findItem(key) {
    return /** @type {HTMLElement | null} */ (listBox.querySelector(`.list-item[data-id="${key}"]`));
  }

  /** @returns {HTMLElement[]} All list items of the ingredients. */
  function allItems() {
    return /** @type {HTMLElement[]} */ ([...listBox.querySelectorAll(".list-item")]);
  }

  /**
   * Puts the editor below the line of the open ingredient and marks that line as open. A new
   * ingredient stays below the search field. Without an open ingredient the editor is hidden.
   */
  function placeEditor() {
    let placed = false;
    for (const item of allItems()) {
      const isOpen = item.dataset.id === openedKey;
      item.querySelector(".list-toggle")?.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        item.append(editorView);
        placed = true;
      }
    }
    if (!placed) searchInput.after(editorView);
    editorView.hidden = openedKey === null;
  }

  /** Builds the whole list from the current data and places the open ingredient. */
  function buildList() {
    const local = readLocalIngredients();
    const field = /** @type {InfoField} */ (infoSelect.value);

    const groups = groupByCategory(ingredients).map((group) =>
      el(
        "section",
        "list-group",
        el("h3", "", group.title),
        el(
          "ul",
          "rows",
          ...group.ingredients.map((ingredient) => ingredientItem(ingredient, local, field)),
        ),
      ),
    );

    listBox.replaceChildren(...groups, noMatchNote);
    placeEditor();
    applySearch();
  }

  /** Hides the lines and groups that do not match the search text. The open ingredient stays visible. */
  function applySearch() {
    const query = searchInput.value.trim().toLowerCase();
    const items = allItems();
    for (const item of items) {
      item.hidden = !(item.dataset.name ?? "").includes(query) && item.dataset.id !== openedKey;
    }
    for (const group of /** @type {HTMLElement[]} */ ([...listBox.querySelectorAll(".list-group")])) {
      group.hidden = group.querySelector(".list-item:not([hidden])") === null;
    }
    noMatchNote.hidden = items.some((item) => !item.hidden);
  }

  /**
   * One line: the name with its marker, and the detail chosen above the list.
   * @param {Ingredient} ingredient
   * @param {Record<string, Ingredient>} local
   * @param {InfoField} field
   * @returns {HTMLElement}
   */
  function ingredientItem(ingredient, local, field) {
    const open = el("button", "list-toggle", ingredient.name);
    open.type = "button";
    if (Object.hasOwn(local, ingredient.id)) {
      const marker = repoById.has(ingredient.id) ? "Changed in this browser" : "Saved in this browser only";
      open.append(el("span", "list-marker", marker));
    }
    open.addEventListener("click", () => onRowClick(ingredient.id));

    const detail = el("span", "list-detail muted", detailText(ingredient, field));
    const item = el("li", "list-item", el("div", "row list-row", open, detail));
    item.dataset.id = ingredient.id;
    item.dataset.name = ingredient.name.toLowerCase();
    return item;
  }

  /**
   * Multiplies the amounts of an ingredient in all recipes and in the stored inventory.
   * The recipes are read again on every call, so several conversions in a row stack up.
   * @param {string} id
   * @param {number} factor
   */
  function convertUsage(id, factor) {
    const current = mergeRecipes(repoRecipes, readLocalRecipes());
    const converted = usingRecipes(current, id).map((recipe) => convertRecipeAmounts(recipe, id, factor));
    saveLocalRecipes(converted);
    convertStoredInventoryAmount(id, factor);
  }

  /**
   * Discards the local version of a repository ingredient, or deletes a local ingredient that
   * no recipe uses.
   * @param {string} id
   */
  function discard(id) {
    if (repoById.has(id)) {
      const confirmed = window.confirm(
        "Discard your changes? The repository version will be used again. Recipes and inventory amounts that were already converted keep their new values.",
      );
      if (!confirmed) return;
    } else {
      const name = ingredients.find((item) => item.id === id)?.name ?? id;
      const names = usingRecipes(recipes, id).map((recipe) => recipe.name);
      if (names.length > 0) {
        editor.showErrors([
          `"${name}" cannot be deleted, it is used in: ${names.join(", ")}. Remove it from these recipes first.`,
        ]);
        return;
      }
      if (!window.confirm("Delete this ingredient from this browser?")) return;
    }

    keepInView(id, () => {
      deleteLocalIngredient(id);
      refresh();
      openedKey = null;
      buildList();
    });
  }

  /**
   * Imports an ingredient file. If a unit differs from the current one, the conversion is asked
   * first. Cancelling imports nothing. Identical entries are not stored locally.
   */
  async function importFile() {
    const file = importInput.files?.[0];
    if (!file) return;

    try {
      if (!canLeave()) return;
      const imported = readIngredientFile(JSON.parse(await file.text()));
      const current = indexById(ingredients);

      /** @type {{ id: string, name: string, oldUnit: string, newUnit: string, usingNames: string[] }[]} */
      const changes = [];
      for (const item of imported) {
        const before = current.get(item.id);
        if (before && before.unit !== item.unit) {
          changes.push({
            id: item.id,
            name: item.name,
            oldUnit: before.unit,
            newUnit: item.unit,
            usingNames: usingRecipes(recipes, item.id).map((recipe) => recipe.name),
          });
        }
      }

      let factors = [];
      if (changes.length > 0) {
        const answer = await askUnitConversions(changes);
        if (answer === null) return;
        factors = answer;
      }
      changes.forEach((change, index) => convertUsage(change.id, factors[index]));

      for (const ingredient of imported) {
        const repo = repoById.get(ingredient.id);
        if (repo && isSameIngredient(repo, ingredient)) {
          deleteLocalIngredient(ingredient.id);
        } else {
          saveLocalIngredient(ingredient);
        }
      }
      openedKey = null;
      refresh();
      buildList();
      showNotices([]);
    } catch (error) {
      showNotices([`The ingredient file could not be imported. ${/** @type {Error} */ (error).message}`]);
    } finally {
      importInput.value = "";
    }
  }
}

/**
 * The text of the detail next to the name. Missing values show a dash.
 * @param {Ingredient} ingredient
 * @param {InfoField} field
 * @returns {string}
 */
function detailText(ingredient, field) {
  if (field === "unit") return ingredient.unit;
  if (field === "category") return ingredient.category ?? MISSING_TEXT;
  if (field === "whereToBuy") return ingredient.whereToBuy ?? MISSING_TEXT;
  if (field === "packageSize") {
    return ingredient.packageSize === undefined
      ? MISSING_TEXT
      : `${formatAmount(ingredient.packageSize)} ${ingredient.unit}`;
  }
  return ingredient.packagePrice === undefined ? MISSING_TEXT : formatMoney(ingredient.packagePrice);
}
