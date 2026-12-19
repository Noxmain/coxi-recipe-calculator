# Coxi Recipe Calculator: Technical documentation

> **Developed with AI.** This project was written by Claude (Anthropic), an AI assistant, following prompts from the maintainer, who defined the requirements, tested the app and made the design decisions. Commits that contain AI-written code carry a `Co-authored-by: Claude` trailer.

## 1. Overview

The Coxi Recipe Calculator is a static web app. It is served as plain files, for example by GitHub Pages, and has no build step, no server and no database.

- **Language:** plain JavaScript with ES modules, no TypeScript, no bundler. Files are checked with JSDoc comments and `// @ts-check`.
- **Runtime dependencies:** pdfMake 0.2 with the Roboto font (`vendor/pdfmake/`) and qrcode-generator (`vendor/qrcode-generator/qrcode.js`). Both are shipped in the repository and loaded as classic scripts, so the app works offline.
- **Development dependencies:** `ajv` (JSON Schema validation) for tests and the data check. Tests run with the Node test runner.
- **Data:** public recipes and ingredients are JSON files in the repository. Calculation data (plan, inventory, local changes) is stored only in the browser's local storage.
- **Target:** desktop and mobile browsers, installable as a progressive web app.

## 2. Repository layout

| Path | Role |
|---|---|
| `index.html` | Main page: plan, inventory import, calculation, downloads, share dialog. |
| `inventory/index.html` | Inventory page. |
| `recipes/index.html` | Recipe page: list with the open recipe below its line. |
| `ingredients/index.html` | Ingredient page: list with the open ingredient below its line. |
| `icons/sprite.svg` | Icon sprite. Every icon of the app is a `<symbol>` here, referenced with `<use>`. |
| `ingredients/ingredients.json` | All repository ingredients (`schemas/ingredients.schema.json`). |
| `recipes/index.json` | List of all repository recipe ids. Generated, see section 9. |
| `recipes/<id>.json` | One repository recipe per file (`schemas/recipe.schema.json`). File name equals `id`. |
| `inventory/inventory.example.json` | Example inventory export (`schemas/inventory.schema.json`). |
| `js/core/` | Rules and calculation, pure functions without DOM access. |
| `js/pages/` | One entry module per HTML page. |
| `js/ui/` | Interface components used by the pages. |
| `js/ui/dom.js` | Shared browser helpers: `el`, `downloadJson`, `downloadPdf`, `showNotices`. |
| `js/pdf/documents.js` | All pdfMake document definitions. Pure functions. |
| `js/storage.js` | All access to the local storage. |
| `js/data.js` | Loads the repository data and merges it with the local changes. |
| `js/pwa.js` | Registers the service worker. Loaded by every page. |
| `sw.js` | Service worker at the root, so its scope covers the whole app. |
| `css/style.css` | General look: colors, font, base elements, reusable components. |
| `css/app.css` | Layout and adjustments for the screens of this app. Loaded after `style.css`. |
| `scripts/validate-data.js` | Checks all data files against the schemas and checks their relations. |
| `scripts/build-index.js` | Writes `recipes/index.json` from the recipe files. |
| `test/` | Automated tests. |
| `.github/workflows/validate.yaml` | GitHub Action for pull requests and pushes to `main`. |
| `docs/` | Documentation. `PROJECT_SPECIFICATION.md` is kept unchanged. |

## 3. Data formats

All data files carry `"schemaVersion": 1`. IDs are lowercase kebab-case and match `^[a-z0-9]+(-[a-z0-9]+)*$`. IDs are never changed after release. Units are free text, and the app never converts between units except through explicit conversion factors.

### 3.1 Ingredient

```json
{ "id": "garlic", "name": "Garlic", "unit": "bulb", "category": "Fruit and vegetables",
  "packageSize": 10, "packagePrice": 0.45, "whereToBuy": "Supermarket" }
```

- `id`, `name`, `unit`: required.
- `category`, `whereToBuy`: optional free text. The repository uses ten categories that follow the departments of a supermarket: Fruit and vegetables, Dry goods, Tins and jars, Oils and sauces, Spices and seasonings, Baking, Nuts and seeds, Sweets and snacks, Chilled goods, Drinks. Category names contain no commas. The app does not store the list of categories; it takes them from the ingredients.
- `packageSize` and `packagePrice`: optional, but must be given together (`dependentRequired` in the schema). Package size is in `unit`.
- Liter is written as `L`.

