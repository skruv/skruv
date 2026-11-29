declare const htmlNS = "http://www.w3.org/1999/xhtml";
declare const svgNS = "http://www.w3.org/2000/svg";
declare const mathmlNS = "http://www.w3.org/1998/Math/MathML";
export declare class Element {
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
    /** @param {string} nodeName */
    constructor(nodeName?: string);
    /**
     * @param {Element} newNode
     * @param {Element} oldNode
     */
    replaceChild(newNode: Element, oldNode: Element): void;
    /** @param {Element} node */
    appendChild(node: Element): void;
    /** @param {Element} node */
    removeChild(node: Element): void;
    /**
     * @param {Element} newNode
     * @param {Element} oldNode
     */
    insertBefore(newNode: Element, oldNode: Element): void;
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
    /** @param {string | number} name */
    getAttribute(name: string | number): string;
    /** @param {string | number} name */
    removeAttribute(name: string | number): void;
    getAttributeNames(): string[];
    /**
     * @param {string | number} name
     * @param {any} value
     */
    setAttribute(name: string | number, value: any): void;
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
     * Call the listeners for `event.type` with the event itself, so `type`,
     * `detail` etc. are available, and `target`/`currentTarget` are set. Unlike
     * a browser it always bubbles to the parent. Plain objects (`{ type: "click" }`)
     * work too and get a no-op `preventDefault`.
     * @param {Event} event
     */
    dispatchEvent(event: Event): void;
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
    /** @param {string|URL} url */
    assign(url: string | URL): void;
    reload(): void;
    /** @param {string|URL} url */
    replace(url: string | URL): void;
}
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
    CSSOM: {
        CSSStyleDeclaration: {
            new (): {
                length: number;
                parentRule: any;
                _importants: {};
                getPropertyValue(name: string): string;
                setProperty(name: string, value: string, priority?: string): void;
                removeProperty(name: string): string;
                getPropertyCSSValue(): void;
                getPropertyPriority(name: string): any;
                getPropertyShorthand(): void;
                isPropertyImplicit(): void;
                get cssText(): string;
                set cssText(text: string);
            };
        };
        CSSRule: {
            new (): {
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSGroupingRule: {
            new (): {
                cssRules: any[];
                insertRule(rule: string, index?: number): number;
                deleteRule(index: number): void;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSConditionRule: {
            new (): {
                conditionText: string;
                cssRules: any[];
                get cssText(): any;
                set cssText(cssText: any);
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
                insertRule(rule: string, index?: number): number;
                deleteRule(index: number): void;
            };
        };
        CSSStyleRule: {
            new (): {
                selectorText: string;
                style: {
                    length: number;
                    parentRule: any;
                    _importants: {};
                    getPropertyValue(name: string): string;
                    setProperty(name: string, value: string, priority?: string): void;
                    removeProperty(name: string): string;
                    getPropertyCSSValue(): void;
                    getPropertyPriority(name: string): any;
                    getPropertyShorthand(): void;
                    isPropertyImplicit(): void;
                    get cssText(): string;
                    set cssText(text: string);
                };
                type: number;
                get cssText(): string;
                set cssText(cssText: string);
                parse(ruleText: string): /*elided*/ any;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        MediaList: {
            new (): {
                length: number;
                get mediaText(): string;
                set mediaText(value: string);
                appendMedium(medium: string): void;
                deleteMedium(medium: string): void;
            };
        };
        CSSMediaRule: {
            new (): {
                media: {
                    length: number;
                    get mediaText(): string;
                    set mediaText(value: string);
                    appendMedium(medium: string): void;
                    deleteMedium(medium: string): void;
                };
                type: number;
                get conditionText(): string;
                set conditionText(value: string);
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
                insertRule(rule: string, index?: number): number;
                deleteRule(index: number): void;
                cssRules: any[];
            };
        };
        CSSSupportsRule: {
            new (): {
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
                insertRule(rule: string, index?: number): number;
                deleteRule(index: number): void;
                conditionText: string;
                cssRules: any[];
            };
        };
        CSSImportRule: {
            new (): {
                href: string;
                media: {
                    length: number;
                    get mediaText(): string;
                    set mediaText(value: string);
                    appendMedium(medium: string): void;
                    deleteMedium(medium: string): void;
                };
                styleSheet: {
                    cssRules: any[];
                    insertRule(rule: string, index: number): number;
                    deleteRule(index: number): void;
                    toString(): string;
                    parentStyleSheet: any;
                };
                type: number;
                get cssText(): string;
                set cssText(cssText: string);
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSFontFaceRule: {
            new (): {
                style: {
                    length: number;
                    parentRule: any;
                    _importants: {};
                    getPropertyValue(name: string): string;
                    setProperty(name: string, value: string, priority?: string): void;
                    removeProperty(name: string): string;
                    getPropertyCSSValue(): void;
                    getPropertyPriority(name: string): any;
                    getPropertyShorthand(): void;
                    isPropertyImplicit(): void;
                    get cssText(): string;
                    set cssText(text: string);
                };
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSHostRule: {
            new (): {
                cssRules: any[];
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        StyleSheet: {
            new (): {
                parentStyleSheet: any;
            };
        };
        CSSStyleSheet: {
            new (): {
                cssRules: any[];
                insertRule(rule: string, index: number): number;
                deleteRule(index: number): void;
                toString(): string;
                parentStyleSheet: any;
            };
        };
        CSSKeyframesRule: {
            new (): {
                name: string;
                cssRules: any[];
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSKeyframeRule: {
            new (): {
                keyText: string;
                style: {
                    length: number;
                    parentRule: any;
                    _importants: {};
                    getPropertyValue(name: string): string;
                    setProperty(name: string, value: string, priority?: string): void;
                    removeProperty(name: string): string;
                    getPropertyCSSValue(): void;
                    getPropertyPriority(name: string): any;
                    getPropertyShorthand(): void;
                    isPropertyImplicit(): void;
                    get cssText(): string;
                    set cssText(text: string);
                };
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        MatcherList: {
            new (): {
                length: number;
                get matcherText(): string;
                set matcherText(value: string);
                appendMatcher(matcher: string): void;
                deleteMatcher(matcher: string): void;
            };
        };
        CSSDocumentRule: {
            new (): {
                matcher: {
                    length: number;
                    get matcherText(): string;
                    set matcherText(value: string);
                    appendMatcher(matcher: string): void;
                    deleteMatcher(matcher: string): void;
                };
                cssRules: any[];
                type: number;
                get cssText(): string;
                parentRule: any;
                parentStyleSheet: any;
                UNKNOWN_RULE: number;
                STYLE_RULE: number;
                CHARSET_RULE: number;
                IMPORT_RULE: number;
                MEDIA_RULE: number;
                FONT_FACE_RULE: number;
                PAGE_RULE: number;
                KEYFRAMES_RULE: number;
                KEYFRAME_RULE: number;
                MARGIN_RULE: number;
                NAMESPACE_RULE: number;
                COUNTER_STYLE_RULE: number;
                SUPPORTS_RULE: number;
                DOCUMENT_RULE: number;
                FONT_FEATURE_VALUES_RULE: number;
                VIEWPORT_RULE: number;
                REGION_STYLE_RULE: number;
            };
        };
        CSSValue: {
            new (): {
                get cssText(): void;
                set cssText(text: void);
                _getConstructorName(): string;
            };
        };
        CSSValueExpression: {
            new (token: any, idx: any): {
                _token: any;
                _idx: any;
                parse(): Object;
                _parseJSComment(token: any, idx: any): Object | false;
                _parseJSString(token: any, idx: any, sep: any): Object | false;
                _parseJSRexExp(token: any, idx: any): Object | false;
                _findMatchedIdx(token: any, idx: any, sep: any): number;
                get cssText(): void;
                set cssText(text: void);
                _getConstructorName(): string;
            };
        };
        parse: (token: string) => {
            cssRules: any[];
            insertRule(rule: string, index: number): number;
            deleteRule(index: number): void;
            toString(): string;
            parentStyleSheet: any;
        };
        clone: (stylesheet: {
            cssRules: any[];
            insertRule(rule: string, index: number): number;
            deleteRule(index: number): void;
            toString(): string;
            parentStyleSheet: any;
        }) => {
            cssRules: any[];
            insertRule(rule: string, index: number): number;
            deleteRule(index: number): void;
            toString(): string;
            parentStyleSheet: any;
        };
    };
    CSSMediaRule: {
        new (): {
            media: {
                length: number;
                get mediaText(): string;
                set mediaText(value: string);
                appendMedium(medium: string): void;
                deleteMedium(medium: string): void;
            };
            type: number;
            get conditionText(): string;
            set conditionText(value: string);
            get cssText(): string;
            parentRule: any;
            parentStyleSheet: any;
            UNKNOWN_RULE: number;
            STYLE_RULE: number;
            CHARSET_RULE: number;
            IMPORT_RULE: number;
            MEDIA_RULE: number;
            FONT_FACE_RULE: number;
            PAGE_RULE: number;
            KEYFRAMES_RULE: number;
            KEYFRAME_RULE: number;
            MARGIN_RULE: number;
            NAMESPACE_RULE: number;
            COUNTER_STYLE_RULE: number;
            SUPPORTS_RULE: number;
            DOCUMENT_RULE: number;
            FONT_FEATURE_VALUES_RULE: number;
            VIEWPORT_RULE: number;
            REGION_STYLE_RULE: number;
            insertRule(rule: string, index?: number): number;
            deleteRule(index: number): void;
            cssRules: any[];
        };
    };
    CSSStyleRule: {
        new (): {
            selectorText: string;
            style: {
                length: number;
                parentRule: any;
                _importants: {};
                getPropertyValue(name: string): string;
                setProperty(name: string, value: string, priority?: string): void;
                removeProperty(name: string): string;
                getPropertyCSSValue(): void;
                getPropertyPriority(name: string): any;
                getPropertyShorthand(): void;
                isPropertyImplicit(): void;
                get cssText(): string;
                set cssText(text: string);
            };
            type: number;
            get cssText(): string;
            set cssText(cssText: string);
            parse(ruleText: string): any;
            parentRule: any;
            parentStyleSheet: any;
            UNKNOWN_RULE: number;
            STYLE_RULE: number;
            CHARSET_RULE: number;
            IMPORT_RULE: number;
            MEDIA_RULE: number;
            FONT_FACE_RULE: number;
            PAGE_RULE: number;
            KEYFRAMES_RULE: number;
            KEYFRAME_RULE: number;
            MARGIN_RULE: number;
            NAMESPACE_RULE: number;
            COUNTER_STYLE_RULE: number;
            SUPPORTS_RULE: number;
            DOCUMENT_RULE: number;
            FONT_FEATURE_VALUES_RULE: number;
            VIEWPORT_RULE: number;
            REGION_STYLE_RULE: number;
        };
    };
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
export {};
