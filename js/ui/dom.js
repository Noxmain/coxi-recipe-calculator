// @ts-check
// Small browser helpers shared by the pages and components: creating elements,
// starting downloads and showing notices. No rules here.

/**
 * Creates an element with an optional class name. Strings and nodes given after
 * the class name become its content.
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {string} [className] Empty or omitted for no class.
 * @param {...(Node | string)} children
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, className = "", ...children) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  node.append(...children);
  return node;
}

/**
 * Downloads content as a JSON file in the format of the repository: two-space
 * indent and a final line break.
 * @param {unknown} content
 * @param {string} name
 */
export function downloadJson(content, name) {
  const text = `${JSON.stringify(content, null, 2)}\n`;
  downloadBlob(new Blob([text], { type: "application/json" }), name);
}

/**
 * Creates a PDF from a pdfmake definition and starts the download.
 * pdfMake is loaded as a classic script in the HTML files.
 * @param {Record<string, any>} definition
 * @param {string} name
 */
export function downloadPdf(definition, name) {
  const pdfMake = /** @type {any} */ (window).pdfMake;
  pdfMake.createPdf(definition).download(name);
}

/**
 * Replaces the messages in the element with the id "notices" of the page.
 * @param {string[]} messages
 */
export function showNotices(messages) {
  document
    .querySelector("#notices")
    ?.replaceChildren(...messages.map((message) => el("li", "", message)));
}

/**
 * Starts a download of a blob under the given file name.
 * @param {Blob} blob
 * @param {string} name
 */
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