### 3.2 Recipe

```json
{ "schemaVersion": 1, "id": "pesto-rosso", "name": "Pesto rosso", "type": "spread",
  "servings": 1, "portionWeight": 400,
  "ingredients": [ { "ingredientId": "garlic", "amount": 0.3 } ],
  "steps": "Oregano and basil are already in the dried tomato oil.\n\nAdd salt and pepper as spices." }
```

- `type`: `main`, `spread` or `other`.
- `servings`: integer ≥ 1, default 1. The ingredient amounts are written for this many people.
- `portionWeight`: optional, display only, in grams.
- `ingredients`: at least one entry. `amount` > 0.
- `steps`: one text with the working steps. Line breaks are kept, paragraphs are separated by an empty line. The app does not number the steps. Numbers, if wanted, are part of the text. The text must not be empty. A recipe with a list of steps is not valid.

### 3.3 Inventory export

```json
{ "schemaVersion": 1, "kind": "inventory", "name": "Example inventory",
  "items": { "onion": 500, "garlic": 1 } }
```

- `name` is required. Amounts are numbers ≥ 0 in the unit of the ingredient. There is no unit field.
- Unknown ids are skipped with a warning when the file is loaded.

### 3.4 Recipe index

`recipes/index.json` lists every recipe id once, sorted. It is generated by `scripts/build-index.js`. The app loads it to know which recipe files to fetch, because a static site cannot list folders.

### 3.5 Plan in the address

The plan is stored in the query string of the page:

```
?p=10&e=Nebu%202027&r=apple-crumble:10@2027-02-27,fried-potatoes:2
```

- `p`: number of people (whole number ≥ 1). Default when missing: 100.
- `e`: event name, URL-encoded, optional.
- `r`: comma-separated rows `recipe-id:portions` with optional `@YYYY-MM-DD`. A recipe can appear several times.

Invalid entries are skipped with a notice. Unknown recipe ids are reported as missing.

## 4. Local storage

All keys are written by `js/storage.js`. Every access is wrapped in `try`/`catch`, so the app still works if storage is unavailable.

| Key | Content |
|---|---|
| `coxi-plan` | Last plan query string. Restored when the main page is opened without a query string. |
| `coxi-inventory` | Current inventory in the export format (`buildInventoryFile`). |
| `coxi-recipes` | Object of saved recipes by id. A saved recipe replaces the repository recipe with the same id. |
| `coxi-ingredients` | Object of saved ingredients by id. Same replacement rule. |

**Delete all local data** (share dialog) removes all four keys.

Not stored: the choice of the detail next to the names on the ingredient page, and the open item of a list.

Merging rule for recipes and ingredients (`mergeRecipes`, `mergeIngredients`): repository entries are taken as they are, saved entries with the same id replace them, and saved entries without a repository counterpart are appended.

Saved recipes with the old list of steps are not converted. They are not accepted any more.

## 5. Modules

### 5.1 Core (`js/core/`, no DOM access)

- **`utils.js`:** `indexById`, `requireIngredient`, locale-aware sorting (`compareText`, `compareNullableText`), `isPlainObject`, `comparableName`, `existingSpelling` and `slugify`. `comparableName` is the one place that defines when two free-text values count as the same: capital letters and all spaces are ignored. It is used for names, categories and shops. `existingSpelling` returns the spelling already in use for a matching value, or the trimmed input if there is none. `slugify` turns a name into an id (accents removed, lowercase, dashes); it is used for recipe ids, ingredient ids and file names. Units are not compared with these functions.
- **`types.js`:** JSDoc typedefs only (`Ingredient`, `Recipe`, `Inventory`, `ShoppingItem`, `ShoppingGroup`, `PriceSummary`).
- **`recipes.js`:**
  - `getServings`, `getScaleFactor(recipe, people)`
  - `calculateNeededAmounts(entries)`: sums `amount × portions / servings` per ingredient, not rounded.
  - `sumAmountsByIngredient(entries, ingredientsById)`: for the sorting list. Returns every ingredient sorted by name, with its total and one entry per planned meal that uses it (`uses`). Each use has the recipe id, name, type and the amount of that meal. Meals are never added up: a recipe planned twice appears twice. The uses are sorted by type (main, spread, other), then by recipe name; meals of the same recipe keep the order of the plan. The types are `IngredientUsage` and `RecipeUse`.
  - `groupIngredientNamesByType`: names per type, used in tests.
  - `changePortionWeight`: exists and is tested, but the UI does not call it.
  - `mergeRecipes`
