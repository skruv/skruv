// JSX runtime for skruv with React-style attribute names (className, htmlFor,
// onClick, strokeWidth, …): `"jsxImportSource": "skruv/react"` resolves to this
// file. The element types are skruv's (from ./jsx-runtime.ts), with every
// attribute renamed through the same table the runtime converts with, so the
// types cannot drift from skruv's or from the conversion.
import type { JSX as SkruvJSX } from "./jsx-runtime.js"
import { Fragment, jsxs as skruvJsxs } from "./jsx-runtime.js"

export { Fragment }

/**
 * React attribute names that differ from the HTML/SVG ones, and what they become.
 * camelCase SVG attributes (viewBox, gradientTransform, …) are not listed: SVG
 * attribute names are case-sensitive, so they are used as they are.
 */
const reactMappings = {
  accentHeight: "accent-height",
  accentheight: "accent-height",
  acceptCharset: "accept-charset",
  acceptcharset: "accept-charset",
  accessKey: "accesskey",
  alignmentBaseline: "alignment-baseline",
  alignmentbaseline: "alignment-baseline",
  allowFullScreen: "allowfullscreen",
  arabicForm: "arabic-form",
  arabicform: "arabic-form",
  autoCapitalize: "autocapitalize",
  autoComplete: "autocomplete",
  autoCorrect: "autocorrect",
  autoFocus: "autofocus",
  autoPlay: "autoplay",
  autoSave: "autosave",
  baselineShift: "baseline-shift",
  baselineshift: "baseline-shift",
  capHeight: "cap-height",
  capheight: "cap-height",
  cellPadding: "cellpadding",
  cellSpacing: "cellspacing",
  charSet: "charset",
  classID: "classid",
  className: "class",
  classname: "class",
  clipPath: "clip-path",
  clipRule: "clip-rule",
  clippath: "clip-path",
  cliprule: "clip-rule",
  colSpan: "colspan",
  colorInterpolation: "color-interpolation",
  colorInterpolationFilters: "color-interpolation-filters",
  colorProfile: "color-profile",
  colorRendering: "color-rendering",
  colorinterpolation: "color-interpolation",
  colorinterpolationfilters: "color-interpolation-filters",
  colorprofile: "color-profile",
  colorrendering: "color-rendering",
  contentEditable: "contenteditable",
  contextMenu: "contextmenu",
  controlsList: "controlslist",
  crossOrigin: "crossorigin",
  dangerouslySetInnerHTML: "dangerouslysetinnerhtml",
  dateTime: "datetime",
  defaultChecked: "defaultchecked",
  defaultValue: "defaultvalue",
  disablePictureInPicture: "disablepictureinpicture",
  disableRemotePlayback: "disableremoteplayback",
  dominantBaseline: "dominant-baseline",
  dominantbaseline: "dominant-baseline",
  enableBackground: "enable-background",
  enablebackground: "enable-background",
  encType: "enctype",
  enterKeyHint: "enterkeyhint",
  fetchPriority: "fetchpriority",
  fillOpacity: "fill-opacity",
  fillRule: "fill-rule",
  fillopacity: "fill-opacity",
  fillrule: "fill-rule",
  floodColor: "flood-color",
  floodOpacity: "flood-opacity",
  floodcolor: "flood-color",
  floodopacity: "flood-opacity",
  fontFamily: "font-family",
  fontSize: "font-size",
  fontSizeAdjust: "font-size-adjust",
  fontStretch: "font-stretch",
  fontStyle: "font-style",
  fontVariant: "font-variant",
  fontWeight: "font-weight",
  fontfamily: "font-family",
  fontsize: "font-size",
  fontsizeadjust: "font-size-adjust",
  fontstretch: "font-stretch",
  fontstyle: "font-style",
  fontvariant: "font-variant",
  fontweight: "font-weight",
  formAction: "formaction",
  formEncType: "formenctype",
  formMethod: "formmethod",
  formNoValidate: "formnovalidate",
  formTarget: "formtarget",
  frameBorder: "frameborder",
  glyphName: "glyph-name",
  glyphOrientationHorizontal: "glyph-orientation-horizontal",
  glyphOrientationVertical: "glyph-orientation-vertical",
  glyphname: "glyph-name",
  glyphorientationhorizontal: "glyph-orientation-horizontal",
  glyphorientationvertical: "glyph-orientation-vertical",
  horizAdvX: "horiz-adv-x",
  horizOriginX: "horiz-origin-x",
  horizadvx: "horiz-adv-x",
  horizoriginx: "horiz-origin-x",
  hrefLang: "hreflang",
  htmlFor: "for",
  htmlfor: "for",
  httpEquiv: "http-equiv",
  httpequiv: "http-equiv",
  imageRendering: "image-rendering",
  imageSizes: "imagesizes",
  imageSrcSet: "imagesrcset",
  imagerendering: "image-rendering",
  innerHTML: "innerhtml",
  inputMode: "inputmode",
  itemID: "itemid",
  itemProp: "itemprop",
  itemRef: "itemref",
  itemScope: "itemscope",
  itemType: "itemtype",
  keyParams: "keyparams",
  keyType: "keytype",
  letterSpacing: "letter-spacing",
  letterspacing: "letter-spacing",
  lightingColor: "lighting-color",
  lightingcolor: "lighting-color",
  marginHeight: "marginheight",
  marginWidth: "marginwidth",
  markerEnd: "marker-end",
  markerMid: "marker-mid",
  markerStart: "marker-start",
  markerend: "marker-end",
  markermid: "marker-mid",
  markerstart: "marker-start",
  maxLength: "maxlength",
  mediaGroup: "mediagroup",
  minLength: "minlength",
  noModule: "nomodule",
  noValidate: "novalidate",
  overlinePosition: "overline-position",
  overlineThickness: "overline-thickness",
  overlineposition: "overline-position",
  overlinethickness: "overline-thickness",
  paintOrder: "paint-order",
  paintorder: "paint-order",
  panose1: "panose-1",
  playsInline: "playsinline",
  pointerEvents: "pointer-events",
  pointerevents: "pointer-events",
  radioGroup: "radiogroup",
  readOnly: "readonly",
  referrerPolicy: "referrerpolicy",
  renderingIntent: "rendering-intent",
  renderingintent: "rendering-intent",
  rowSpan: "rowspan",
  shapeRendering: "shape-rendering",
  shaperendering: "shape-rendering",
  spellCheck: "spellcheck",
  srcDoc: "srcdoc",
  srcLang: "srclang",
  srcSet: "srcset",
  stopColor: "stop-color",
  stopOpacity: "stop-opacity",
  stopcolor: "stop-color",
  stopopacity: "stop-opacity",
  strikethroughPosition: "strikethrough-position",
  strikethroughThickness: "strikethrough-thickness",
  strikethroughposition: "strikethrough-position",
  strikethroughthickness: "strikethrough-thickness",
  strokeDasharray: "stroke-dasharray",
  strokeDashoffset: "stroke-dashoffset",
  strokeLinecap: "stroke-linecap",
  strokeLinejoin: "stroke-linejoin",
  strokeMiterlimit: "stroke-miterlimit",
  strokeOpacity: "stroke-opacity",
  strokeWidth: "stroke-width",
  strokedasharray: "stroke-dasharray",
  strokedashoffset: "stroke-dashoffset",
  strokelinecap: "stroke-linecap",
  strokelinejoin: "stroke-linejoin",
  strokemiterlimit: "stroke-miterlimit",
  strokeopacity: "stroke-opacity",
  strokewidth: "stroke-width",
  suppressContentEditableWarning: "suppresscontenteditablewarning",
  suppressHydrationWarning: "suppresshydrationwarning",
  tabIndex: "tabindex",
  textAnchor: "text-anchor",
  textDecoration: "text-decoration",
  textRendering: "text-rendering",
  textanchor: "text-anchor",
  textdecoration: "text-decoration",
  textrendering: "text-rendering",
  transformOrigin: "transform-origin",
  transformorigin: "transform-origin",
  underlinePosition: "underline-position",
  underlineThickness: "underline-thickness",
  underlineposition: "underline-position",
  underlinethickness: "underline-thickness",
  unicodeBidi: "unicode-bidi",
  unicodeRange: "unicode-range",
  unicodebidi: "unicode-bidi",
  unicoderange: "unicode-range",
  unitsPerEm: "units-per-em",
  unitsperem: "units-per-em",
  useMap: "usemap",
  vAlphabetic: "v-alphabetic",
  vHanging: "v-hanging",
  vIdeographic: "v-ideographic",
  vMathematical: "v-mathematical",
  valphabetic: "v-alphabetic",
  vectorEffect: "vector-effect",
  vectoreffect: "vector-effect",
  vertAdvY: "vert-adv-y",
  vertOriginX: "vert-origin-x",
  vertOriginY: "vert-origin-y",
  vertadvy: "vert-adv-y",
  vertoriginx: "vert-origin-x",
  vertoriginy: "vert-origin-y",
  vhanging: "v-hanging",
  videographic: "v-ideographic",
  vmathematical: "v-mathematical",
  wordSpacing: "word-spacing",
  wordspacing: "word-spacing",
  writingMode: "writing-mode",
  writingmode: "writing-mode",
  xHeight: "x-height",
  xheight: "x-height",
  xlinkActuate: "xlink:actuate",
  xlinkArcrole: "xlink:arcrole",
  xlinkHref: "xlink:href",
  xlinkRole: "xlink:role",
  xlinkShow: "xlink:show",
  xlinkTitle: "xlink:title",
  xlinkType: "xlink:type",
  xlinkactuate: "xlink:actuate",
  xlinkarcrole: "xlink:arcrole",
  xlinkhref: "xlink:href",
  xlinkrole: "xlink:role",
  xlinkshow: "xlink:show",
  xlinktitle: "xlink:title",
  xlinktype: "xlink:type",
  xmlBase: "xml:base",
  xmlLang: "xml:lang",
  xmlSpace: "xmlspace",
  xmlbase: "xml:base",
  xmllang: "xml:lang",
  xmlnsXlink: "xmlns:xlink",
  xmlnsxlink: "xmlns:xlink",
  // This is stupid and I hate it.
  onChange: "oninput",
  onchange: "oninput",
} as const satisfies Record<string, string>

