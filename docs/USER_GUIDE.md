# Coxi Recipe Calculator: User guide

The Coxi Recipe Calculator helps you plan meals for a group. You choose recipes and the number of people, and the app tells you how much of each ingredient you need, what you already have, what to buy and what it costs. It also prints the documents you need in the kitchen.

> **Developed with AI.** This project was written by Claude (Anthropic), an AI assistant, following prompts from the maintainer, who defined the requirements, tested the app and made the design decisions.

The app is published with GitHub Pages at [https://noxmain.github.io/coxi-recipe-calculator](https://noxmain.github.io/coxi-recipe-calculator/).

## Opening the app

Open the app address in any modern browser, on a computer or a phone.

**Install it on a phone (optional):**

- **iPhone (Safari):** Share button → "Add to Home Screen".
- **Android (Chrome):** Menu (⋮) → "Install app".

After the first visit with internet access, the app also works without internet.

**Important:** Your plan, your inventory and your own changes to recipes and ingredients are stored in the browser on this device only. A home screen app and the normal browser (for example Safari) have separate storage on iPhones. Use the share function or an exported file to move your data between them.

## Header and navigation

Every page starts with the same header:

- **Coxi Recipe Calculator** (left) leads to the main page, the plan.
- **Inventory**, **Recipes** and **Ingredients** (right) lead to the subpages. On small screens only the icons are shown. Hold or hover to see the name.

The header links are quiet on purpose. Most people only need the main page. The links become fully visible when you point at them. The page you are on has no special highlight.

If you have unsaved changes on the recipe or ingredient page and you leave the page, for example with a header link or the browser's Back button, the browser asks whether you want to leave. Cancel to stay and save first. On some phones, especially iPhones, this warning may not appear. Save before you leave.

## The main page

### Event name and number of people

- Type the name of the event at the top. It appears in the titles and file names of the PDFs.
- The number of people is used for the amounts and for the price per person. The default is 100.

### Planning recipes

The recipes are grouped in three sections: **Mains**, **Spreads** and **Others**.

1. Press **+ Add main dish**, **+ Add spread** or **+ Add other**. A new row appears.
2. Click into the recipe field and type a name, or press ▾ to see all recipes of this section. Click a recipe to choose it.
3. Enter the **portions** in the field on the right. When you add the row, the portions are set to the number of people. Choosing a recipe does not change them.
4. Optionally click the **weekday** to set a date.
5. Remove a row with the **×** on the right.

You can plan the same recipe several times, also on the same day, for example with different portions. Empty rows are ignored. A recipe name that is not recognised is shown in red and is ignored.

### Inventory on the main page

- **Load inventory file** loads an inventory file. The status line shows which inventory is in use.
- **Remove inventory** removes the inventory from this browser.

Without an inventory, everything counts as not in stock. Inventory editing happens on the inventory page (see the header link **Inventory**).

### Calculate

Press **Calculate** when your plan is ready. The button is disabled until at least one recipe is planned. The results appear below the button.

If you change the plan, the number of people or the inventory after calculating, the results disappear. Press Calculate again to see the new results. Changing the event name does not hide the results.

### Results

After calculating, four buttons create PDF files, in this order:

| Button | Contents |
|---|---|
| **Recipes PDF** | One A4 page per planned recipe, with the amounts for the planned portions, the date if set, and the working steps. |
| **Shopping list PDF** | The shopping list grouped by shop, with the needed amount, the amount in stock, the amount to buy, the number of packages and an empty box to tick off each item. At the end is the price estimate. |
| **Ingredient sorting list PDF** | All ingredients of the plan in alphabetical order, with the total amount. Below each ingredient, in small grey type, every planned meal that uses it: the type (Main, Spread or Other), the recipe name and the amount that meal needs. A recipe planned twice appears twice. It shows where each amount goes. |
| **Labels PDF** | Labels for the containers, one per planned recipe, with the ingredient names but without amounts. Six rows and two columns fit on one A4 page. Cut them out and fill in the allergens by hand with a highlighter. |

Amounts are shown with up to four decimals, for example `0.0075 bulb`. Prices are shown with two decimals. The calculation itself is never rounded.

#### Price estimate

Below the buttons you see:

- **Value of the food used:** what the planned food costs, counting only the part of each package that is used.
- **Purchase total, whole packages:** what you pay at the shop, counting whole packages.
- Both values per person.
- How many ingredients have a known price. If some prices are missing, the totals are lower bounds.

Ingredients without a package size or price show "-" in the shopping list.

### Sharing a plan and settings

Press the **share button** (top right) to open the share dialog. It contains:

- **QR code:** scan the code to get the whole plan (people, event name, recipes, portions, dates).
- **Copy plan link:** copies a link that contains the whole plan. Open it on another device to get the same plan.
- **Share plan link:** opens the share sheet of your device. Only shown if your device supports it.
- **Paste plan link:** pastes a link you received. If you already have planned recipes, you are asked before they are replaced. The inventory is not part of the link and stays on your device.
- **Export all local changes:** appears only when this browser has changes to recipes, ingredients or the inventory. It downloads one file per change, in the format of the repository. Your browser may ask whether it may download several files; allow it. **Do not put the inventory file into the repository**, it is your personal list.
- **Delete all local data:** removes the saved plan, the inventory and all your changes to recipes and ingredients from this browser. It asks first.

## The inventory page

Open it with **Inventory** in the header.

- Type a **name** for the inventory at the top. It is shown on the main page and in the file name.
- **Load inventory file** loads a file you exported earlier or received from someone else.
- **Export inventory as JSON** creates a file to keep or to send to someone else.
- **Export inventory as PDF** creates a list of everything in stock, by category.
- The ingredients are listed by category. Enter the amount you have at home in the field next to each ingredient. An empty field means "none".
- Use the search field to filter the list.
- Changes are saved automatically in this browser.

The amounts are always in the unit of the ingredient (for example grams, pieces or cans). Packages are not counted as units.

### Adding ingredients

The section **Uncategorized** at the end of the list holds the new ingredients. **+ New ingredient** adds a row for an ingredient that does not exist yet. Enter its name, the amount you have and its unit. The unit field suggests the units already in use. Then press **Save new ingredients**. The app creates the ingredient in this browser with its own id. It has no category, package size, package price or shop; add these later on the ingredients page.

- **Discard new ingredients** removes all rows that are not saved yet.
- Rows without a name or without a unit stay on the page, and a message appears below them. Completely empty rows are ignored.
- **A name that already exists:** capital letters and spaces do not count, so "bread", " Bread" and "Br ead" all count as "Bread". If the unit of the row is the same as the unit of the existing ingredient, the amount is added to the amount you already have. Example: you have 200 g of bread and add 100 g of "bread", the stock becomes 300 g.
- **A different unit:** the amounts cannot be added. The row stays on the page with a message. Change the unit of the row to the unit of the ingredient, or use another name.
- Several rows with the same name at once become one ingredient, and their amounts are added, as long as the units are the same.
- New ingredients are marked "Saved in this browser only" on the ingredients page.
- Rows that are not saved yet are lost when you leave the page.

## The recipes page

Open it with **Recipes** in the header.

- All recipes are listed by type: Mains, Spreads, Others. Use the search field to filter them. Groups without a match disappear.
- **New recipe** opens an empty recipe form directly below the search field.
- **Import recipe file** loads a recipe file from someone else. It is saved in this browser and appears in the list. Delete it again with **Delete recipe** in its editor.
- **Help** opens this guide at the section about changing and uploading recipes.
- Recipes that you changed are marked "Changed in this browser". Recipes that exist only in your browser are marked "Saved in this browser only".

### Each line of the list

- The **name** on the left opens the recipe below its line. Click the name again to close it. Opening another recipe closes the first one.
- **JSON** downloads the recipe file, in the format of the repository.
- **PDF** downloads a recipe page with the base amounts.

JSON and PDF always export the **saved** version. If the open recipe has changes that are not saved, they are saved first, and the recipe stays open. If the form has an error, nothing is exported and the error is shown.

The list stays visible above and below the open recipe. When you open or close a recipe, the line you clicked stays where it was on the screen.

### Editing a recipe

- **Name:** the field at the top of the open recipe.
- **Type:** main dish, spread or other.
- **Servings (people):** the number of people the ingredient amounts are written for.
- **Portion weight (g):** optional. The weight of one finished portion. It is shown on the recipe PDF.
- **Ingredients:** search for an ingredient and choose it from the suggestions. Enter the amount. The unit of the ingredient is shown next to the amount. Remove a row with **×**.
  - When the name matches no ingredient, the row becomes a **new ingredient**. The unit field becomes a text field. Enter the unit, for example `g` or `clove`. Above the save button the app lists the new ingredients. They are created when you save the recipe.
  - Two rows with the same new name create one ingredient, and their amounts are added. Different units show a message.
  - A new ingredient needs a unit. Without a unit the recipe is not saved, and a message names the ingredient.
  - Rows that are completely empty are ignored. A row with an amount or a unit but no ingredient name shows a message.
  - When the app looks for an ingredient, capital letters and spaces do not matter: "bread", " Bread" and "Br ead" all find "Bread".
- **Scale ingredients:** if you change the servings or the portion weight, this button appears in the heading "Ingredients". It multiplies all amounts by the change. Nothing is saved until you press **Save in this browser**.
- **Working steps:** one text box for all steps. Separate paragraphs with an empty line. The app does not number the steps. If you want numbers, write them yourself, for example "1. Mix the flour." on its own line.

### Saving and discarding

- **Save in this browser** saves the recipe on this device and closes it. The main page uses the saved recipe after a reload. A new recipe appears in the list.
- The **red square button with the trash icon** next to the save button is shown only when there is something to discard or delete. Its tooltip says what it does:
  - **Discard local changes** for recipes from the repository: the saved version in this browser is removed, and the repository version is used again.
  - **Delete recipe** for your own recipes: the recipe is removed from this browser.

Both ask first. When there is nothing to discard, the save button takes the full width.

If you have changes that are not saved and you open another recipe, press **New recipe**, or leave the page, the app asks whether you want to leave without saving. Cancel keeps the open recipe.

### Changing and uploading recipes

Recipes that you want other people to use must be added to the repository. Only the owner of the repository can do this directly. Everyone else sends a pull request.

**Steps:**

1. Create or change the recipe on the recipe page and check it. Press **Save in this browser**.
2. Press **JSON** in the line of the recipe. You get a file such as `pesto-rosso.json`.
3. Put the file into the folder `recipes/` of your copy of the repository.
4. If the recipe uses ingredients that you created in the app, press **Export all local changes** in the share dialog. It creates a file for the recipe and an `ingredients.json` file with the complete list. Put them into `recipes/` and `ingredients/` of your copy of the repository. If the recipe uses only repository ingredients, this step is not needed.
5. Commit the changes to a new branch and open a pull request on GitHub.
6. The automatic check runs. For pull requests from the same repository, it also adds the recipe to `recipes/index.json`. You do not have to edit this file.
7. Merge the pull request. When GitHub Pages has updated the site, the recipe is part of the app for everyone.

**If you are not the owner:** Fork the repository and send the pull request from your fork. The check cannot write to forks. Add the id of your recipe (the file name without `.json`) to the list in `recipes/index.json` by hand, in the same pull request.

If the check fails, its log on the pull request page tells you what is wrong, for example a missing ingredient or an amount of 0.

## The ingredients page

Open it with **Ingredients** in the header.

- All ingredients are listed by category. Use the search field to filter them.
- Each line shows the name on the left and one detail on the right. Choose the detail above the list with **Show next to the name**: unit (default), category, package size, package price or shop. The choice applies to this page view only and is not saved.
- Click the name to open the ingredient below its line. Click it again to close it.
- **+ New ingredient** opens an empty editor below the search field.
- **Export ingredients file** downloads the complete list, including all your changes.
- **Import ingredients file** loads a list from someone else. Entries that match the repository version are not stored again.
- **Help** opens this guide at the section about changing and uploading ingredients.

### The editor

- **Name**, **Unit**, **Category**, **Package size (in unit)**, **Package price (€)** and **Shop**.
  - **Unit:** the one unit used everywhere for this ingredient. Examples: `g`, `ml`, `piece`, `can`, `clove`, `bulb`. Liter is always written as `L`.
  - **Category:** used to group the list. See below.
  - **Package size and package price:** both are needed to calculate costs. Enter them in the unit of the ingredient.
  - **Shop:** where you buy it.
- **Save in this browser** saves the ingredient and closes the editor.

### Changing the unit

If you change the unit of a saved ingredient, a panel asks for the conversion, for example "1 clove = 3 g". Enter both amounts. When you save, the app:

- converts the amounts of all recipes that use this ingredient in this browser,
- converts the stored inventory amount,
- converts the package size, but only if you did not change the package size in the same editor. If you change both, the package size is taken as you typed it.

The package price stays the same.

Repository recipes are not changed. The changes are local copies in this browser.

### Discarding and deleting

The red square button with the trash icon next to the save button is shown only when there is something to discard or delete:

- **Discard local changes** for ingredients from the repository: the local version is removed, and the repository version is used again.
- **Delete ingredient** for your own ingredients. An ingredient that a recipe uses cannot be deleted. The message lists the recipes. Remove the ingredient from these recipes first.

Both ask first. If you have changes that are not saved and you open another ingredient, press **New ingredient**, or leave the page, the app asks whether you want to leave without saving.

### Names, categories and shops

- A name that is already used by another ingredient is refused. Capital letters and spaces do not count, so "Bread" and "bread " are the same name.
- Categories and shops follow the same rule. If you type "weekly market" and "Weekly market" already exists, the app keeps the spelling that is already in use.
- Units are not compared this way. Each unit is written as you type it, so keep the same spelling in all ingredients, for example always `g`, not `G`, and always `L` for liter.
- The import does not change names, categories or shops. An ingredient is recognised by its id. An imported "Chick peas" with a different id stays a second ingredient next to "Chickpeas".

### Categories

The categories are not kept in a separate list. They are the categories that your ingredients use, sorted alphabetically. The repository uses these ten, which follow the departments of a supermarket:

- Fruit and vegetables
- Dry goods
- Tins and jars
- Oils and sauces
- Spices and seasonings
- Baking
- Nuts and seeds
- Sweets and snacks
- Chilled goods
- Drinks

Use one of these names for a new ingredient, so it lands in the right group. Do not use commas in category names. A new category name is also allowed. It appears as soon as an ingredient uses it.

### Importing an ingredient file

If an imported ingredient has a different unit than the one you have, a dialog asks for the conversion before the import is done. **Cancel import** imports nothing. Identical entries are not stored again.

### Changing and uploading ingredients

Ingredients that you want other people to use must be added to the repository. Only the owner of the repository can do this directly. Everyone else sends a pull request.

**Steps:**

1. Create or change the ingredient on the ingredients page and check it. Press **Save in this browser**.
2. Press **Export ingredients file**. You get a file called `ingredients.json` with the complete list, including all your changes.
3. Put the file into the folder `ingredients/` of your copy of the repository, replacing `ingredients/ingredients.json`.
4. Check that your changes are the only differences. Exporting the complete list keeps every other ingredient as it is. Do not delete ingredients that recipes still use.
5. Commit the changes to a new branch and open a pull request on GitHub.
6. The automatic check runs. It validates the file and the recipes that use the ingredients.
7. Merge the pull request. When GitHub Pages has updated the site, the ingredient is part of the app for everyone.

**Important:** The export contains the whole list. If someone else changed the repository in the meantime, a copy of an older export can overwrite their changes. Export again from the current version of the app, or merge the changes by hand, before you open the pull request.

**Ingredients created on the inventory page or in a recipe** exist only in your browser. If you share an inventory file or a recipe that uses them, the other device must have the same ingredient, otherwise the entry is skipped with a message. Export the changes with **Export all local changes** in the share dialog and add the ingredients to the repository by pull request.

**If you are not the owner:** Fork the repository and send the pull request from your fork. The check cannot write to forks. Make sure your ingredient ids are unique and that every unit is written the same way as in the existing list.

If the check fails, its log on the pull request page tells you what is wrong, for example a duplicate id, a missing package price or a recipe that uses an unknown ingredient.

## Your data stays on your device

The app stores the following in your browser (the local storage) and sends nothing to a server:

- your plan,
- your inventory,
- your saved recipes and ingredients,
- nothing else. The choice of the detail next to the names is not stored.

**Delete all local data** in the share dialog removes all of it. Export your inventory first if you want to keep it.

## Known issues

- **Discarding a unit change:** after you change the unit of an ingredient and convert its amounts, do not press **Discard local changes** for that ingredient. The unit goes back to the original one, but the amounts in your recipes and in your inventory are not converted back. Check the amounts of the affected recipes afterwards and correct them by hand.
- **Leaving the page:** the warning about unsaved changes depends on the browser. On iPhones it may not appear. Save before you leave the page.