- **`planner.js`:** `resolvePlan(rows, recipesById)` returns the planned entries and missing ids. `encodePlanUrl` and `parsePlanUrl` convert between rows and the query string.
- **`shopping.js`:** `buildShoppingItems(needed, inventory, ingredientsById)`, `summarizePrices(items, people)`, `groupByShop(items)`.
- **`inventory.js`:** `parseInventory`, `buildInventoryFile`, `DEFAULT_INVENTORY_NAME`.
- **`recipe-editing.js`:** `createUniqueId`, `findIngredientByName`, `validateRecipeDraft`, `resolveNewIngredients`, `buildRecipeFile`, `readRecipeFile`, `scaleFactorForChange`. It re-exports `comparableName` and `slugify` from `utils.js`. A draft row with `newIngredient` (name and unit) is an ingredient that does not exist yet. Rows that name the same new ingredient (compared with `comparableName`) become one row with the amounts added. `steps` is a string.
- **`ingredient-editing.js`:**
  - `validateIngredientDraft(draft, takenIds, existing)`: `existing` is optional and defaults to an empty list; without it the name is not compared.
  - `buildIngredientRecord`, `createIngredientId`, `hasIngredientName`, `createNewIngredient`.
  - `createIngredientsFromDrafts(drafts, ingredients)` returns `created`, `amounts` (the amount to add to the inventory per ingredient id, for new and existing ingredients), `remaining` and `warnings`.
  - `readIngredientFile`, `buildIngredientsFile`, `mergeIngredients`, `isSameIngredient`, `usingRecipes`, `convertRecipeAmounts`, `groupByCategory`, `roundAmount`, `UNCATEGORIZED_TITLE`.
  - `groupByCategory` puts categories with the same comparable value into one group, titled with its alphabetically first spelling, sorts the groups alphabetically and places Uncategorized last.
- **`export-changes.js`:** `buildChangeFiles`. Turns the local recipes, the local ingredients and the stored inventory into the files of a pull request.
- **`format.js`:** number, money, percent and date formatting. Thousands are separated by a space, decimals by a dot. Amounts are shown with up to four decimals, trailing zeros are left out. Money keeps two decimals. Rounding happens only here.
- **`validation.js`:** `validateDataset`, the relation checks between data files.

### 5.2 Pages (`js/pages/`)

Each page is one module that is loaded with `<script type="module">` from its HTML file.

- **`main.js`:** loads the data with `loadAppData`, connects the planner, the inventory import, the share dialog, the calculation and the PDF downloads. Keeps the calculation snapshot that decides when results are hidden. The sorting list is built from `sumAmountsByIngredient`.
- **`inventory.js`:** edits the stored inventory, search, JSON and PDF export, file import. Shows the group Uncategorized always, with its new-ingredient rows, warnings and the buttons "+ New ingredient", "Save new ingredients" and "Discard new ingredients". Creates a `datalist` with the unit suggestions. Saving new rows adds the amounts to the stock.
- **`recipes.js`:** the list by type, the open recipe below its line, a new recipe below the search field. Keeps the id of the open recipe (`openedKey`, "" for a new recipe). Handles the warning for unsaved changes (click on another item, New recipe, leaving the page), the JSON and PDF exports of the rows, the import, and keeps the clicked line in place on the screen (`keepInView`).
- **`ingredients.js`:** the list by category with the chosen detail (`infoSelect`), the editor below the line of the open ingredient, the same warning and placement rules as the recipes page, the discard and delete rules, export, and import with the unit dialog. Saving calls `convertUsage` for a unit change, then stores the record, or deletes it when it equals the repository version.

