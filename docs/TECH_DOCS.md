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
| `index.html` | Main page: plan, inventory import, calculation, downloads, settings dialog. |
| `inventory/index.html` | Inventory page. |
| `recipes/index.html` | Recipe page. |
| `ingredients/index.html` | Ingredient page. |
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
| `docs/` | Documentation. |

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
- `steps`: one text with the working steps. Line breaks inside the text are kept, paragraphs are separated by an empty line. The app does not number the steps. Numbers, if wanted, are part of the text. The text must not be empty.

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

**Delete all local data** (settings menu) removes all four keys.

Merging rule for recipes and ingredients (`mergeRecipes`, `mergeIngredients`): repository entries are taken as they are, saved entries with the same id replace them, and saved entries without a repository counterpart are appended.

Saved recipes from before the change to one text for the steps are not converted. The maintainer removed all local data.

## 5. Modules

### 5.1 Core (`js/core/`, no DOM access)

- **`utils.js`:** `indexById`, `requireIngredient`, locale-aware sorting (`compareText`, `compareNullableText`), `isPlainObject`, `comparableName`, `existingSpelling` and `slugify`. `comparableName` is the one place that defines when two free-text values count as the same: capital letters and all spaces are ignored. It is used for names, categories and shops. `existingSpelling` returns the spelling already in use for a matching value, or the trimmed input if there is none. `slugify` turns a name into an id (accents removed, lowercase, dashes); it is used for recipe ids, ingredient ids and file names. Units are not compared with these functions.
- **`types.js`:** JSDoc typedefs only (`Ingredient`, `Recipe`, `Inventory`, `ShoppingItem`, `ShoppingGroup`, `PriceSummary`).
- **`recipes.js`:**
  - `getServings`, `getScaleFactor(recipe, people)`
  - `calculateNeededAmounts(entries)`: sums `amount × portions / servings` per ingredient, not rounded.
  - `sumAmountsByType(entries, ingredientsById)`: amounts per recipe type, for the sorting list.
  - `groupIngredientNamesByType`: names per type, used in tests.
  - `changePortionWeight`: exists and is tested, but the UI does not call it.
  - `mergeRecipes`
- **`planner.js`:** `resolvePlan(rows, recipesById)` returns the planned entries and missing ids. `encodePlanUrl` and `parsePlanUrl` convert between rows and the query string.
- **`shopping.js`:**
  - `buildShoppingItems(needed, inventory, ingredientsById)`
  - `summarizePrices(items, people)`
  - `groupByShop(items)`
- **`inventory.js`:** `parseInventory`, `buildInventoryFile`, `DEFAULT_INVENTORY_NAME`.
- **`recipe-editing.js`:** `createUniqueId`, `findIngredientByName`, `validateRecipeDraft`, `resolveNewIngredients`, `buildRecipeFile`, `readRecipeFile`, `scaleFactorForChange`. It re-exports `comparableName` and `slugify` from `utils.js`, so the recipe editor and the tests import them from here. A draft row with `newIngredient` (name and unit) is an ingredient that does not exist yet.
- **`ingredient-editing.js`:** `validateIngredientDraft(draft, takenIds, existing)`, where `existing` is optional and defaults to an empty list; without it the name is not compared. Also `buildIngredientRecord`, `createIngredientId`, `hasIngredientName`, `createNewIngredient`, `createIngredientsFromDrafts`, `readIngredientFile`, `buildIngredientsFile`, `mergeIngredients`, `isSameIngredient`, `usingRecipes`, `convertRecipeAmounts`, `groupByCategory`, `roundAmount`, `UNCATEGORIZED_TITLE`. `groupByCategory` puts categories with the same comparable value into one group, titled with its alphabetically first spelling, and places Uncategorized last. `createIngredientsFromDrafts` returns the created ingredients and an `amounts` record: the amount to add to the inventory per ingredient id, for new and for existing ingredients.
- **`export-changes.js`:** `buildChangeFiles`. Turns the local recipes, the local ingredients and the stored inventory into the files of a pull request.
- **`format.js`:** number, money, percent and date formatting. Thousands are separated by a space, decimals by a dot. Amounts are shown with up to four decimals, trailing zeros are left out. Money keeps two decimals. Rounding happens only here, never in the calculation.
- **`validation.js`:** `validateDataset`, the relation checks between data files.

### 5.2 Pages (`js/pages/`)

Each page is one module that is loaded with `<script type="module">` from its HTML file.

