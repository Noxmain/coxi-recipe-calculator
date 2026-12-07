// @ts-check
// Recipe page. Lists all recipes, creates and edits them in the local storage of this
// browser, imports recipe files and downloads single recipes as JSON or PDF. The main
// page uses saved recipes after it is reloaded. New ingredients of a recipe are saved
// here too. Repository files change only through pull requests.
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

const listView = /** @type {HTMLElement} */ (document.querySelector("#list-view"));
const editorView = /** @type {HTMLElement} */ (document.querySelector("#editor-view"));
const listBox = /** @type {HTMLElement} */ (document.querySelector("#recipe-list"));
const searchInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-search"));
const newButton = /** @type {HTMLButtonElement} */ (document.querySelector("#new-recipe"));
const fileInput = /** @type {HTMLInputElement} */ (document.querySelector("#recipe-file"));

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
 * @param {Ingredient[]} ingredients Merged with the saved ingredients.
 * @param {Recipe[]} repoRecipes
 */
function start(ingredients, repoRecipes) {
  const ingredientsById = indexById(ingredients);
  const repoById = indexById(repoRecipes);

  const editor = createRecipeEditor({
    ingredients,
    onSave: (recipe, created) => {
      saveCreatedIngredients(created);
      saveLocalRecipe(recipe);
      showList();
    },
    onIngredientsCreated: saveCreatedIngredients,
    onDiscard: (id) => {
      const message = repoById.has(id)
        ? "Discard your changes? The repository version will be used again."
        : "Delete this recipe from this browser?";
      if (!window.confirm(message)) return;
      deleteLocalRecipe(id);
      showList();
    },
    onBack: () => showList(),
  });

  newButton.addEventListener("click", () => openEditor(null));
  searchInput.addEventListener("input", renderList);
  fileInput.addEventListener("change", importFile);
  showList();

  /**
   * Stores ingredients that a recipe created, so every page uses them.
   * @param {Ingredient[]} created
   */
  function saveCreatedIngredients(created) {
    for (const ingredient of created) {
      saveLocalIngredient(ingredient);
      ingredientsById.set(ingredient.id, ingredient);
    }
  }

  function showList() {
    editorView.hidden = true;
    listView.hidden = false;
    renderList();
    window.scrollTo(0, 0);
  }

  /** @param {Recipe | null} recipe Null for a new recipe. */
  function openEditor(recipe) {
    const local = readLocalRecipes();
    const isNew = recipe === null;

    let discardLabel = null;
    if (recipe && Object.hasOwn(local, recipe.id)) {
      discardLabel = repoById.has(recipe.id) ? "Discard local changes" : "Delete recipe";
    }
    const takenIds = isNew ? new Set(mergeRecipes(repoRecipes, local).map((r) => r.id)) : null;

    listView.hidden = true;
    editorView.hidden = false;
    window.scrollTo(0, 0);
    editor.open({ recipe, takenIds, discardLabel });
  }

  /** Shows all recipes by type, filtered by the search text. */
  function renderList() {
    const query = searchInput.value.trim().toLowerCase();
    const local = readLocalRecipes();
    const matches = mergeRecipes(repoRecipes, local).filter((recipe) =>
      recipe.name.toLowerCase().includes(query),
    );

    const sections = TYPE_ORDER.map((type) => ({
      type,
      recipes: matches
        .filter((recipe) => recipe.type === type)
        .sort((a, b) => compareText(a.name, b.name)),
    })).filter((section) => section.recipes.length > 0);

    if (sections.length === 0) {
      listBox.replaceChildren(el("p", "muted", "No recipes match your search."));
      return;
    }

    listBox.replaceChildren(
      ...sections.map((section) => {
        const list = el("ul", "rows", ...section.recipes.map((recipe) => recipeRow(recipe, local)));
        return el("section", "planner-section", el("h3", "", TYPE_TITLES[section.type]), list);
      }),
    );
  }

  /**
   * @param {Recipe} recipe
   * @param {Record<string, Recipe>} local
   * @returns {HTMLElement}
   */
  function recipeRow(recipe, local) {
    const open = el("button", "recipe-open", recipe.name);
    open.type = "button";
    if (Object.hasOwn(local, recipe.id)) {
      const marker = repoById.has(recipe.id) ? "Changed in this browser" : "Saved in this browser only";
      open.append(el("span", "recipe-marker", marker));
    }
    open.addEventListener("click", () => openEditor(recipe));

    const json = downloadButton("JSON");
    json.addEventListener("click", () => {
      // The same content as the file in recipes/, so it can be added by pull request.
      downloadJson(recipe, `${recipe.id}.json`);
    });

    const pdf = downloadButton("PDF");
    pdf.addEventListener("click", () => {
      // Base amounts: the recipe is printed for its own number of servings.
      const entries = [{ recipe, portions: getServings(recipe), date: null }];
      downloadPdf(buildRecipesPdf(entries, ingredientsById), `recipe-${recipe.id}.pdf`);
    });

    return el("li", "row recipe-row", open, el("div", "recipe-actions", json, pdf));
  }

  async function importFile() {
    const file = fileInput.files?.[0];
    if (!file) return;

    try {
      const recipe = readRecipeFile(JSON.parse(await file.text()), ingredientsById);
      saveLocalRecipe(recipe);
      showNotices([
        `Recipe "${recipe.name}" is saved in this browser and used on the main page after a reload. Delete it from the recipe page to remove it again.`,
      ]);
      renderList();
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