### 5.3 Shared loader (`js/data.js`)

`loadAppData(prefix)` loads `ingredients/ingredients.json`, `recipes/index.json` and all recipe files, relative to the page (`""` on the main page, `"../"` on subpages). It returns the repository data and the merged data.

### 5.4 Components (`js/ui/`)

- **`dom.js`:** shared browser helpers. `el(tag, className, ...children)` creates an element. `downloadJson(content, name)` downloads JSON in the repository format (two-space indent, final line break). `downloadPdf(definition, name)` creates a pdfMake file. `showNotices(messages)` replaces the list with the id `notices` on the page. No rules here.
- **`planner.js`:** the three sections, rows, recipe suggestion list, date picker, portions. Writes the query string through the page.
- **`results.js`:** the four download buttons in the order Recipes PDF, Shopping list PDF, Ingredient sorting list PDF and Labels PDF, and the price estimate.
- **`share.js`:** share dialog. QR code (SVG generated by qrcode-generator, white background removed), copy, native share, paste, replace confirmation.
- **`inventory-import.js`:** inventory section of the main page.
- **`recipe-editor.js`:** `createRecipeEditor({ onSave, onDiscard })` returns `open`, `check`, `markSaved` and `hasUnsavedChanges`. It fills the form, reads it into a draft and validates it. It does not store anything: `onSave` hands the checked recipe to the page. The discard button is shown only when a discard label is given. The scale button appears when servings or portion weight differ from the base values.
- **`ingredient-editor.js`:** `createIngredientEditor({ onSave, onDiscard })` returns `open`, `showErrors`, `markSaved` and `hasUnsavedChanges`. It contains the unit change panel. On save it checks the name against all other ingredients, applies `existingSpelling` to category and shop, converts the package size only if it was not changed in the form, and hands the ingredient and the factor to the page.
- **`unit-dialog.js`:** `askUnitConversions(changes)` shows the conversion dialog for the import and resolves with one factor per change, or with null. `unitChangeText(factor, recipeNames)` produces the text under a conversion.
- **`fit-input.js`:** sets the width of the title and number fields to their content. The title takes the full width while it has the focus.
- **`reset-data.js`:** the "Delete all local data" button.
- **`export-changes.js`:** the button "Export all local changes" in the share dialog. Shown only when there are local changes.
- **`icon.js`:** `createIcon(name)`, creates an `<svg>` with a `<use>` element that points to a symbol of `icons/sprite.svg`.

### 5.5 Other modules

- **`js/pdf/documents.js`:** all pdfMake definitions (recipes, sorting list, labels, shopping list, inventory). Each function returns a plain object. The caller creates the file with `downloadPdf` from `js/ui/dom.js`.
- **`js/storage.js`:** local storage access, see section 4.
- **`js/pwa.js`:** registers `sw.js` with a path relative to the module.

## 6. Main flows

### 6.1 Planning and calculation

1. The planner reads its rows from the page. Rows without a recognised recipe are ignored.
2. `resolvePlan` turns the rows into entries (recipe, portions, date). Missing ids are reported.
3. `calculateNeededAmounts(entries)` sums the amounts.
4. `buildShoppingItems` subtracts the inventory and computes packages and prices.
5. `summarizePrices` builds the totals.
6. The results are rendered. The page stores a snapshot of people and rows. If the plan or the people change later, the results are hidden. Changing the event name does not hide them. Loading or removing an inventory hides them too.

The plan is written to the address bar and to `coxi-plan` on every change.

### 6.2 Inventory

- The main page loads the stored inventory (`coxi-inventory`) at start, and can load or remove a file.
- The inventory page saves every amount change at once through `saveStoredInventory`. An empty amount removes the entry.
- New ingredients are drafts on the page until "Save new ingredients" is pressed. `createIngredientsFromDrafts` decides what happens to each draft:
  - A complete draft with a new name becomes a new ingredient, saved with `saveLocalIngredient` in `coxi-ingredients`.
  - A draft whose name matches an existing ingredient (`comparableName`) adds its amount to that ingredient, if the unit is the same. A different unit keeps the row with a warning.
  - Several drafts with the same name in one batch become one ingredient, and their amounts are added. Different units keep the rows with a warning.
  - Incomplete drafts (no name or no unit) and invalid amounts stay on the page with a warning.
