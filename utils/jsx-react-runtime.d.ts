import type { JSX as SkruvJSX } from "./jsx-runtime.js";
import { Fragment, jsxs as skruvJsxs } from "./jsx-runtime.js";
export { Fragment };
/**
 * React attribute names that differ from the HTML/SVG ones, and what they become.
 * Their all-lowercase forms (classname, htmlfor, …) are accepted too. camelCase
 * SVG attributes (viewBox, gradientTransform, …) are not listed: SVG attribute
 * names are case-sensitive, so they are used as they are.
 */
declare const reactMappings: {
    readonly accentHeight: "accent-height";
    readonly acceptCharset: "accept-charset";
    readonly accessKey: "accesskey";
    readonly alignmentBaseline: "alignment-baseline";
    readonly allowFullScreen: "allowfullscreen";
    readonly arabicForm: "arabic-form";
    readonly autoCapitalize: "autocapitalize";
    readonly autoComplete: "autocomplete";
    readonly autoCorrect: "autocorrect";
    readonly autoFocus: "autofocus";
    readonly autoPlay: "autoplay";
    readonly autoSave: "autosave";
    readonly baselineShift: "baseline-shift";
    readonly capHeight: "cap-height";
    readonly cellPadding: "cellpadding";
    readonly cellSpacing: "cellspacing";
    readonly charSet: "charset";
    readonly classID: "classid";
    readonly className: "class";
    readonly clipPath: "clip-path";
    readonly clipRule: "clip-rule";
    readonly colSpan: "colspan";
    readonly colorInterpolation: "color-interpolation";
    readonly colorInterpolationFilters: "color-interpolation-filters";
    readonly colorProfile: "color-profile";
    readonly colorRendering: "color-rendering";
    readonly contentEditable: "contenteditable";
    readonly contextMenu: "contextmenu";
    readonly controlsList: "controlslist";
    readonly crossOrigin: "crossorigin";
    readonly dangerouslySetInnerHTML: "dangerouslysetinnerhtml";
    readonly dateTime: "datetime";
    readonly defaultChecked: "defaultchecked";
    readonly defaultValue: "defaultvalue";
    readonly disablePictureInPicture: "disablepictureinpicture";
    readonly disableRemotePlayback: "disableremoteplayback";
    readonly dominantBaseline: "dominant-baseline";
    readonly enableBackground: "enable-background";
    readonly encType: "enctype";
    readonly enterKeyHint: "enterkeyhint";
    readonly fetchPriority: "fetchpriority";
    readonly fillOpacity: "fill-opacity";
    readonly fillRule: "fill-rule";
    readonly floodColor: "flood-color";
    readonly floodOpacity: "flood-opacity";
    readonly fontFamily: "font-family";
    readonly fontSize: "font-size";
    readonly fontSizeAdjust: "font-size-adjust";
    readonly fontStretch: "font-stretch";
    readonly fontStyle: "font-style";
    readonly fontVariant: "font-variant";
    readonly fontWeight: "font-weight";
    readonly formAction: "formaction";
    readonly formEncType: "formenctype";
    readonly formMethod: "formmethod";
    readonly formNoValidate: "formnovalidate";
    readonly formTarget: "formtarget";
    readonly frameBorder: "frameborder";
    readonly glyphName: "glyph-name";
    readonly glyphOrientationHorizontal: "glyph-orientation-horizontal";
    readonly glyphOrientationVertical: "glyph-orientation-vertical";
    readonly horizAdvX: "horiz-adv-x";
    readonly horizOriginX: "horiz-origin-x";
    readonly hrefLang: "hreflang";
    readonly htmlFor: "for";
    readonly httpEquiv: "http-equiv";
    readonly imageRendering: "image-rendering";
    readonly imageSizes: "imagesizes";
    readonly imageSrcSet: "imagesrcset";
    readonly innerHTML: "innerhtml";
    readonly inputMode: "inputmode";
    readonly itemID: "itemid";
    readonly itemProp: "itemprop";
    readonly itemRef: "itemref";
    readonly itemScope: "itemscope";
    readonly itemType: "itemtype";
    readonly keyParams: "keyparams";
    readonly keyType: "keytype";
    readonly letterSpacing: "letter-spacing";
    readonly lightingColor: "lighting-color";
    readonly marginHeight: "marginheight";
    readonly marginWidth: "marginwidth";
    readonly markerEnd: "marker-end";
    readonly markerMid: "marker-mid";
    readonly markerStart: "marker-start";
    readonly maxLength: "maxlength";
    readonly mediaGroup: "mediagroup";
    readonly minLength: "minlength";
    readonly noModule: "nomodule";
    readonly noValidate: "novalidate";
    readonly overlinePosition: "overline-position";
    readonly overlineThickness: "overline-thickness";
    readonly paintOrder: "paint-order";
    readonly panose1: "panose-1";
    readonly playsInline: "playsinline";
    readonly pointerEvents: "pointer-events";
    readonly radioGroup: "radiogroup";
    readonly readOnly: "readonly";
    readonly referrerPolicy: "referrerpolicy";
    readonly renderingIntent: "rendering-intent";
    readonly rowSpan: "rowspan";
    readonly shapeRendering: "shape-rendering";
    readonly spellCheck: "spellcheck";
    readonly srcDoc: "srcdoc";
    readonly srcLang: "srclang";
    readonly srcSet: "srcset";
    readonly stopColor: "stop-color";
    readonly stopOpacity: "stop-opacity";
    readonly strikethroughPosition: "strikethrough-position";
    readonly strikethroughThickness: "strikethrough-thickness";
    readonly strokeDasharray: "stroke-dasharray";
    readonly strokeDashoffset: "stroke-dashoffset";
    readonly strokeLinecap: "stroke-linecap";
    readonly strokeLinejoin: "stroke-linejoin";
    readonly strokeMiterlimit: "stroke-miterlimit";
    readonly strokeOpacity: "stroke-opacity";
    readonly strokeWidth: "stroke-width";
    readonly suppressContentEditableWarning: "suppresscontenteditablewarning";
    readonly suppressHydrationWarning: "suppresshydrationwarning";
    readonly tabIndex: "tabindex";
    readonly textAnchor: "text-anchor";
    readonly textDecoration: "text-decoration";
    readonly textRendering: "text-rendering";
    readonly transformOrigin: "transform-origin";
    readonly underlinePosition: "underline-position";
    readonly underlineThickness: "underline-thickness";
    readonly unicodeBidi: "unicode-bidi";
    readonly unicodeRange: "unicode-range";
    readonly unitsPerEm: "units-per-em";
    readonly useMap: "usemap";
    readonly vAlphabetic: "v-alphabetic";
    readonly vHanging: "v-hanging";
    readonly vIdeographic: "v-ideographic";
    readonly vMathematical: "v-mathematical";
    readonly vectorEffect: "vector-effect";
    readonly vertAdvY: "vert-adv-y";
    readonly vertOriginX: "vert-origin-x";
    readonly vertOriginY: "vert-origin-y";
    readonly wordSpacing: "word-spacing";
    readonly writingMode: "writing-mode";
    readonly xHeight: "x-height";
    readonly xlinkActuate: "xlink:actuate";
    readonly xlinkArcrole: "xlink:arcrole";
    readonly xlinkHref: "xlink:href";
    readonly xlinkRole: "xlink:role";
    readonly xlinkShow: "xlink:show";
    readonly xlinkTitle: "xlink:title";
    readonly xlinkType: "xlink:type";
    readonly xmlBase: "xml:base";
    readonly xmlLang: "xml:lang";
    readonly xmlSpace: "xmlspace";
    readonly xmlnsXlink: "xmlns:xlink";
    readonly onChange: "oninput";
};
type Table = typeof reactMappings;
/** The table plus the all-lowercase form of every name. */
type Mappings = Table & {
    [K in keyof Table as Lowercase<K>]: Table[K];
};
/** HTML/SVG attribute name -> the React name(s) the table maps to it. */
type MappedNames = {
    [K in keyof Mappings as Mappings[K]]: K;
};
/** The attribute a name becomes at runtime (see `convert` below). */
type Converted<N> = N extends keyof Mappings ? Mappings[N] : N extends `on${string}` ? Lowercase<N> : N;
/** Candidate React names for attribute `K`: the table's names, else K, plus camelCased handlers. */
type Candidates<K> = (K extends keyof MappedNames ? MappedNames[K] : K extends `on${string}` ? never : K) | (K extends `on${infer E}` ? `on${Capitalize<E>}` : never);
/** The candidates `C` that convert back to `K` (distributes over `C`). */
type ConvertsTo<C, K> = C extends PropertyKey ? Converted<C> extends K ? C : never : never;
/** The React names for attribute `K` (e.g. no `onChange` for `onchange`: it becomes oninput). */
type ReactName<K> = ConvertsTo<Candidates<K>, K>;
/** An element's attributes with React names; the non-object forms (generators, …) are dropped. */
type ReactAttributes<A> = A extends readonly unknown[] | AsyncIterable<unknown> | PromiseLike<unknown> | ((...args: never[]) => unknown) ? never : {
    [K in keyof A as ReactName<K>]: A[K];
};
export declare namespace JSX {
    type Element = SkruvJSX.Element;
    type ElementType = SkruvJSX.ElementType;
    /** The prop JSX children are passed in, so TypeScript checks them against its type. */
    interface ElementChildrenAttribute {
        children: unknown;
    }
    type IntrinsicElements = {
        [K in keyof SkruvJSX.IntrinsicElements]: K extends `${string}-${string}` ? SkruvJSX.IntrinsicElements[K] : ReactAttributes<SkruvJSX.IntrinsicElements[K]>;
    };
}
export declare const jsxs: (nodeName: Parameters<typeof skruvJsxs>[0], attributes?: Parameters<typeof skruvJsxs>[1]) => unknown;
export declare const jsx: typeof jsxs;
/** Used by the JSX transform in development mode (`jsx-dev-runtime`); the extra arguments are ignored. */
export declare const jsxDEV: typeof jsxs;
