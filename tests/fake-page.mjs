/**
 * tests/fake-page.mjs: just enough of a web page to press the buttons of script.js and site.js without a browser.
 */
export class FakeElement {
  constructor(name = "div") {
    Object.assign(this, { name, textContent: "", value: "", attributes: {}, dataset: {}, style: {}, children: [], listeners: {} });
  }

  append(...children) {
    this.children.push(...children);
  }

  remove() {
    this.removed = true;
  }

  addEventListener(type, listener) {
    (this.listeners[type] ||= []).push(listener);
  }

  /** Runs the listeners and waits for them, which a browser doesn't do. */
  async dispatch(type) {
    for (const listener of this.listeners[type] || []) await listener({ type, preventDefault() {} });
  }

  getAttribute(name) {
    return this.attributes[name] ?? null;
  }

  focus() {}

  showModal() {
    this.open = true;
  }

  close() {
    this.open = false;
  }

  /** This element and everything in it. */
  everything() {
    return [this, ...this.children.flatMap((child) => child.everything())];
  }
}

/** Puts a page in place, for one test or, without `t`, for the whole file. */
export function openPage(t) {
  const found = {};
  const body = new FakeElement("body");
  globalThis.document = {
    URL: "https://lab.example/",
    body,
    createElement: (name) => new FakeElement(name),
    querySelector: (selector) => (found[selector] ||= new FakeElement()),
    querySelectorAll: () => [],
  };
  t?.after(() => { delete globalThis.document; });
  return { body, find: globalThis.document.querySelector };
}