- The returned `amounts` are added to the stored inventory (`inventory[id] = old + new`). Warnings about drafts are kept in memory until the next save or discard.
- Ids come from `createIngredientId`: the name in ASCII lowercase with dashes (`slugify`), with `-2`, `-3` ... if the id is taken.

### 6.3 Recipe editing

- The editor works on a draft (`RecipeDraft`). A row names an ingredient by its id. If the typed name matches no ingredient, the row carries a `newIngredient` with name and unit.
- The match is done with `findIngredientByName`, which uses `comparableName`. " Bread", "Br ead" and "Bread " find "Bread" without a message.
- `readDraft` drops rows that are completely empty without a message. A row with an amount or a unit but no name is passed to validation, which reports it.
- `check()` in the editor fixes the id on the first check (`createUniqueId` from the name). After that the editor no longer counts this id as taken, so a second save does not report the recipe as a duplicate of itself.
- `validateRecipeDraft` checks the draft. A new ingredient without a unit is an error. Rows that name the same new ingredient must use the same unit. Working steps that are only spaces are an error.
- `resolveNewIngredients` creates the new ingredients (ids from `createIngredientId`) and merges rows that name the same new ingredient, adding their amounts. `buildRecipeFile` writes the file. The steps are trimmed at both ends, inner line breaks are kept.
- The form lists the new ingredients above the save button ("New ingredients: a, b. Created locally when saved."). The list follows typing and choosing a suggestion.
- **Save in this browser** (page: `onSave`) stores the new ingredients in `coxi-ingredients`, stores the recipe in `coxi-recipes`, and closes the editor. A new recipe then appears in the list.
- **Export (JSON, PDF) from a list line:** the saved version is exported. If the open recipe has unsaved changes, `recipeForExport` checks the form, stores the new ingredients and the recipe, calls `markSaved` and keeps the recipe open. If the form has errors, nothing is exported.
- The **discard** button is an icon-only square next to the save button. It is shown only when there is a saved version to revert or delete. Its label is in the `title` and `aria-label`. For a repository recipe it discards the local version, for a local recipe it deletes it.
- The **Scale ingredients** button appears in the heading "Ingredients" when servings or portion weight differ from the base values. Its factor comes from `scaleFactorForChange`. The amounts are multiplied in place, nothing is saved, and the new values become the base.
- Recipe names are not checked for duplicates (see section 12).

### 6.4 Lists, open items and placement

Recipes and ingredients use the same pattern:

- Each line is a `li.list-item` with `data-id` and `data-name`. The toggle button `.list-toggle` carries `aria-expanded` for the open item.
- The editor is one element (`#editor-view`). `placeEditor` moves it below the line of the open item (`item.append`). A new item keeps it below the search field (`searchInput.after`). Without an open item it is hidden.
- `keepInView(key, change)` measures the top of the clicked line before and after a change of the list and scrolls by the difference. The line stays at the same height on the screen.
- `applySearch` hides lines and groups that do not match. The open item stays visible, even if it does not match the search text.
- `canLeave` asks before the open item is closed, when `hasUnsavedChanges` is true. A `beforeunload` listener asks when the page is left. Browsers decide whether the dialog appears, see section 12.

### 6.5 Ingredient editing and unit change

- The editor checks the form with `validateIngredientDraft(draft, null, known)`. The name must not match another ingredient (`comparableName`). The ingredient itself is not a match.
- Category and shop take the spelling already in use (`existingSpelling`).
- If the unit differs from the saved unit, the panel asks for two amounts (both 1 by default). The factor is `new amount / old amount`. Both must be greater than 0.
- The package size is multiplied by the factor only if it is unchanged compared with the saved record. A changed package size is taken as typed.
- On save the page (`onSave` in `js/pages/ingredients.js`):
  1. with a factor, calls `convertUsage`, which multiplies the amounts of the ingredient in every recipe that uses it (`convertRecipeAmounts`, saved as local copies) and the stored inventory amount (`convertStoredInventoryAmount`),
  2. stores the record in `coxi-ingredients`, or deletes the local record if it equals the repository version,
  3. refreshes the lists and closes the editor.
