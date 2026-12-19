# Coxi Recipe Calculator: Context for LLMs

This file gives an AI assistant what it needs to change this project safely. It describes the project, the rules, the decisions and the history, and it includes open points and known problems. Read it before you change anything.

> **Developed with AI.** This project was written by Claude (Anthropic), an AI assistant, following prompts from the maintainer, who defined the requirements, tested the app and made the design decisions. Commits that contain AI-written code carry a `Co-authored-by: Claude` trailer.

## 1. What the project is

A static web app (GitHub Pages, no server) that plans cooking for groups. It takes a list of planned recipes with portions and dates, the number of people and an optional stock inventory, and produces:

- summed ingredient amounts, minus the inventory,
- packages to buy and two price figures (value of the food used, purchase total in whole packages),
- four A4 PDFs: recipes, shopping list grouped by shop, sorting list (every ingredient with the planned meals that use it), container labels.

It also contains editors for recipes, ingredients and the inventory, which store changes in the browser. Repository data changes only through pull requests.

The maintainer is not a professional developer. The maintainer wants clean, readable code. Clarity beats extra features. Avoid clever abstractions and unnecessary helper functions, but also avoid one file per function.

**Delivery of changes (maintainer's rule, strict):**

- Always deliver **complete files**, especially for HTML, CSS and JavaScript. This applies to every change, however small.
- Do not give line-by-line changes, "insert after line X", "replace the block that starts with ...", or "add these lines below ...". The maintainer has to find the right place by hand, and that is too much work.
- The only exception is text that is only appended at the end of a file, when nothing else in the file changes.
- Never guess the content of a file that was not provided. If a file is needed and missing, ask the maintainer to upload it. This applies especially to HTML and CSS files.
- Each file goes into its own code block with a language tag and a heading that gives the file path. Documentation files are delivered complete too.
- Before changing a function signature, check every caller and test in the files you have. Tests that call the changed function must be delivered too, or the new parameter must have a default that keeps the old calls working.

## 2. Hard constraints

- **No build step, no bundler, no TypeScript.** Plain ES modules run directly in the browser. Type checking uses JSDoc and `// @ts-check`.
- **No runtime dependencies except the vendored pdfMake and qrcode-generator.** Do not add npm packages to the site. Development dependencies are allowed for tests and checks (currently only `ajv`).
- **Everything in English:** code, comments, UI texts, error messages, data, documentation. The development conversation is in German, the repository is not.
- **Works offline** after the first visit. New files must be listed in `SHELL_FILES` in `sw.js`.
- **No network calls** except loading the app's own static files. No analytics, no external APIs.
- **Privacy:** plan, inventory and local changes stay in the browser (local storage). Only public recipe and ingredient data is in the repository.
- **Mobile and desktop**, including iOS Safari and DuckDuckGo on iOS.
- **GitHub Action must stay YAML.** GitHub only runs workflows from YAML files.
- Keep the **calculation unrounded**. Rounding happens only in display (`format.js`) and in package counts.

## 3. Data model (the rules that matter)

- Units are **free text** (`g`, `kg`, `L`, `ml`, `piece`, `can`, `clove`, `bulb`, ...). There is no enum and no built-in conversion. Each ingredient has exactly one unit, used everywhere: recipes, inventory, shopping list, price. There is no central register of units, and there should not be one. Liter is always written as `L`.
- Conversions only happen through explicit factors when the user changes a unit (see section 6).
- Recipe `servings` (default 1) is the number of people the amounts are written for. Needed amount = `amount × portions / servings`.
- `portionWeight` (g) is optional and display only, unless the user scales with the scale button.
- Recipe `steps` is **one text**, not a list. Line breaks are kept, paragraphs are separated by an empty line. The app does not number the steps. If a recipe needs numbers, the author writes them into the text.
- Ingredient `packageSize` and `packagePrice` must be given together. Missing price data is normal: "-" in the shopping list, the totals become lower bounds.
- Ingredient `category` is free text. The repository uses ten categories that follow the departments of a supermarket: Fruit and vegetables, Dry goods, Tins and jars, Oils and sauces, Spices and seasonings, Baking, Nuts and seeds, Sweets and snacks, Chilled goods, Drinks. Category names contain no commas. The categories are not stored anywhere central. They follow from the ingredients that exist and are listed alphabetically.
- Inventory export: `{ schemaVersion: 1, kind: "inventory", name, items: { id: amount } }`. Name is required, amounts are in the ingredient unit, no unit field.
- Recipe ids and file names match. `recipes/index.json` is generated by `npm run build-index` and updated by the GitHub Action on same-repo pull requests.
- No allergen field. Labels list all ingredients. Allergens are highlighted by hand.
- A recipe can be planned several times, also on the same day. Each planned meal is calculated and shown on its own.
- Ingredient names are unique. Two names that differ only in capital letters or spaces count as the same name (`comparableName`). Categories and shops are compared the same way, and a typed value takes the spelling already in use (`existingSpelling`). Units are never compared this way.
- Ingredients are identified by their id. Two ingredients with different ids stay separate, even if their names look the same.

## 4. Architecture in short

- `js/core/`: pure rules and calculation, no DOM. This is where logic belongs, and it is tested.
- `js/core/utils.js`: shared helpers, including `comparableName`, `existingSpelling` and `slugify`. These are the one definition each of how free text is compared and how names become ids.
- `js/pages/`: one entry module per page. Each page wires components together and owns the list and the open item.
- `js/ui/`: DOM components used by the pages. Editors (`recipe-editor.js`, `ingredient-editor.js`) show and read a form and hand checked data to the page. They store nothing themselves.
- `js/ui/dom.js`: shared browser helpers: `el`, `downloadJson`, `downloadPdf` and `showNotices`. Do not write copies.
- `js/ui/unit-dialog.js`: the conversion dialog used by the ingredient import.
- `js/data.js`: `loadAppData(prefix)` loads repository data and merges local changes. All pages use it.
- `js/storage.js`: the only module that touches `localStorage`. Keys: `coxi-plan`, `coxi-inventory`, `coxi-recipes`, `coxi-ingredients`.
- `js/pdf/documents.js`: all PDF definitions.
- `sw.js`: network first, cache as fallback, navigation requests cached without query string.
- `scripts/`: data check and index generation, run by `npm run validate` and `npm run build-index`.
- `css/style.css` (general look, reusable, no page layouts) and `css/app.css` (layout and screen adjustments). Someone who wants the same look only needs `style.css`.

## 5. Current behavior and decisions

### 5.1 Main page

- Sections Mains, Spreads, Others. Each row: date (weekday button, date input on touch screens), recipe (search with suggestion list, filtered by section type), portions, remove button.
- New rows get the global number of people as portions. Choosing a recipe does not change them.
- Empty rows are ignored. An unrecognised recipe name is marked red and ignored.
- Default people: 100 (`DEFAULT_PEOPLE` in `planner.js`).
- Results are hidden when the plan or the people change (compared with a snapshot), and when an inventory is loaded or removed. The event name does not hide them, because PDFs read it at click time.
- The plan is written to the address and to `coxi-plan`. An address without query string restores the saved plan.
- The header shows the title and the links to the subpages (see 5.2). The share button (share icon, top right) opens the share dialog.
- Share dialog: QR code, copy link, native share (only where supported), paste link, and below them the red buttons "Export all local changes" (only with local changes) and "Delete all local data". There is no "Settings" heading and no page links in the dialog. The dialog title is still "Share plan". The maintainer decided to keep it.
- Pasting replaces the plan only after confirmation. The inventory is not part of links and is never replaced by pasting.
- Results: four PDFs, in the button order Recipes PDF, Shopping list PDF, Ingredient sorting list PDF, Labels PDF. The **ingredient sorting list** shows every ingredient of the plan in alphabetical order with its total. Below each ingredient, in small grey type and not indented, one line per planned meal: the type (Main, Spread, Other), the recipe name and the amount of that meal. Meals are never added up, so the same recipe planned twice shows two lines. Meals are sorted by type, then by name. The lines of the meals stay in the row of their ingredient, and lines between the rows only separate ingredients.

### 5.2 Header and navigation (all pages)

- Every page starts with the same header: the title "Coxi Recipe Calculator" as a link to the main page, and on the right the links Inventory, Recipes and Ingredients with icon and text.
- The header is quiet. Links are at 60 % opacity without a frame and become fully visible on hover. The current page is **not** highlighted. It is marked only with `aria-current="page"` for screen readers.
- Below 36 rem the texts disappear, the icons stay.
- The header is repeated as plain HTML on each page. A shared module would be more effort than benefit at this size.
- The title and the page titles have the same height (3 rem), so the distance below the header is the same on every page.
- Subpages show the symbol of their page in the round accent background (`section-icon app-logo`) instead of the logo. The main page keeps its logo image.
- "Back to plan" does not exist any more. The header replaces it.

### 5.3 Inventory

- Stored in `coxi-inventory` and saved on every change. Export and import as JSON (name in file name), PDF export.
- Main page can load an inventory file and remove it. Inventory editing happens only on the inventory page.
- Inventory files from other people carry no unit information. Their amounts are taken as they are.
- New ingredients can be created on the inventory page, in the section Uncategorized. Rows are drafts until "Save new ingredients" is pressed. Name and unit are required, amount is optional.
- A name that already exists (ignoring case and spaces) is not created again. If the unit is the same, the amount of the row is added to the stock of the existing ingredient. If the unit is different, the row stays on the page with a warning, because amounts in different units cannot be added.
- Several rows with the same name in one batch become one ingredient, and their amounts are added. Different units give a warning.
- A new ingredient gets an id from the name (`createIngredientId`) and no category, package or shop. It is stored locally only, like every other local ingredient.
- Amount changes are saved at once. "Save new ingredients" creates the ingredients and adds their amounts.

### 5.4 Recipes page

- All recipes are listed by type (Mains, Spreads, Others) with search. Each line has the name and the JSON and PDF buttons on the right.
- The name opens the recipe **below its line**. The list stays visible above and below. Another open recipe closes. A second click on the same name closes it. The clicked line keeps its place on the screen.
- A new recipe opens below the search field. There is no line for it in the list.
- The editor contains: name (heading size, not a page title), type, servings, portion weight, ingredients (search with suggestion list, amount, unit), working steps (one text box), and the save button "Save in this browser", which saves and closes the recipe.
- The discard button is an icon-only square in red, next to the save button, with the same height. It is shown only when there is something to discard or delete: "Discard local changes" for repository recipes, "Delete recipe" for local ones. The label is in the tooltip and for screen readers. Without the button the save button takes the full width.
- "Scale ingredients" appears in the heading "Ingredients" when servings or portion weight change and disappears after scaling.
- The JSON and PDF buttons of a line export the **saved** version. If the open recipe has unsaved changes, they are saved first, the recipe stays open, and then the export runs. Form errors stop the export.
- Warnings for unsaved changes: when another recipe is opened, when "New recipe" is pressed, and when the page is left (`beforeunload`). Browsers decide whether the page-leave dialog is shown.
- Recipe rows can name an ingredient that does not exist yet. The unit is then a text field. New ingredients are created when the recipe is saved (`resolveNewIngredients`). A missing unit blocks saving. Rows with the same new name (ignoring case and spaces) become one row, their amounts are added. Different units are an error.
- The id of a recipe is fixed by its first save. Later checks do not count this id as taken.
- Above the save button the form lists the new ingredients: "New ingredients: a, b. Created locally when saved."
- Ingredients created by a recipe are local only ("Saved in this browser only") and must reach the repository through "Export all local changes" and a pull request.
- Import of a recipe file saves it locally. It appears in the list.
- The "Help" button stands next to "Import recipe file" and points to the user guide.

### 5.5 Ingredients page

- All ingredients are listed by category with search. Each line has the name on the left and one detail on the right. The detail is chosen above the list (unit by default, or category, package size, package price, shop). The choice is kept only for this page view and is **not stored**.
- The name opens the editor **below its line**, the same behaviour as the recipes. A new ingredient opens the editor below the search field. The old button at the end of the list is gone.
- The editor contains: name, unit, category, package size, package price, shop, "Save in this browser", and the icon-only red discard button when there is something to discard or delete. The same layout rules as the recipe editor.
- The name check: saving is refused if another ingredient has the same name, compared with `comparableName`.
- Category and shop: if the typed value matches an existing one (`comparableName`), the existing spelling is saved (`existingSpelling`). This happens silently.
- Unit change: the editor shows the conversion panel with two amount fields (both 1 by default). Saving converts the recipes that use the ingredient (local copies), the stored inventory amount, and the package size, but only if the package size was not changed in the same editor. The package price stays. Repository files are not changed.
- Delete only for local ingredients that no recipe uses (message with the recipe names otherwise). Discard for repository ingredients. Both ask first.
- Export: complete `ingredients.json` with all local changes. Import: identical entries are not stored locally; entries with a different unit open the conversion dialog; cancel imports nothing. The import checks names only within the file, and it stores categories and shops as they are in the file.
- No success messages are shown on save or import.
- The old table layout with horizontal scrolling on phones was removed on the maintainer's request. The list has no horizontal scrolling.

### 5.6 Pull request workflow

- Users download a recipe or ingredient file, add it to `recipes/` or `ingredients/ingredients.json`, and open a pull request. The maintainer merges. The Action updates `recipes/index.json` on same-repo pull requests.
- Forks cannot be updated by the Action. Their index must be correct before the pull request is opened.
- Recipe and ingredient imports in the app are local only. They are not merged into the repository.
- The share dialog button "Export all local changes" writes one repository-format file per local change: recipes, the complete ingredient list and the inventory. The inventory file is personal and must not be committed.

### 5.7 Help links

The "Help" buttons on the recipe and ingredient pages point to the public repository on GitHub: `docs/USER_GUIDE.md#changing-and-uploading-recipes` and `#changing-and-uploading-ingredients`. Renaming a heading changes its anchor.

### 5.8 Naming of classes and components

- Lists and editors use neutral names shared by the recipe and the ingredient page: `list-group`, `list-item`, `list-row`, `list-toggle`, `list-marker`, `list-actions`, `list-detail`, `item-editor`, `item-name`, `field-grid`, `form-section`, `form-row`, `form-unit`, `form-unit-input`, `form-textarea`, `form-note`, `editor-actions`, `discard-button`. Use these names for new lists and editors. Do not create page-specific copies.
- `row-recipe`, `row-portions-input`, `row-delete` and `row-toggle` are still used by the main page. They keep their names until the main page is changed in its own step. A possible follow-up: rename them together with `js/ui/planner.js`.

## 6. Unit change: how it works and what it does not do

- A unit change is applied by `convertUsage` in `js/pages/ingredients.js`. It runs when the ingredient is saved in the editor, and after the import dialog. Recipes that use the ingredient are re-read from the merged data, their amounts multiplied, saved as local copies (`convertRecipeAmounts`), and the stored inventory amount is multiplied (`convertStoredInventoryAmount`).
- The package size is multiplied only when it was not changed in the same editor. The package price is never changed.
- Several conversions in a row stack up, because the data is re-read each time.
- The factor is always `new amount / old amount`. Both fields must be greater than 0.

### 6.1 Known bug (not fixed, accepted for now)

**Symptom:** A unit is changed with a conversion, for example `clove → g` with factor 3. The recipe amounts change correctly (2 clove → 6 g). Then "Discard local changes" is pressed for that ingredient. The unit goes back to `clove` without any conversion, so the recipes now say 6 clove where 2 clove were meant. The amounts are wrong.

**Cause:** The discard only removes the local ingredient record. The local recipe copies and the stored inventory keep the converted values, and nothing records which unit the amounts of each recipe are written in.

**Affected flows:** discard of a repository ingredient with a local unit change. "Delete ingredient" is blocked when the ingredient is in use, so it is mainly the discard case.

**Proposed solution, not implemented, discussed with the maintainer:**

1. Store the conversions in the ingredient record: an ordered `unitHistory` of steps `{ from, to, factor }`. Each new conversion appends a step. The current unit is the `to` of the last step.
2. Discard then applies the steps in reverse, each with `1 / factor`, to the recipes and the inventory, and restores the repository unit.
3. Keep a record of the unit each recipe amount is written in, for example a separate local key `coxi-recipe-units`, `{ recipeId: { ingredientId: unit } }`, with the repository unit as default when an entry is missing. Only recipes whose record is still at the old unit are converted, and discard converts a recipe from its recorded unit back to the repository unit. This is needed because a recipe saved after the change is already in the new unit and must not be converted back.
4. Import: if the importing ingredient has a history step whose `from` equals the local unit, the remaining steps can be applied without a dialog. The dialog remains for ingredients without a matching history.
5. Existing local changes without history cannot be reconstructed reliably. A one-time notice would be needed.

**Maintainer decision so far:** the fix is postponed. The bug is documented as known in the user guide and in the technical documentation.

Also note: an ingredient's history is only meaningful if it is kept in the repository file when a user sends the ingredient list to someone else. That is why the proposal puts the history inside the ingredient record.

## 7. Decisions made and why

- **Static site, no backend, GitHub Pages:** keeps hosting free and avoids storing personal planning data on a server.
- **Recipes and ingredients in JSON, one recipe per file:** small, reviewable pull requests and readable diffs. The ingredient list stays in one file so ids are unique.
- **Free-text units, no conversion table:** the maintainer wanted to avoid conversion logic. Units such as `clove` or `bulb` must be possible without changing code.
- **Missing data is allowed:** recipes and calculations must work without portion weight, prices, shops or categories.
- **Inventory in localStorage** (not only as a file): the maintainer wanted it to stay between visits. The file remains the way to share it.
- **Inventory name is required in the file:** so a file has a visible identity on the main page.
- **Plan in the address:** makes plans shareable as links and QR codes, and works with a home screen app through the saved plan.
- **Recipe index generated automatically:** users should not need to edit `recipes/index.json`.
- **Results hide on change instead of recalculating silently:** the maintainer wanted to decide when to recalculate.
- **Datalist replaced by a custom suggestion list** on the main page: shows all options when empty and works on mobile.
- **Date picker overlay only on touch devices:** on iOS, the picker opens only from a tap on the input itself; on desktop, `showPicker()` is used.
- **Network-first service worker:** changes arrive without manual cache version changes. The cache version is only bumped when files move.
- **Shopping list only as PDF** on the main page. The price estimate stays on screen.
- **Print labels per planned row**, so two pots of the same recipe get two labels.
- **Sorting list by ingredient, not by recipe type:** the cook needs to see for each ingredient in which planned meals it is used and how much each meal needs. The earlier list per type hid this.
- **Meals are not added up in the sorting list:** a recipe planned twice is two meals, and the cook cooks them separately. Showing them as two lines keeps each pot traceable.
- **Compact sorting list:** one row per ingredient, with the meals below in small grey type, as the category under the name in the shopping list. Lines between rows only separate ingredients, so the meals read as belonging to their ingredient.
- **Result buttons in the order of use:** Recipes PDF, Shopping list PDF, Ingredient sorting list PDF, Labels PDF. The sorting list is called "Ingredient sorting list" in the interface, to match the document.
- **Thousands separator is a space**, decimals a dot.
- **Rounding only for display:** amounts are shown with up to four decimals, trailing zeros are left out. Money keeps two decimals. The calculation itself is never rounded.
- **English everywhere** in the app, but the maintainer works in German. Keep answers in German when talking to the maintainer, and English in the repository.
- **One comparison for free text, except units:** `comparableName` ignores capital letters and all spaces. Small typing mistakes therefore do not create duplicates. Units are excluded because there is no central list of units and none should exist.
- **Existing spelling wins for categories and shops:** `existingSpelling` is used silently, instead of a warning.
- **Refusing a duplicate name in the ingredient editor:** a second ingredient with the same name would make the recipe matching ambiguous.
- **Adding amounts instead of warning about existing names on the inventory page and in recipes:** a name that exists with the same unit is the same ingredient. A warning is shown only when the units differ.
- **Import does not compare names, categories or shops:** ingredients are identified by id.
- **Working steps as one text:** numbers, if wanted, are written by the author into the text. Existing recipes were converted once with a script that joined the steps with an empty line.
- **Categories follow supermarket departments and are derived from the ingredients:** the categories are not stored in the code or in the data, and they are sorted alphabetically.
- **Recipe id is fixed after the first save:** a later check must not count the id of the recipe itself as a taken id.
- **Lists instead of separate windows (recipes and ingredients):** the open item unfolds below its line, the list stays visible, and the clicked line keeps its place on the screen. The maintainer rejected a split screen and a separate row for "New recipe".
- **Save closes the editor:** after "Save in this browser" the item is closed. For a new recipe the saved item appears in the list.
- **Export from the list uses the saved version:** the JSON and PDF buttons of a line export what is stored. An open recipe with changes is saved first, so the export is never out of date.
- **Discard as an icon next to the save button:** the same height and width as the save button, red, light icon. It is shown only when there is something to discard, so the save button can use the full width.
- **Detail next to the name is not stored:** it is a view choice of one page visit.
- **Ingredient editor instead of a table:** the table needed horizontal scrolling on phones, which the maintainer rejected. The list with the editor below the line works on small screens without scrolling.
- **Package size is converted only when unchanged in the editor:** a deliberate change of the package size in the same save is taken as typed.
- **Header links instead of a settings menu for subpages:** the most used navigation is always visible, and the main page stays uncluttered. The current page is not highlighted, to keep the header quiet.
- **Unsaved changes are protected:** the in-page checks (another item, New recipe, import) always ask. The page-leave check uses `beforeunload`, which browsers may ignore.

## 8. Rejected or dropped ideas

- TypeScript and any build step (rejected: too much infrastructure for the maintainer).
- A unit enum in the schema (rejected: units must be free).
- A central register of units (rejected: units must stay free, so there is no list to check against).
- A central list of ingredient categories (rejected: categories follow from the ingredients, so they change with them).
- Alphabetical order by shopping route for the categories (rejected: the order must not depend on a fixed list).
- Unit conversion tables per ingredient (rejected, see 5.5 and 6).
- An allergen field (rejected: the same recipe may be prepared with different allergens, the maintainer marks them by hand).
- Compressed query strings for inventories (rejected: inventory goes into a file).
- A JSON format for the GitHub Action (not possible, GitHub reads only YAML).
- Lighthouse "Installable" check (removed from recent Chrome versions, the DevTools Application panel is used instead).
- Spin buttons on number fields (removed, typing is enough).
- A dropdown for recipes (replaced by a searchable suggestion list).
- A hint text inside each new-ingredient row (replaced by one note above the save button).
- A ZIP file for "Export all local changes" (not done yet, the files are downloaded one after another).
- A warning when a category or shop is typed in a different spelling (rejected: the existing spelling is used silently instead).
- Numbered working steps in the app (removed: the text is free, and numbers are written by the author if wanted).
- A hint under the working steps text box about paragraphs (removed on the maintainer's request).
- A split screen for the recipes page with the list on the left and the recipe on the right (rejected by the maintainer; the item opens below its line instead).
- A separate line "New recipe" at the top of the list (rejected; the editor appears below the search field).
- A table for the ingredients with horizontal scrolling on phones (rejected; replaced by the list with the editor below the line).
- A "Save changes" button for the whole ingredient table (replaced by the per-item editor with "Save in this browser").
- A separate dialog for the unit change in the ingredient editor (replaced by the panel in the editor; the dialog is kept only for the import).
- Storing the choice of the detail next to the names (rejected by the maintainer).
- A "Settings" heading and page links inside the share dialog (moved to the header).
- A download button for the recipe inside the editor (replaced by JSON and PDF in the line of the list).
- The sorting list grouped by recipe type with one amount per type (replaced by the list per ingredient with the planned meals below it).
- Adding up the amounts of the same recipe planned several times in the sorting list (rejected by the maintainer; every planned meal is its own line).
- An indented list of meals below each ingredient in the sorting list (replaced by small grey lines without indent, as the category in the shopping list).

## 9. Differences from the original specification

The first specification (`docs/PROJECT_SPECIFICATION.md`) is kept unchanged on the maintainer's request. It is no longer updated. This list records the deviations for future reference:

- Data is in top-level folders (`ingredients/`, `recipes/`, `inventory/`), not in `data/`.
- The inventory is also kept in `localStorage`, and inventories carry a `name`.
- Ingredient edits and recipe edits are kept in the browser immediately, not only as files. Saving is explicit per item.
- The recipe index is generated and committed by the GitHub Action.
- The service worker uses network first. The reminder to bump the cache version in the validation action was not implemented.
- The workflow file is `validate.yaml`.
- Shopping list is not displayed on the main page, only as PDF.
- Unit conversion on changes is a feature (it was not in the original spec).
- Inventory unit conversion happens only for the stored inventory on the same device.
- Recipe working steps are one text, not a list (the spec's recipe example uses a list).
- Labels are 2 columns and 6 rows per page (the spec says 2 × 4).
- Amounts are displayed with up to four decimals (the spec says rounding only for prices and package counts).
- The sorting list shows each ingredient with the planned meals that use it (the spec says names grouped by recipe type).

## 10. Open points

These are not decided or not implemented. Ask the maintainer before you build any of them:

1. **Discarding a unit conversion (section 6.1).** The proposed solution is above.
2. **Recipe names are not unique per type.** The plan finds recipes by name within a section. Two recipes with the same name in one section make the choice ambiguous. The recipe editor does not check recipe names yet. The maintainer has not decided whether to validate this in the data check or in the editor. The sorting list shows every planned meal, so two recipes with the same name appear as two lines with the same name.
3. **Inventory files from others have no units.** An inventory exported in a different unit is taken as it is. Possible fixes: add a unit to inventory entries, or check against ingredient units on import.
4. **Service worker updates are silent.** There is no message that a new version is available.
5. **Cache version reminder** in the validation action was planned and not implemented.
6. **Home screen apps on iOS** have a separate storage, so the plan and inventory do not appear there unless they are shared again.
7. **Allergens** are marked by hand on the labels. A future allergen field was discussed and dropped for now.
8. **Recipes with the same ingredient in different units** from two separate imports are not reconciled. The unit history proposal would handle this.
9. **Calculation of a changed portion weight in the core** (`changePortionWeight`) is tested but not used by the UI. It can be removed or used.
10. **Shopping list on screen** was removed by the maintainer. It may come back as an option, but no decision was made.
11. **Ingredient import does not warn about similar names.** `readIngredientFile` checks duplicates within the file only. The maintainer has not decided whether the import should warn.
12. **Class names of the main page.** `row-recipe`, `row-portions-input`, `row-delete` and `row-toggle` should get neutral names like the lists. This needs a change of `js/ui/planner.js` and the main page.
13. **Warning on page leave.** Its reliability on iOS Safari is not confirmed. The maintainer should check it on an iPhone. If it is unreliable, a visible hint or an auto-save option would be the alternative.
14. **Persisting the detail choice** of the ingredient list was rejected by the maintainer for now.

## 11. Checklist for changes

1. Read the relevant module in `js/core/` first. Put rules there, not in the page.
2. Keep the calculation unrounded. Round only for display (amounts up to four decimals, money two decimals).
3. Use English for everything you write, including comments and messages.
4. New file: add it to `SHELL_FILES` in `sw.js`. Moving files: bump `CACHE_VERSION`.
5. New or changed data rule: update the JSON Schema and the matching rules in `js/core/`, then add tests.
6. Changed data files: run `npm run build-index` if recipes changed, then `npm test` and `npm run validate`.
7. Changed styles: general look in `style.css`, screen-specific rules in `app.css`. Use the neutral list and editor classes (section 5.8) for new lists and editors.
8. No new runtime dependencies, no build step, no external network requests.
9. Icons: add new icons as a `<symbol>` to `icons/sprite.svg`, with the stroke attributes of the other symbols. HTML pages reference them with `<svg class="icon"><use href="icons/sprite.svg#name"/></svg>` (`../icons/...` on subpages). In JavaScript, use `createIcon(name)` from `js/ui/icon.js`. Do not inline SVG paths, and do not use icon characters such as + or × in button text.
10. Do not store personal calculation data in the repository.
11. Name comparisons: use `comparableName` and, for categories and shops, `existingSpelling`, both from `js/core/utils.js`. Do not write a second version, and do not use them for units.
12. Changing a function signature: check all callers and tests that you have. Either deliver them too, or give the new parameter a default value. Example: `sumAmountsByType` was replaced by `sumAmountsByIngredient`; its callers (`main.js`) and tests (`recipes.test.js`) were updated together.
13. Shared browser helpers (`el`, `downloadJson`, `downloadPdf`, `showNotices`) live in `js/ui/dom.js`. Shared name and id helpers live in `js/core/utils.js`.
14. Editors store nothing themselves. They hand checked data to the page, which stores it, converts and closes the editor.
15. Every list item with an editor keeps the placement rules: the editor below the line, `keepInView` for changes, `canLeave` before closing with unsaved changes.
16. Update the documentation files only as the maintainer asks. The three user and developer documents describe the current state. This file may also describe open points and history. `docs/PROJECT_SPECIFICATION.md` is not updated any more.
17. **Deliver complete files** (see section 1). Never give partial snippets, insertion instructions or "replace this block" instructions for HTML, CSS or JavaScript, and never guess the content of a file that was not provided. Ask for the file instead.

## 12. Commands

```bash
npm ci              # install development dependencies
npm test            # all automated tests
npm run validate    # validate data files and their relations
npm run build-index # rewrite recipes/index.json from the recipe files
```

Local preview: `python3 -m http.server 8000` in the project root, then open `http://localhost:8000`.

## 13. Complete repository file list

```
.github/workflows/validate.yaml
.gitignore
.nojekyll
README.md
css/app.css
css/style.css
docs/LLM_CONTEXT.md
docs/PROJECT_SPECIFICATION.md
docs/TECH_DOCS.md
docs/USER_GUIDE.md
fonts/BricolageGrotesque-Variable.woff2
icons/apple-touch-icon.png
icons/icon.svg
icons/sprite.svg
index.html
ingredients/index.html
ingredients/ingredients.json
inventory/index.html
inventory/inventory.example.json
js/core/export-changes.js
js/core/format.js
js/core/ingredient-editing.js
js/core/inventory.js
js/core/planner.js
js/core/recipe-editing.js
js/core/recipes.js
js/core/shopping.js
js/core/types.js
js/core/utils.js
js/core/validation.js
js/data.js
js/pages/ingredients.js
js/pages/inventory.js
js/pages/main.js
js/pages/recipes.js
js/pdf/documents.js
js/pwa.js
js/storage.js
js/ui/dom.js
js/ui/export-changes.js
js/ui/fit-input.js
js/ui/icon.js
js/ui/ingredient-editor.js
js/ui/inventory-import.js
js/ui/planner.js
js/ui/recipe-editor.js
js/ui/reset-data.js
js/ui/results.js
js/ui/share.js
js/ui/unit-dialog.js
manifest.webmanifest
package-lock.json
package.json
recipes/apple-crumble.json
recipes/baba-ganoush.json
recipes/brew-bites-goulash.json
recipes/fried-potatoes.json
recipes/herb-butter.json
recipes/hummus-green.json
recipes/hummus-neutral.json
recipes/hummus-red.json
recipes/index.html
recipes/index.json
recipes/pasta-bolognese.json
recipes/pesto-rosso.json
recipes/spekulatius-spread.json
recipes/tomato-butter.json
recipes/vege-don.json
schemas/ingredients.schema.json
schemas/inventory.schema.json
schemas/recipe.schema.json
scripts/build-index.js
scripts/validate-data.js
sw.js
test/build-index.test.js
test/example-data.test.js
test/export-changes.test.js
test/ingredient-editing.test.js
test/inventory-schema.test.js
test/inventory.test.js
test/name-matching.test.js
test/pdf-documents.test.js
test/planner.test.js
test/recipe-editing.test.js
test/recipe-scaling.test.js
test/recipes.test.js
test/schema.test.js
test/shopping.test.js
test/validate-script.test.js
test/validation.test.js
vendor/pdfmake/LICENSE
vendor/pdfmake/pdfmake.min.js
vendor/pdfmake/vfs_fonts.js
vendor/qrcode-generator/README.md
vendor/qrcode-generator/qrcode.js
```
