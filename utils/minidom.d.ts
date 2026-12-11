declare const htmlNS = "http://www.w3.org/1999/xhtml";
declare const svgNS = "http://www.w3.org/2000/svg";
declare const mathmlNS = "http://www.w3.org/1998/Math/MathML";
export declare class Element {
    #private;
    /** @type {Element[]} */
    childNodes: Element[];
    /** @type {{ [key: string]: string; }} */
    attributes: {
        [key: string]: string;
    };
    /** @type {Element?} */
    parentNode: Element | null;
    /** @type {{ [key: string]: function[]; }} */
    eventListeners: {
        [key: string]: Function[];
    };
    ownerDocument: {
        /** @type {HTMLElement?} */
        documentElement: HTMLElement | null;
        /**
         * @param {string} data
         * @returns {HTMLElement}
         */
        createComment: (data: string) => HTMLElement;
        /**
         * @param {string} data
         * @returns {Text}
         */
        createTextNode: (data: string) => Text;
        /**
         * @param {string} nodeName
         * @returns {HTMLElement}
         */
        createElement: (nodeName: string) => HTMLElement;
        /**
         * @param {typeof htmlNS|typeof svgNS|typeof mathmlNS} ns
         * @param {string} nodeName
         * @returns {Element}
         */
        createElementNS: (ns: typeof htmlNS | typeof svgNS | typeof mathmlNS, nodeName: string) => Element;
        querySelector: () => null;
        querySelectorAll: () => never[];
    };
    nodeName: string;
    data: string;
    isSvg: boolean;
    /** @type {string | undefined} */
    value: string | undefined;
    /** @param {string} nodeName */
    constructor(nodeName?: string);
    get checked(): boolean;
    set checked(value: boolean);
    get selected(): boolean;
    set selected(value: boolean);
    get muted(): boolean;
    set muted(value: boolean);
    /**
     * @param {Element} newNode
     * @param {Element} oldNode
     * @returns {Element} the replaced node, like the DOM
     */
    replaceChild(newNode: Element, oldNode: Element): Element;
    /**
     * @template {Element} T
     * @param {T} node
     * @returns {T} the appended node, like the DOM
     */
    appendChild<T extends Element>(node: T): T;
    /**
     * @template {Element} T
     * @param {T} node
     * @returns {T} the removed node, like the DOM
     */
    removeChild<T extends Element>(node: T): T;
    /**
     * @template {Element} T
     * @param {T} newNode
     * @param {Element | null} oldNode
     * @returns {T} the inserted node, like the DOM
     */
    insertBefore<T extends Element>(newNode: T, oldNode: Element | null): T;
    replaceChildren(): void;
    hasChildNodes(): boolean;
    /** @param {...(Element | string)} nodes */
    append(...nodes: (Element | string)[]): void;
    /** @param {Element | string} node */
    replaceWith(node: Element | string): void;
    remove(): void;
    /** @returns {Element | null} */
    get lastChild(): Element | null;
    /** @returns {Element | null} */
    get lastElementChild(): Element | null;
    /**
     * The tag name; undefined for text and comment nodes, as in a browser.
     * @returns {string | undefined}
     */
    get localName(): string | undefined;
    /**
     * The text of text and comment nodes; null for elements, as in a browser.
     * @returns {string | null}
     */
    get nodeValue(): string | null;
    /** @param {string | null} value */
    set nodeValue(value: string | null);
    /**
     * Reset form controls to their defaults: the attributes (checked, selected,
     * value) and, for a textarea, its text content.
     */
    reset(): void;
    /**
     * The attribute's value, or `null` if it is not set (like a browser).
     * @param {string | number} name
     */
    getAttribute(name: string | number): string | null;
    /** @param {string | number} name */
    removeAttribute(name: string | number): void;
    getAttributeNames(): string[];
    /**
     * @param {string | number} name
     * @param {string} value
     */
    setAttribute(name: string | number, value: string): void;
    /**
     * @param {string | number} name
     * @param {Function} _value
     */
    removeEventListener(name: string | number, _value: Function): void;
    /**
     * @param {string | number} name
     * @param {function} value
     */
    addEventListener(name: string | number, value: Function): void;
    /**
     * Call the listeners for `event.type` on this element and then on its
     * ancestors, with the event itself, so `type`, `detail` etc. are
     * available, and `target`/`currentTarget` are set. Propagation control
     * and listener options are not modelled (see README "minidom"). Plain
     * objects (`{ type: "click" }`) work too and get a no-op `preventDefault`.
     * @param {Event | { type: string }} event
     */
    dispatchEvent(event: Event | {
        type: string;
    }): void;
    /**
     * Inclusive, like the DOM: a node contains itself and its descendants.
     * @param {Element | null} node
     */
    contains(node: Element | null): boolean;
    /** Whether the node is inside a document (its root is a minidom document node). */
    get isConnected(): boolean;
    /** @returns {Element} */
    cloneNode(): Element;
    get children(): Element[];
    get innerHTML(): string;
    get textContent(): string;
    set textContent(data: string);
}
export declare class HTMLElement extends Element {
}
export declare class SVGElement extends Element {
}
export declare class AtomElement extends Element {
}
export declare class SitemapElement extends Element {
}
export declare class MathMLElement extends Element {
}
export declare class HTMLOptionElement extends HTMLElement {
}
export declare class HTMLInputElement extends HTMLElement {
}
export declare class Text extends Element {
    constructor(data?: string);
}
export declare class Comment extends Element {
    constructor(data?: string);
}
export declare class Location extends URL {
    /** @returns {DOMStringList} */
    get ancestorOrigins(): DOMStringList;
    /**
     * Navigates the location in place; relative URLs resolve against it.
     * @param {string|URL} url
     */
    assign(url: string | URL): void;
    reload(): void;
    /** @param {string|URL} url */
    replace(url: string | URL): void;
}
declare const NativeFormData: {
    new (form?: HTMLFormElement, submitter?: globalThis.HTMLElement | null): FormData;
    prototype: FormData;
};
declare const MiniFormData: {
    new (form?: Element | ConstructorParameters<typeof NativeFormData>[0]): {
        /** @type {Map<string, FormDataEntryValue[]>} */
        _entries: Map<string, FormDataEntryValue[]>;
        /** @param {string} name */
        get(name: string): FormDataEntryValue | null;
        /** @param {string} name */
        getAll(name: string): FormDataEntryValue[];
        /** @param {string} name */
        has(name: string): boolean;
        /**
         * @param {string} name
         * @param {FormDataEntryValue} value
         */
        append(name: string, value: FormDataEntryValue): void;
        /**
         * @param {string} name
         * @param {FormDataEntryValue} value
         */
        set(name: string, value: FormDataEntryValue): void;
        /** @param {string} name */
        delete(name: string): void;
        entries(): Generator<FormDataEntryValue[], void, unknown>;
        keys(): Generator<string, void, unknown>;
        values(): Generator<FormDataEntryValue, void, unknown>;
        /** @param {Function} fn */
        forEach(fn: Function): void;
        [Symbol.iterator](): Generator<FormDataEntryValue[], void, unknown>;
    };
};
export { MiniFormData as FormData };
export declare class EventSource {
    CONNECTING: number;
    OPEN: number;
    CLOSED: number;
    /**
     * @param {URL | string} _url
     * @param {EventSourceInit} [_init]
     */
    constructor(_url: URL | string, _init?: EventSourceInit);
    addEventListener(): void;
    removeEventListener(): void;
    close(): void;
}
export declare const reset: () => void;
/**
 * The root element of the current minidom document. `globalThis.document` is
 * typed as the browser DOM; this returns the same element typed as a minidom
 * element, e.g. for passing to `toHTML`.
 * @returns {HTMLElement}
 */