- The package price is never changed by a unit change.
- **Discard** (`onDiscard`) removes the local record of a repository ingredient, or deletes a local ingredient that no recipe uses. It does not convert recipes or the inventory back (see section 12).

### 6.6 Import and export

- **Ingredients:** `readIngredientFile` validates the file, including duplicate names within the file. It does not compare names with the saved ingredients. Ingredients are recognised by their id. Identical entries are not stored locally. Entries whose unit differs from the current unit open the conversion dialog (`askUnitConversions`). **Cancel** stops without changes. **Convert and import** calls `convertUsage` for each change and then stores the entries. An import is refused while the editor has unsaved changes that the user does not leave.
- **Recipes:** `readRecipeFile` validates the file against the rules (steps as text). The valid recipe is saved in `coxi-recipes`. A recipe file with a list of steps is rejected.
- **Inventory:** `parseInventory` validates the file. The inventory is stored as given, without unit checks.
- **Export of the ingredient list:** the complete merged list with `buildIngredientsFile`.

### 6.7 Sharing

- The share link is the current page address with the query string of the plan.
- Pasting a link takes only its query string. The page then reloads with that query string, which replaces the plan. The stored inventory is kept.

### 6.8 Deleting local data

The share dialog button "Delete all local data" asks for confirmation, removes the four storage keys and reloads the main page without query string.

### 6.9 Export of local changes

- `buildChangeFiles` (pure, tested) takes the local recipes, the local ingredients, the complete merged ingredient list and the stored inventory. It returns one file per local recipe (`<id>.json`), `ingredients.json` if there are local ingredients, and `inventory-<name>.json` if an inventory is stored.
- `js/ui/export-changes.js` builds these files when the share dialog is opened and shows the export button only if the list is not empty. The click downloads the files one after another with a 300 ms pause.
- The repository data is only read to build the complete ingredient list. Nothing is written.

## 7. PDF documents

All definitions come from `js/pdf/documents.js` and use A4 portrait. Fonts are Roboto from the vendored `vfs_fonts.js`, so umlauts and the euro sign are available.

- **Recipes PDF (main page and recipe line):** one page per planned row. Amounts scaled by `portions / servings`, shown with up to four decimals. Shows the type, portions, portion weight, date and the working steps as one text, with its line breaks.
- **Shopping list (main page):** groups by shop, columns Ingredient, Needed, In stock, To buy, Packages and an empty square for ticking off. Ends with the price estimate and a note about lower bounds if prices are missing. Amounts with up to four decimals, money with two.
- **Ingredient sorting list (main page):** a table with the header "Ingredient" and "Amount". Every ingredient of the plan is one row in alphabetical order. The name and the total amount are in the row, in normal type. Below the name and below the total, in the same row, one small grey line per planned meal: in the name column `Type: Recipe name` (Main, Spread or Other), in the amount column the amount of that meal. The two columns use the same line structure, so the lines match. Horizontal lines separate the ingredients only. Rows do not break across pages (`dontBreakRows`). The data comes from `sumAmountsByIngredient`. A recipe planned twice shows two lines.
- **Labels:** `LABEL_LAYOUT` sets 2 columns and 6 rows per page. Each label has the recipe name and the sorted, de-duplicated ingredient names separated by `LABEL_SEPARATOR`. Line height is `LABEL_LINE_HEIGHT`. The label size is derived from the page height, not hard-coded.
- **Recipe PDF (recipe line):** one page with the base amounts, file name `recipe-<id>.pdf`.
- **Inventory PDF:** one section per category with the stored amounts.

File names: `recipes-<event>.pdf`, `shopping-list-<event>.pdf`, `sorting-list-<event>.pdf`, `labels-<event>.pdf`, `recipe-<id>.pdf`, `inventory-<name>.pdf`. The event name is slugified (`slugify`) and omitted when empty.

## 8. Service worker and offline use