- **`main.js`:** loads the data with `loadAppData`, connects the planner, the inventory import, the share dialog, the calculation and the PDF downloads. Keeps the calculation snapshot that decides when results are hidden.
- **`inventory.js`:** edits the stored inventory, search, JSON and PDF export, file import. Shows the group Uncategorized always, with its new-ingredient rows, their warnings and the buttons "+ New ingredient", "Save new ingredients" and "Discard new ingredients" below the existing ingredients. Creates a `datalist` with the unit suggestions in the page itself. When new rows are saved, the amounts are added to the stock.
- **`recipes.js`:** list, search, JSON and PDF per recipe, new recipe, import, editor integration. Saves the ingredients that the editor creates, both on save and on download.
- **`ingredients.js`:** list, search, editor integration, export, import with unit conversion dialog, discard and delete rules. The import checks names only within the file, not against the saved ingredients (see section 12). Categories and shops in an imported file are stored as they are.

### 5.3 Shared loader (`js/data.js`)

`loadAppData(prefix)` loads `ingredients/ingredients.json`, `recipes/index.json` and all recipe files, relative to the page (`""` on the main page, `"../"` on subpages). It returns the repository data and the merged data.

### 5.4 Components (`js/ui/`)

- **`dom.js`:** shared browser helpers. `el(tag, className, ...children)` creates an element. `downloadJson(content, name)` downloads JSON in the repository format (two-space indent, final line break). `downloadPdf(definition, name)` creates a pdfMake file. `showNotices(messages)` replaces the list with the id `notices` on the page. No rules here.
- **`planner.js`:** the three sections, rows, recipe suggestion list, date picker, portions. Writes the query string through the page.
- **`results.js`:** the four download buttons and the price estimate.
- **`share.js`:** settings dialog. QR code (SVG generated by qrcode-generator, white background removed), copy, native share, paste, replace confirmation.
- **`inventory-import.js`:** inventory section of the main page.
- **`recipe-editor.js`:** recipe form, scale button, ingredient rows, working steps as one text box, validation messages. A row whose name matches no ingredient is a new ingredient: its unit becomes a text field. Above the save button the form lists the new ingredients, and the list is updated when a suggestion is chosen. New ingredients are created on save and download (`resolveNewIngredients`). The id of the recipe is fixed after the first successful save or download.
- **`ingredient-editor.js`:** ingredient form, unit conversion panel, and the conversion dialog used by the import (`askUnitConversions`). On save it checks the name against all other ingredients (`validateIngredientDraft`). Category and shop take the spelling already in use (`existingSpelling`).
- **`fit-input.js`:** sets the width of the title and number fields to their content. The title takes the full width while it has the focus.
- **`reset-data.js`:** the "Delete all local data" button.
- **`export-changes.js`:** the button "Export all local changes" in the settings dialog. Shown only when there are local changes. Downloads the files of `buildChangeFiles` one after another.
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
- The inventory page saves every change at once through `saveStoredInventory`. An empty amount removes the entry.
- New ingredients are drafts on the page until "Save new ingredients" is pressed. `createIngredientsFromDrafts` decides what happens to each draft:
  - A complete draft with a new name becomes a new ingredient, saved with `saveLocalIngredient` in `coxi-ingredients`.
  - A draft whose name matches an existing ingredient (`comparableName`) adds its amount to that ingredient, if the unit is the same. A different unit keeps the row with a warning.
  - Several drafts with the same name in one batch become one ingredient, and their amounts are added. Different units keep the rows with a warning.
  - Incomplete drafts (no name or no unit) and invalid amounts stay on the page with a warning.
- The amounts are added to the stored inventory (`inventory[id] = old + new`). Warnings about drafts are kept in memory until the next save or discard.
- Ids come from `createIngredientId`: the name in ASCII lowercase with dashes (`slugify`), with `-2`, `-3` ... if the id is taken.

### 6.3 Recipe editing

- The editor works on a draft (`RecipeDraft`). A row names an ingredient by its id. If the typed name matches no ingredient, the row carries a `newIngredient` with name and unit.
- The match is done with `findIngredientByName`, which uses `comparableName`. " Bread", "Br ead" and "Bread " find "Bread" without a message.
- The working steps are one text (`steps`). The form trims the text at both ends when the file is built. Line breaks inside it are kept.
- `readDraft` in the form drops rows that are completely empty (no name, unit or amount) without a message. A row with an amount or a unit but no name is passed to validation, which reports it.
- `validateRecipeDraft` checks the draft. A new ingredient without a unit is an error, and the recipe is not saved in that case. Rows that name the same new ingredient (compared with `comparableName`) must use the same unit. Working steps that are only spaces are an error.
- The first successful save or download fixes the id, made from the name with `createUniqueId`. After that, the editor no longer checks the id against the taken ids, so a second save or download does not report the recipe as a duplicate of itself.
- `resolveNewIngredients` runs after validation. It creates the new ingredients with `createNewIngredient` (ids from `createIngredientId`, numbered when taken). Rows that name the same new ingredient (compared with `comparableName`) become one row: they share the ingredient and their amounts are added. Then `buildRecipeFile` writes the file.
- Above the save button the form lists the new ingredients, as "New ingredients: a, b. Created locally when saved." (`updateNewIngredientNote`). The list is updated while the form changes, including when a suggestion is chosen. Names are listed once, regardless of case and spaces.
- **Save in this browser** stores the recipe in `coxi-recipes` and the new ingredients in `coxi-ingredients`. **Download recipe file** downloads `<id>.json` and stores the new ingredients too, without storing the recipe. The message above the button does not mention this download behaviour, but it still applies.
- The **Scale ingredients** button appears when servings or portion weight differ from the base values of the form. Its factor comes from `scaleFactorForChange`. The amounts are multiplied in place, nothing is saved, and the new values become the base.
- Recipe names are not checked for duplicates (see section 12).

