// @ts-check
// Renders the PDF download buttons and the price estimate on the main page.
// The shopping list itself is only available as PDF.
import { formatMoney, formatPercent } from "../core/format.js";
import { el } from "./dom.js";
import { createIcon } from "./icon.js";

/** @typedef {import("../core/types.js").PriceSummary} PriceSummary */

/**
 * @typedef {Object} ResultsView
 * @property {PriceSummary} summary
 * @property {{ recipes: () => void, shopping: () => void, sorting: () => void, labels: () => void }} downloads
 */

/**
 * Replaces the content of the results box.
 * @param {HTMLElement} container
 * @param {ResultsView} view
 */
export function renderResults(container, view) {
  container.replaceChildren(
    el("h2", "", "Results"),
    renderDownloads(view.downloads),
    renderSummary(view.summary),
  );
}

/**
 * The download buttons in the order the maintainer uses them.
 * @param {ResultsView["downloads"]} downloads
 */
function renderDownloads(downloads) {
  return el(
    "div",
    "downloads",
    downloadButton("Recipes PDF", downloads.recipes),
    downloadButton("Shopping list PDF", downloads.shopping),
    downloadButton("Ingredient sorting list PDF", downloads.sorting),
    downloadButton("Labels PDF", downloads.labels),
  );
}

/**
 * @param {string} text
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function downloadButton(text, onClick) {
  const button = el("button", "download-button", createIcon("download"), text);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

/** @param {PriceSummary} summary */
function renderSummary(summary) {
  const complete = summary.pricedCount === summary.itemCount;

  return el(
    "section",
    "summary",
    el("h3", "", "Price estimate"),
    el(
      "dl",
      "",
      el("dt", "", "Value of the food used"),
      el(
        "dd",
        "",
        `${formatMoney(summary.absoluteTotal)} (${formatMoney(summary.absolutePerPerson)} per person)`,
      ),
      el("dt", "", "Purchase total, whole packages"),
      el(
        "dd",
        "",
        `${formatMoney(summary.purchaseTotal)} (${formatMoney(summary.purchasePerPerson)} per person)`,
      ),
    ),
    el(
      "p",
      "muted",
      `Price known for ${summary.pricedCount} of ${summary.itemCount} ingredients (${formatPercent(summary.pricedCount, summary.itemCount)}).`,
    ),
    complete
      ? ""
      : el("p", "notice-text", "The price estimates are lower bounds, because some ingredients have no price."),
  );
}