- `sw.js` is in the project root, so its scope covers the whole app. It is registered by `js/pwa.js` on every page.
- **Install:** stores every file in `SHELL_FILES`, then every recipe file listed in `recipes/index.json`. If one file is missing, the installation fails and the old worker stays active.
- **Fetch:** network first. Every successful response is stored. If the network fails, the stored response is used.
- **Query strings:** page requests (navigation) are stored and read without their query string. That is why a plan in the address works offline.
- **Cache name:** `CACHE_VERSION` (currently `coxi-v2`). Older caches are deleted on activation. The version is changed only when files move or caches must be reset.
- **Rule:** every new JavaScript, CSS or HTML file must be added to `SHELL_FILES`, otherwise it is missing offline. This includes `js/ui/dom.js`, `js/ui/unit-dialog.js`, `js/ui/ingredient-editor.js` and `icons/sprite.svg`.
- The web app manifest (`manifest.webmanifest`) defines the name, colors and icons. The iOS icon is `icons/apple-touch-icon.png`.

## 9. Data check and CI

### 9.1 Scripts

- `npm run validate` runs `scripts/validate-data.js`. It validates `ingredients/ingredients.json`, `inventory/inventory.example.json` and every file in `recipes/` against the schemas. Then it checks the shape of `recipes/index.json` and runs `validateDataset`: duplicate ids, file names that differ from recipe ids, unknown ingredient references, recipes missing in the index and index entries without files.
- `npm run build-index` runs `scripts/build-index.js`, which rewrites `recipes/index.json` from the recipe files.

### 9.2 GitHub Action (`.github/workflows/validate.yaml`)

- Runs on pull requests and on pushes to `main`.
- Steps: checkout (the pull request branch), Node 22, `npm ci`, `npm run build-index`, `npm test`, `npm run validate`.
- For pull requests from the same repository, a commit "Update recipe index" is pushed to the pull request branch if `recipes/index.json` changed. Pull requests from forks get no commit, so their index must be correct before they are opened.
- The workflow has `contents: write` permission for this push.
- Branch protection (required check before merge) is configured on GitHub, not in the repository.

## 10. Tests

Run with `npm test` (Node test runner, `node --test`). Test files in `test/`:

| File | Covers |
|---|---|
| `recipes.test.js` | Scaling, summing, portion change, merging, the sorting list per ingredient with one entry per planned meal (no adding up of meals), steps as text |
| `recipe-scaling.test.js` | `scaleFactorForChange` |
| `recipe-editing.test.js` | Ids, comparable names, validation, new ingredients of a recipe (rows with the same name are summed), steps as text, file reading and building, merging |
| `ingredient-editing.test.js` | Ingredient rules, new ingredients and amounts from the inventory page, file reading, unit conversion of recipes, grouping |
| `name-matching.test.js` | `comparableName` and `existingSpelling` in all places that use them, the name check of the ingredient editor, grouping of categories that differ only in spelling |
| `planner.test.js` | Plan resolution, query string encoding and parsing |
| `shopping.test.js` | Stock subtraction, packages, floating point tolerance, prices, grouping |
| `inventory.test.js` | Inventory file parsing and export |
| `export-changes.test.js` | Files of the local changes: recipes, ingredient list, inventory |
| `inventory-schema.test.js`, `schema.test.js` | JSON Schemas: valid examples and rejected examples, steps as text |
| `validation.test.js`, `validate-script.test.js` | Relation checks, the data check on modified copies |
| `build-index.test.js` | Index generation, committed index matches the files |
| `pdf-documents.test.js` | PDF definitions contain the expected values, including the sorting list with its recipe lines |
| `example-data.test.js` | Example data is consistent, categories contain no commas, control calculation for Apple crumble |

The control example is Apple crumble for 10 people with an empty inventory. The recipe has 320 servings, so the factor is 10 / 320 = 1/32. Only margarine (0.5 kg package for 1.60 €) and vanilla sugar (120 g package for 0.40 €) have price data. The results are:

- value of the food used: 25/24 € (1.0417 €), per person 5/48 €,
- purchase total with whole packages: 2.00 €, per person 0.20 €,
- price known for 2 of 6 ingredients.

## 11. Conventions

