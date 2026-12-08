// @ts-check
// Recipe page. All recipes are listed by type. A recipe opens below its line, and the list
// stays visible above and below it. A new recipe opens below the search field. Saved recipes
// live in the local storage of this browser. Repository files change only through pull requests.
import { readRecipeFile } from "../core/recipe-editing.js";
import { getServings, mergeRecipes } from "../core/recipes.js";
import { compareText, indexById } from "../core/utils.js";
import { loadAppData } from "../data.js";
import { buildRecipesPdf } from "../pdf/documents.js";
import {
  deleteLocalRecipe,
  readLocalRecipes,
  saveLocalIngredient,
  saveLocalRecipe,
} from "../storage.js";
import { downloadJson, downloadPdf, el, showNotices } from "../ui/dom.js";
import { createIcon } from "../ui/icon.js";
import { createRecipeEditor } from "../ui/recipe-editor.js";

/** @typedef {import("../core/types.js").Recipe} Recipe */
/** @typedef {import("../core/types.js").Ingredient} Ingredient */

const TYPE_ORDER = /** @type {const} */ (["main", "spread", "other"]);
const TYPE_TITLES = { main: "Mains", spread: "Spreads", other: "Others" };

const listBox = /** @type {HTMLElement} */ (document.querySelector("#recipe-list"));
const searchInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-search"));
const newButton = /** @type {HTMLButtonElement} */ (document.querySelector("#new-recipe"));
const fileInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-file"));
const editorView = /** @type {HTMLElement} */ (document.querySelector("#editor-view"));
const noMatchNote = el("p", "muted", "No recipes match your search.");
noMatchNote.hidden = true;

main();

/** Loads the ingredients and the repository recipes, then starts the page. */
async function main() {
  try {
    const { repoRecipes, ingredients } = await loadAppData("../");
    start(ingredients, repoRecipes);
  } catch (error) {
    showNotices([`The data could not be loaded. ${/** @type {Error} */ (error).message}`]);
  }
}

/**
 * @param {Ingredient[]} loadedIngredients Merged with the saved ingredients.
 * @param {Recipe[]} repoRecipes
 */