type Mappings = typeof reactMappings

/** HTML/SVG attribute name -> the React name(s) the table maps to it. */
type MappedNames = { [K in keyof Mappings as Mappings[K]]: K }

/** The attribute a name becomes at runtime (see `convert` below). */
type Converted<N> = N extends keyof Mappings
  ? Mappings[N]
  : N extends `on${string}`
    ? Lowercase<N>
    : N

/** Candidate React names for attribute `K`: the table's names, else K, plus camelCased handlers. */
type Candidates<K> =
  | (K extends keyof MappedNames
      ? MappedNames[K]
      : K extends `on${string}`
        ? never
        : K)
  | (K extends `on${infer E}` ? `on${Capitalize<E>}` : never)

/** The candidates `C` that convert back to `K` (distributes over `C`). */
type ConvertsTo<C, K> = C extends PropertyKey
  ? Converted<C> extends K
    ? C
    : never
  : never

/** The React names for attribute `K` (e.g. no `onChange` for `onchange`: it becomes oninput). */
type ReactName<K> = ConvertsTo<Candidates<K>, K>

/** An element's attributes with React names; the non-object forms (generators, …) are dropped. */
type ReactAttributes<A> = A extends
  | readonly unknown[]
  | AsyncIterable<unknown>
  | PromiseLike<unknown>
  | ((...args: never[]) => unknown)
  ? never
  : { [K in keyof A as ReactName<K>]: A[K] }