export declare const getDocumentElement: () => HTMLElement;
export declare const getContext: () => {
    document: {
        /** @type {HTMLElement?} */
        documentElement: HTMLElement | null;
        /**
         * @param {string} data
         * @returns {HTMLElement}
         */
        createComment: (data: string) => HTMLElement;
        /**
         * @param {string} data
         * @returns {Text}
         */
        createTextNode: (data: string) => Text;
        /**
         * @param {string} nodeName
         * @returns {HTMLElement}
         */
        createElement: (nodeName: string) => HTMLElement;
        /**
         * @param {typeof htmlNS|typeof svgNS|typeof mathmlNS} ns
         * @param {string} nodeName
         * @returns {Element}
         */
        createElementNS: (ns: typeof htmlNS | typeof svgNS | typeof mathmlNS, nodeName: string) => Element;
        querySelector: () => null;
        querySelectorAll: () => never[];
    };
    EventSource: typeof EventSource;
    Location: typeof Location;
    URL: {
        new (url: string | URL, base?: string | URL): URL;
        prototype: URL;
        canParse(url: string | URL, base?: string | URL): boolean;
        createObjectURL(obj: Blob | MediaSource): string;
        parse(url: string | URL, base?: string | URL): URL | null;
        revokeObjectURL(url: string): void;
    };
    Element: typeof Element;
    HTMLOptionElement: typeof HTMLOptionElement;
    HTMLInputElement: typeof HTMLInputElement;
    SVGElement: typeof SVGElement;
    HTMLElement: typeof HTMLElement;
    MathMLElement: typeof MathMLElement;
    Text: typeof Text;
    Comment: typeof Comment;
    isSkruvSSR: boolean;
    setTimeout: typeof setTimeout;
    addEventListener: () => void;
};
/**
 * @param {HTMLElement} vDom
 * @param {string} context
 * @param {{ [key: string]: string; }} headers
 * @returns {string}
 */
export declare const toHTML: (vDom: HTMLElement, context: string, headers: {
    [key: string]: string;
}) => string;
/**
 * @param {HTMLElement} vDom
 * @returns {string}
 */
export declare const toText: (vDom: HTMLElement) => string;