function start(loadedIngredients, repoRecipes) {
  /** All ingredients, including the ones stored in this session. */
  let ingredients = loadedIngredients;
  let ingredientsById = indexById(ingredients);
  const repoById = indexById(repoRecipes);
  /**
   * Id of the open recipe, or "" for a new recipe. Null when no recipe is open.
   * @type {string | null}
   */
  let openedKey = null;

  const editor = createRecipeEditor({
    onSave: (recipe, created) => {
      const wasNew = openedKey === "";
      keepInView(openedKey, () => {
        storeIngredients(created);
        saveLocalRecipe(recipe);
        openedKey = null;
        buildList();
      });
      if (wasNew) findItem(recipe.id)?.scrollIntoView({ block: "nearest" });
    },
    onDiscard: (id) => {
      const message = repoById.has(id)
        ? "Discard your changes? The repository version will be used again."
        : "Delete this recipe from this browser?";
      if (!window.confirm(message)) return;
      deleteLocalRecipe(id);
      keepInView(id, () => {
        if (repoById.has(id)) {
          openRecipe(id);
        } else {
          openedKey = null;
        }
        buildList();
      });
    },
  });

  newButton.addEventListener("click", () => {
    if (!canLeave()) return;
    openRecipe("");
    buildList();
    editorView.scrollIntoView({ block: "start" });
  });
  searchInput.addEventListener("input", applySearch);
  fileInput.addEventListener("change", importFile);

  // Leaving the page (header links, browser back, closing the tab) asks first.
  window.addEventListener("beforeunload", (event) => {
    if (openedKey !== null && editor.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  buildList();

  /** @returns {Recipe[]} The repository recipes and the saved ones. */
  function allRecipes() {
    return mergeRecipes(repoRecipes, readLocalRecipes());
  }

  /**
   * True if the open recipe may be closed. Asks first when it has changes that are not saved.
   * @returns {boolean}
   */
  function canLeave() {
    if (openedKey === null || !editor.hasUnsavedChanges()) return true;
    return window.confirm(
      "This recipe has changes that are not saved in this browser. Leave it without saving?",
    );
  }

  /**
   * Fills the editor with a recipe and makes it the open one.
   * @param {string} key Id of the recipe, or "" for a new recipe.
   */
  function openRecipe(key) {
    openedKey = key;
    if (key === "") {
      editor.open({
        recipe: null,
        ingredients,
        takenIds: new Set(allRecipes().map((recipe) => recipe.id)),
        discardLabel: null,
      });
      return;
    }

    const recipe = allRecipes().find((item) => item.id === key);
    if (!recipe) {
      openedKey = null;
      return;
    }
    const discardLabel = Object.hasOwn(readLocalRecipes(), key)
      ? repoById.has(key)
        ? "Discard local changes"
        : "Delete recipe"
      : null;
    editor.open({ recipe, ingredients, takenIds: null, discardLabel });
  }

  /**
   * Clicking a line opens its recipe below it, or closes it if it is already open.
   * The clicked line keeps its place on the screen.
   * @param {string} key Id of the recipe.
   */
  function onRowClick(key) {
    if (!canLeave()) return;
    keepInView(key, () => {
      if (openedKey === key) {
        openedKey = null;
      } else {
        openRecipe(key);
      }
      buildList();
    });
    const button = findItem(key)?.querySelector(".list-toggle");
    if (button instanceof HTMLElement) button.focus({ preventScroll: true });
  }

  /**
   * Runs a change of the list and keeps the item with the given key at the same height on
   * the screen, so the clicked recipe does not jump away.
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
   * @returns {HTMLElement | null} The list item of the recipe.
   */
  function findItem(key) {
    return /** @type {HTMLElement | null} */ (listBox.querySelector(`.list-item[data-id="${key}"]`));
  }

  /** @returns {HTMLElement[]} All list items of the recipes. */
  function allItems() {
    return /** @type {HTMLElement[]} */ ([...listBox.querySelectorAll(".list-item")]);
  }

  /**
   * Puts the editor below the line of the open recipe and marks that line as open. A new recipe
   * stays below the search field. Without an open recipe the editor is hidden.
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

  /** Builds the whole list from the current data and places the open recipe. */
  function buildList() {
    const local = readLocalRecipes();
    const recipes = allRecipes();

    const groups = TYPE_ORDER.map((type) => ({
      type,
      recipes: recipes
        .filter((recipe) => recipe.type === type)
        .sort((a, b) => compareText(a.name, b.name)),
    }))
      .filter((group) => group.recipes.length > 0)
      .map((group) =>
        el(
          "section",
          "list-group",
          el("h3", "", TYPE_TITLES[group.type]),
          el("ul", "rows", ...group.recipes.map((recipe) => recipeItem(recipe, local))),
        ),
      );

    listBox.replaceChildren(...groups, noMatchNote);
    placeEditor();
    applySearch();
  }

  /**
   * Hides the lines and groups that do not match the search text. The open recipe stays visible.
   */
  function applySearch() {
    const query = searchInput.value.trim().toLowerCase();
    for (const item of allItems()) {
      item.hidden = !(item.dataset.name ?? "").includes(query) && item.dataset.id !== openedKey;
    }
    for (const group of /** @type {HTMLElement[]} */ ([...listBox.querySelectorAll(".list-group")])) {
      group.hidden = group.querySelector(".list-item:not([hidden])") === null;
    }
    noMatchNote.hidden = allItems().some((item) => !item.hidden);
  }

  /**
   * One line of a saved recipe with its name, the marker and the JSON and PDF buttons.
   * @param {Recipe} recipe
   * @param {Record<string, Recipe>} local
   * @returns {HTMLElement}
   */
  function recipeItem(recipe, local) {
    const open = el("button", "list-toggle", recipe.name);
    open.type = "button";
    if (Object.hasOwn(local, recipe.id)) {
      const marker = repoById.has(recipe.id) ? "Changed in this browser" : "Saved in this browser only";
      open.append(el("span", "list-marker", marker));
    }
    open.addEventListener("click", () => onRowClick(recipe.id));

    const json = downloadButton("JSON");
    json.addEventListener("click", () => exportJson(recipe.id));
    const pdf = downloadButton("PDF");
    pdf.addEventListener("click", () => exportPdf(recipe.id));

    const row = el("div", "row list-row", open, el("div", "list-actions", json, pdf));
    const item = el("li", "list-item", row);
    item.dataset.id = recipe.id;
    item.dataset.name = recipe.name.toLowerCase();
    return item;
  }

  /**
   * The recipe for an export. If this recipe is open with changes, they are saved first and
   * the recipe stays open. Returns null if the form has errors.
   * @param {string} id
   * @returns {Recipe | null}
   */
  function recipeForExport(id) {
    if (openedKey === id && editor.hasUnsavedChanges()) {
      const result = editor.check();
      if (!result) return null;
      storeIngredients(result.created);
      saveLocalRecipe(result.recipe);
      editor.markSaved();
      keepInView(id, buildList);
    }
    return allRecipes().find((recipe) => recipe.id === id) ?? null;
  }

  /** @param {string} id */
  function exportJson(id) {
    const recipe = recipeForExport(id);
    // The same content as the file in recipes/, so it can be added by pull request.
    if (recipe) downloadJson(recipe, `${recipe.id}.json`);
  }

  /** @param {string} id */
  function exportPdf(id) {
    const recipe = recipeForExport(id);
    if (!recipe) return;
    // Base amounts: the recipe is printed for its own number of servings.
    const entries = [{ recipe, portions: getServings(recipe), date: null }];
    downloadPdf(buildRecipesPdf(entries, ingredientsById), `recipe-${recipe.id}.pdf`);
  }

  /**
   * Stores ingredients that a recipe creates, so every page uses them.
   * @param {Ingredient[]} created
   */
  function storeIngredients(created) {
    for (const ingredient of created) {
      saveLocalIngredient(ingredient);
    }
    ingredients = [...ingredients, ...created];
    ingredientsById = indexById(ingredients);
  }

  async function importFile() {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      const recipe = readRecipeFile(JSON.parse(await file.text()), ingredientsById);
      saveLocalRecipe(recipe);
      buildList();
      showNotices([
        `Recipe "${recipe.name}" is saved in this browser. Select it to see it. Use Delete recipe to remove it again.`,
      ]);
    } catch (error) {
      showNotices([`The recipe file could not be imported. ${/** @type {Error} */ (error).message}`]);
    } finally {
      fileInput.value = "";
    }
  }
}

/**
 * Creates a button with the download icon in front of the text.
 * @param {string} text
 * @returns {HTMLButtonElement}
 */
function downloadButton(text) {
  const button = el("button", "button-link", createIcon("download"), text);
  button.type = "button";
  return button;
}