export namespace JSX {
  export type Element = SkruvJSX.Element
  export type ElementType = SkruvJSX.ElementType
  /** The prop JSX children are passed in, so TypeScript checks them against its type. */
  export interface ElementChildrenAttribute {
    children: unknown
  }
  export type IntrinsicElements = {
    [K in keyof SkruvJSX.IntrinsicElements]: K extends `${string}-${string}`
      ? SkruvJSX.IntrinsicElements[K] // custom elements: attributes are passed through unchanged
      : ReactAttributes<SkruvJSX.IntrinsicElements[K]>
  }
}

const mappings: Record<string, string | undefined> = reactMappings

/** React attribute names -> HTML/SVG names. The table wins, so onChange becomes oninput like in React. */
const convert = (attributes: Record<string, unknown>) => {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(attributes)) {
    const lower = key.toLowerCase()
    out[
      mappings[key] ??
        (key[0] === "o" && key[1] === "n" && key !== lower ? lower : key)
    ] = attributes[key]
  }
  return out
}

export const jsxs = (
  nodeName: Parameters<typeof skruvJsxs>[0],
  attributes: Parameters<typeof skruvJsxs>[1] = { children: [] },
) =>
  skruvJsxs(
    nodeName,
    typeof nodeName === "string" &&
      nodeName !== Fragment &&
      !nodeName.includes("-")
      ? convert(attributes)
      : attributes,
  )

export const jsx = jsxs
/** Used by the JSX transform in development mode (`jsx-dev-runtime`); the extra arguments are ignored. */
export const jsxDEV = jsxs