### 6.4 Ingredient editing and unit change

- The ingredient editor validates with `validateIngredientDraft(draft, takenIds, existing)` and stores the record in `coxi-ingredients`.
- **Name check:** a name that matches another ingredient (`comparableName`) is refused with a message. The ingredient itself is not a match, so it can be saved, renamed to its own spelling, or get a new unit.
- **Category and shop:** on save, a category or shop that matches an existing one (`comparableName`) takes the spelling that is already in use (`existingSpelling`). The value is not refused. Categories that match are shown as one group (see `groupByCategory`).
- The unit is not part of the name check. Units are free text and there is no central list of them.
- If the unit differs from the saved unit, the panel asks for two amounts (both 1 by default). The factor is `new amount / old amount`.
- On save with a factor, the page (`convertUsage`):
  1. multiplies the amounts of the ingredient in every recipe that uses it (saved as local recipe copies, `convertRecipeAmounts`),
  2. multiplies the stored inventory amount (`convertStoredInventoryAmount`),
  3. multiplies the package size. The package price is not changed.
- Repository recipes are not changed. The changes are local copies.

### 6.5 Import and export

- **Ingredients:** `readIngredientFile` validates the file, including duplicate names within the file. It does not compare names with the ingredients already saved, and it does not change categories or shops. Ingredients are recognised by their id: an imported ingredient with a new id stays a separate ingredient, even if its name matches a saved one. Entries identical to the repository version are not stored locally. Entries whose unit differs from the current unit open the conversion dialog. **Cancel import** stops without changes. **Convert and import** applies the factors through `convertUsage`, then stores the entries.
- **Recipes:** `readRecipeFile` validates the file against the rules (steps as text). The valid recipe is saved in `coxi-recipes`. A recipe file with the old list of steps is rejected.
- **Inventory:** `parseInventory` validates the file. The inventory is stored as given, without unit checks.

### 6.6 Sharing

- The share link is the current page address with the query string of the plan.
- Pasting a link takes only its query string. The page then reloads with that query string, which replaces the plan. The stored inventory is kept.

### 6.7 Deleting local data

The settings button "Delete all local data" asks for confirmation, removes the four storage keys (`coxi-plan`, `coxi-inventory`, `coxi-recipes`, `coxi-ingredients`) and reloads the main page without query string.

### 6.8 Export of local changes

- `buildChangeFiles` (pure, tested) takes the local recipes, the local ingredients, the complete merged ingredient list and the stored inventory. It returns one file per local recipe (`<id>.json`), `ingredients.json` if there are local ingredients, and `inventory-<name>.json` if an inventory is stored.
- `js/ui/export-changes.js` builds these files when the settings button is pressed and shows the export button only if the list is not empty. The click downloads the files one after another with a 300 ms pause.
- The repository data is only read to build the complete ingredient list. Nothing is written.

## 7. PDF documents

All definitions come from `js/pdf/documents.js` and use A4 portrait. Fonts are Roboto from the vendored `vfs_fonts.js`, so umlauts and the euro sign are available.

- **Recipes PDF (main page):** one page per planned row. Amounts scaled by `portions / servings`, shown with up to four decimals. Shows the type, portions, portion weight, date and the working steps as one text, with its line breaks.
- **Recipe PDF (recipe page):** one page with the base amounts.
- **Sorting list:** three sections (Mains, Spreads, Others), each with name and summed amount.
- **Labels:** `LABEL_LAYOUT` sets 2 columns and 6 rows per page. Each label has the recipe name and the sorted, de-duplicated ingredient names separated by `LABEL_SEPARATOR`. Line height is `LABEL_LINE_HEIGHT`. The label size is derived from the page height, not hard-coded.
- **Shopping list:** groups by shop, columns Ingredient, Needed, In stock, To buy, Packages and an empty square for ticking off. Ends with the price estimate and a note about lower bounds if prices are missing. Amounts are shown with up to four decimals, money with two.
- **Inventory PDF:** one section per category with the stored amounts.

