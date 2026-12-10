import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

type Listener = (event: FakeEvent) => void;

class FakeEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  target: FakeNode | null = null;
  currentTarget: FakeNode | null = null;
  constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean }) {
    this.type = type;
    this.bubbles = init?.bubbles ?? true;
    this.cancelable = init?.cancelable ?? true;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {
    this.bubbles = false;
  }
}

class FakeNode {
  nodeType: number;
  nodeName: string;
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  ownerDocument: FakeDocument;
  private listeners = new Map<string, Set<Listener>>();

  constructor(nodeType: number, nodeName: string, ownerDocument: FakeDocument) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get firstChild(): FakeNode | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): FakeNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling(): FakeNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
  }
  get previousSibling(): FakeNode | null {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? (this.parentNode.childNodes[idx - 1] ?? null) : null;
  }

  appendChild<T extends FakeNode>(child: T): T {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends FakeNode>(child: T, ref: FakeNode | null): T {
    if (!ref) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const idx = this.childNodes.indexOf(ref);
    child.parentNode = this;
    if (idx === -1) this.childNodes.push(child);
    else this.childNodes.splice(idx, 0, child);
    return child;
  }

  removeChild<T extends FakeNode>(child: T): T {
    const idx = this.childNodes.indexOf(child);
    if (idx >= 0) this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }

  contains(other: FakeNode | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  addEventListener(type: string, fn: Listener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: Listener) {
    this.listeners.get(type)?.delete(fn);
  }

  dispatchEvent(event: FakeEvent): boolean {
    event.target = this;
    let cur: FakeNode | null = this;
    while (cur) {
      event.currentTarget = cur;
      const set = cur.listeners.get(event.type);
      if (set) {
        for (const fn of [...set]) fn(event);
      }
      if (!event.bubbles) break;
      cur = cur.parentNode;
    }
    return !event.defaultPrevented;
  }

  get textContent(): string {
    return this.childNodes.map((c) => c.textContent).join("");
  }

  set textContent(value: string) {
    this.childNodes = [];
    if (value) this.appendChild(new FakeText(value, this.ownerDocument));
  }
}

class FakeText extends FakeNode {
  private _data: string;
  constructor(data: string, ownerDocument: FakeDocument) {
    super(3, "#text", ownerDocument);
    this._data = data;
  }
  get nodeValue(): string {
    return this._data;
  }
  set nodeValue(value: string) {
    this._data = value;
  }
  get data(): string {
    return this._data;
  }
  set data(value: string) {
    this._data = value;
  }
  override get textContent(): string {
    return this._data;
  }
  override set textContent(value: string) {
    this._data = value;
  }
}

class FakeComment extends FakeNode {
  data: string;
  constructor(data: string, ownerDocument: FakeDocument) {
    super(8, "#comment", ownerDocument);
    this.data = data;
  }
  override get textContent(): string {
    return "";
  }
}

export class FakeElement extends FakeNode {
  tagName: string;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  disabled = false;
  value = "";
  type = "";

  constructor(tag: string, ownerDocument: FakeDocument) {
    super(1, tag.toUpperCase(), ownerDocument);
    this.tagName = tag.toUpperCase();
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
    if (name === "disabled") this.disabled = true;
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === "disabled") this.disabled = false;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
}

class FakeDocument extends FakeNode {
  documentElement: FakeElement;
  body: FakeElement;
  defaultView: Record<string, unknown>;
  activeElement: FakeElement | null = null;

  constructor(win: Record<string, unknown>) {
    super(9, "#document", null as unknown as FakeDocument);
    this.ownerDocument = this;
    this.defaultView = win;
    this.documentElement = new FakeElement("html", this);
    this.body = new FakeElement("body", this);
    this.documentElement.appendChild(this.body);
    this.appendChild(this.documentElement);
  }

  createElement(tag: string): FakeElement {
    return new FakeElement(tag, this);
  }
  createElementNS(_ns: string, tag: string): FakeElement {
    return new FakeElement(tag, this);
  }
  createTextNode(text: string): FakeText {
    return new FakeText(text, this);
  }
  createComment(text: string): FakeComment {
    return new FakeComment(text, this);
  }
  createDocumentFragment(): FakeNode {
    return new FakeNode(11, "#document-fragment", this);
  }
}

let installedDoc: FakeDocument | null = null;

function ensureDom(): FakeDocument {
  if (installedDoc) return installedDoc;
  class FakeIFrameElement extends FakeElement {}
  const win: Record<string, unknown> = {
    Event: FakeEvent,
    MouseEvent: FakeEvent,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLIFrameElement: FakeIFrameElement,
    SVGElement: FakeElement,
    Node: FakeNode,
    IS_REACT_ACT_ENVIRONMENT: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  const doc = new FakeDocument(win);
  win.document = doc;
  Object.assign(globalThis, {
    window: win,
    document: doc,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLIFrameElement: FakeIFrameElement,
    SVGElement: FakeElement,
    Node: FakeNode,
    Event: FakeEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  installedDoc = doc;
  return doc;
}

function collectElements(node: FakeNode, out: FakeElement[] = []): FakeElement[] {
  if (node instanceof FakeElement) out.push(node);
  for (const child of node.childNodes) collectElements(child, out);
  return out;
}

export interface MountedScreen {
  text: () => string;
  buttons: () => FakeElement[];
  findButton: (label: string | RegExp) => FakeElement | undefined;
  press: (label: string | RegExp) => Promise<void>;
  flush: () => Promise<void>;
  unmount: () => Promise<void>;
}

/** Mounts a React element in-memory using React 19 createRoot + act (zero DOM dependencies). */
export async function renderScreen(element: React.ReactElement): Promise<MountedScreen> {
  const doc = ensureDom();
  const container = doc.createElement("div");
  doc.body.appendChild(container);
  let root: Root | null = null;

  await act(async () => {
    root = createRoot(container as unknown as Element);
    root.render(element);
    await Promise.resolve();
  });

  const flush = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  const buttons = () => collectElements(container).filter((el) => el.tagName === "BUTTON");

  const findButton = (label: string | RegExp) =>
    buttons().find((btn) => {
      const text = (btn.getAttribute("aria-label") ?? btn.textContent).trim();
      return typeof label === "string" ? text === label : label.test(text);
    });

  const press = async (label: string | RegExp) => {
    const button = findButton(label);
    if (!button) throw new Error(`Button not found: ${String(label)}`);
    await act(async () => {
      button.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  const unmount = async () => {
    await act(async () => {
      root?.unmount();
    });
    if (container.parentNode) container.parentNode.removeChild(container);
  };

  return {
    text: () => container.textContent,
    buttons,
    findButton,
    press,
    flush,
    unmount,
  };
}