- Plain ES modules, JSDoc types, `// @ts-check` at the top of each file.
- All code, comments, data, user-facing texts and error messages are in English.
- Calculations are not rounded. Display rounding happens in `format.js`: amounts with up to four decimals, money with two.
- Missing optional data does not throw. It produces `null` values and a visible "No price" or "Uncategorized" label.
- Business logic goes to `js/core/` and must not touch the DOM.
- Shared browser helpers live in `js/ui/dom.js`. Shared text and id helpers (`comparableName`, `existingSpelling`, `slugify`) live in `js/core/utils.js`. Do not write copies.
- Free-text comparisons use `comparableName` (names, categories, shops). Categories and shops that are typed again take the existing spelling with `existingSpelling`. Units are excluded.

### 11.1 Styles and class names

- `css/style.css` holds the general look: colors, font, base elements, header, text buttons, icon buttons, the round accent icon (`section-icon`), notices, dialog, menu items. It must not contain layout rules for one page.
- `css/app.css` holds the layout and the adjustments of this app. It is loaded after `style.css`.
- Lists and editors use neutral class names that are shared by the recipe and the ingredient page:

| Class | Meaning |
|---|---|
| `list-group` | A group of lines with a heading (one category or one type) |
| `list-item` | One entry of the list (`li`), with `data-id` and `data-name` |
| `list-row` | The row inside a list item (name on the left, detail or actions on the right) |
| `list-toggle` | The name button that opens the editor. `aria-expanded` marks the open item |
| `list-marker` | The small hint "Saved in this browser only" or "Changed in this browser" |
| `list-actions` | The JSON and PDF buttons of a recipe line |
| `list-detail` | The detail next to the name of an ingredient |
| `item-editor` | The editor frame of the open item |
| `item-name` | The name field in the editor |
| `field-grid`, `field` | A grid of labelled fields |
| `form-section` | A section with a heading inside an editor |
| `form-row` | One ingredient row inside the recipe editor |
| `form-unit`, `form-unit-input` | The unit of such a row (text, or a text field for a new ingredient) |
| `form-textarea` | A multi-line text field (working steps) |
| `form-note` | A short note above the save button |
| `editor-actions` | The row with the save button and the optional discard button |
| `discard-button` | The square red icon button that discards or deletes. Shown only when there is something to discard |

- The classes `row-recipe`, `row-portions-input`, `row-delete` and `row-toggle` are still used by the main page (`js/ui/planner.js`). They keep their names until the main page is changed in its own step.
- The `.row` class is the grid of a line. On the main page it has four columns. The list lines override the grid with `.row.list-row`.

## 12. Known issues

- **Discarding a unit change:** if the unit of a repository ingredient was changed with a conversion, "Discard local changes" removes the local record. The recipe amounts and the stored inventory keep the converted values. The unit goes back to the repository unit without a conversion. This is not fixed yet, see `docs/LLM_CONTEXT.md`.
- **Package size with a unit change:** the package size is converted only when it was not changed in the same save. If the user changes both, the package size is stored as typed. This is intended, but the user must check it.
- **Ingredient import does not check names against saved ingredients:** `readIngredientFile` refuses duplicate names within the file only. An imported ingredient with a new id and the name of a saved ingredient is stored as a second ingredient. This is intended for now, because ingredients are recognised by id.
- **Recipe names are not checked for duplicates:** see the open point in `docs/LLM_CONTEXT.md`. The sorting list lists every planned meal, so two recipes with the same name appear as two lines with the same name.
- **Inconsistent name matching:** recipe rows, the inventory and the ingredient editor all use `comparableName`. Units are not compared at all, so "G" and "g" remain different units.
- **Leaving the page with unsaved changes:** `beforeunload` is used for header links, the browser's Back button and closing the tab. Browsers decide whether the dialog is shown. On iOS Safari it may not be shown, and a page restored from the back-forward cache may not ask at all. The in-page checks (another item, New recipe, import) always ask.
- **Saved recipes with a list of steps:** not accepted by the app any more. No migration was written, because the maintainer removed the local data.

Further limitations (no recipe name uniqueness, no update notification for the service worker) are listed in `docs/LLM_CONTEXT.md`.

## 13. Dependencies

- **pdfMake 0.2** (`vendor/pdfmake/`, including its LICENSE file).
- **qrcode-generator** (`vendor/qrcode-generator/`, license text in its README).
- **Bricolage Grotesque** (`fonts/`).
- **ajv** (development only, `package.json`).