File names: `recipes-<event>.pdf`, `sorting-list-<event>.pdf`, `labels-<event>.pdf`, `shopping-list-<event>.pdf`, `inventory-<name>.pdf`. The event name is slugified (`slugify`) and omitted when empty.

## 8. Service worker and offline use

- `sw.js` is in the project root, so its scope covers the whole app. It is registered by `js/pwa.js` on every page.
- **Install:** stores every file in `SHELL_FILES`, then every recipe file listed in `recipes/index.json`. If one file is missing, the installation fails and the old worker stays active.
- **Fetch:** network first. Every successful response is stored. If the network fails, the stored response is used.
- **Query strings:** page requests (navigation) are stored and read without their query string. That is why a plan in the address works offline.
- **Cache name:** `CACHE_VERSION` (currently `coxi-v2`). Older caches are deleted on activation. The version is changed only when files move or caches must be reset.
- **Rule:** every new JavaScript, CSS or HTML file must be added to `SHELL_FILES`, otherwise it is missing offline. `js/ui/dom.js` is listed there.
- `icons/sprite.svg` and `js/ui/icon.js` are listed in `SHELL_FILES` too.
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
| `recipes.test.js` | Scaling, summing, portion change, merging, sums per type |
| `recipe-scaling.test.js` | `scaleFactorForChange` |
| `recipe-editing.test.js` | Ids, comparable names, validation, new ingredients of a recipe (including the summing of rows with the same name), steps as text, file reading and building, merging |
| `ingredient-editing.test.js` | Ingredient rules, new ingredients and amounts from the inventory page, file reading, unit conversion of recipes, grouping |
| `name-matching.test.js` | `comparableName` and `existingSpelling` in all places that use them, the name check of the ingredient editor, grouping of categories that differ only in spelling |
| `planner.test.js` | Plan resolution, query string encoding and parsing |
| `shopping.test.js` | Stock subtraction, packages, floating point tolerance, prices, grouping |
| `inventory.test.js` | Inventory file parsing and export |
| `export-changes.test.js` | Files of the local changes: recipes, ingredient list, inventory |
| `inventory-schema.test.js`, `schema.test.js` | JSON Schemas: valid examples and rejected examples, steps as text |
| `validation.test.js`, `validate-script.test.js` | Relation checks, the data check on modified copies |
| `build-index.test.js` | Index generation, committed index matches the files |
| `pdf-documents.test.js` | PDF definitions contain the expected values |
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
- Free-text comparisons use `comparableName` from `js/core/utils.js` (names, categories, shops). Categories and shops that are typed again take the existing spelling with `existingSpelling`. Units are excluded.
- Styles: `style.css` holds the general look only. Layout and page-specific rules go to `app.css`.

## 12. Known issues

- **Discarding a unit conversion:** if an ingredient's unit was changed with a conversion, "Discard local changes" restores the repository unit without converting the recipe amounts back. The recipe amounts then stay in the converted unit. The problem is not fixed yet.
- **Changing ingredient unit and package size:** if an ingredient's unit is changed with a scaling conversion, the package size is scaled as well, but only after saving the changes. When users edit an ingredient unit, they may also adapt the package size without being notified that this happens automatically when saving the changes. The problem is not fixed yet.
- **Ingredient import does not check names against saved ingredients:** `readIngredientFile` refuses duplicate names within the file only. An imported ingredient with a new id and the name of a saved ingredient is stored as a second ingredient. This is intended for now, because ingredients are recognised by id. Not decided yet whether the import should warn.
- **Recipe names are not checked for duplicates:** see the open point in `docs/LLM_CONTEXT.md`.
- **Inconsistent name matching:** recipe rows, the inventory and the ingredient editor all use `comparableName`, so they now agree. Units are not compared at all, so "G" and "g" remain different units.
- **Saved recipes before the change to one text:** recipes that were saved in this browser with a list of steps are not accepted by the app any more. The maintainer removed the local data, so no migration was written.

Further limitations (no recipe name uniqueness, no update notification for the service worker) are listed in `docs/LLM_CONTEXT.md`.

## 13. Dependencies

- **pdfMake 0.2** (`vendor/pdfmake/`, including its LICENSE file).
- **qrcode-generator** (`vendor/qrcode-generator/`, license text in its README).
- **Bricolage Grotesque** (`fonts/`).
- **ajv** (development only, `package.json`).
