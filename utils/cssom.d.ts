/**
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleDeclaration
 */
declare class CSSStyleDeclaration {
    length: number;
    parentRule: any;
    _importants: {};
    constructor();
    /**
     *
     * @param {string} name
     * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleDeclaration-getPropertyValue
     * @return {string} the value of the property if it has been explicitly set for this declaration block.
     * Returns the empty string if the property has not been set.
     */
    getPropertyValue(name: string): string;
    /**
     *
     * @param {string} name
     * @param {string} value
     * @param {string} [priority=null] "important" or null
     * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleDeclaration-setProperty
     */
    setProperty(name: string, value: string, priority?: string): void;
    /**
     *
     * @param {string} name
     * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleDeclaration-removeProperty
     * @return {string} the value of the property if it has been explicitly set for this declaration block.
     * Returns the empty string if the property has not been set or the property name does not correspond to a known CSS property.
     */
    removeProperty(name: string): string;
    getPropertyCSSValue(): void;
    /**
     *
     * @param {String} name
     */
    getPropertyPriority(name: string): any;
    /**
     *   element.style.overflow = "auto"
     *   element.style.getPropertyShorthand("overflow-x")
     *   -> "overflow"
     */
    getPropertyShorthand(): void;
    isPropertyImplicit(): void;
    get cssText(): string;
    set cssText(text: string);
}
/**
 * @see http://dev.w3.org/csswg/cssom/#the-cssrule-interface
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSRule
 */
declare class CSSRule {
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
    constructor();
}
/**
 * @see https://drafts.csswg.org/cssom/#the-cssgroupingrule-interface
 */
declare class CSSGroupingRule extends CSSRule {
    cssRules: any[];
    constructor();
    /**
     * Used to insert a new CSS rule to a list of CSS rules.
     *
     * @example
     *   cssGroupingRule.cssText
     *   -> "body{margin:0;}"
     *   cssGroupingRule.insertRule("img{border:none;}", 1)
     *   -> 1
     *   cssGroupingRule.cssText
     *   -> "body{margin:0;}img{border:none;}"
     *
     * @param {string} rule
     * @param {number} [index]
     * @see https://www.w3.org/TR/cssom-1/#dom-cssgroupingrule-insertrule
     * @return {number} The index within the grouping rule's collection of the newly inserted rule.
     */
    insertRule(rule: string, index?: number): number;
    /**
     * Used to delete a rule from the grouping rule.
     *
     *   cssGroupingRule.cssText
     *   -> "img{border:none;}body{margin:0;}"
     *   cssGroupingRule.deleteRule(0)
     *   cssGroupingRule.cssText
     *   -> "body{margin:0;}"
     *
     * @param {number} index within the grouping rule's rule list of the rule to remove.
     * @see https://www.w3.org/TR/cssom-1/#dom-cssgroupingrule-deleterule
     */
    deleteRule(index: number): void;
}
/**
 * @see https://www.w3.org/TR/css-conditional-3/#the-cssconditionrule-interface
 */
declare class CSSConditionRule extends CSSGroupingRule {
    conditionText: string;
    constructor();
    set cssText(cssText: any);
    get cssText(): any;
}
/**
 * @constructor
 * @see http://dev.w3.org/csswg/cssom/#cssstylerule
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleRule
 */
declare class CSSStyleRule extends CSSRule {
    selectorText: string;
    style: CSSStyleDeclaration;
    type: number;
    constructor();
    get cssText(): string;
    set cssText(cssText: string);
    /**
     * NON-STANDARD
     * lightweight version of parse.js.
     * @param {string} ruleText
     * @return CSSStyleRule
     */
    parse(ruleText: string): CSSStyleRule;
}
/**
 * @see http://dev.w3.org/csswg/cssom/#the-medialist-interface
 */
declare class MediaList {
    length: number;
    constructor();
    /**
   * @return {string}
   */
    get mediaText(): string;
    /**
     * @param {string} value
     */
    set mediaText(value: string);
    /**
     * @param {string} medium
     */
    appendMedium(medium: string): void;
    /**
     * @param {string} medium
     */
    deleteMedium(medium: string): void;
}
/**
 * @see http://dev.w3.org/csswg/cssom/#cssmediarule
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSMediaRule
 */
declare class CSSMediaRule extends CSSConditionRule {
    media: MediaList;
    type: number;
    constructor();
    get conditionText(): string;
    set conditionText(value: string);
    get cssText(): string;
}
/**
 * @see https://drafts.csswg.org/css-conditional-3/#the-csssupportsrule-interface
 */
declare class CSSSupportsRule extends CSSConditionRule {
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @constructor
 * @see http://dev.w3.org/csswg/cssom/#cssimportrule
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSImportRule
 */
declare class CSSImportRule extends CSSRule {
    href: string;
    media: MediaList;
    styleSheet: CSSStyleSheet;
    type: number;
    constructor();
    get cssText(): string;
    set cssText(cssText: string);
}
/**
 * @see http://dev.w3.org/csswg/cssom/#css-font-face-rule
 */
declare class CSSFontFaceRule extends CSSRule {
    style: CSSStyleDeclaration;
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @see http://www.w3.org/TR/shadow-dom/#host-at-rule
 */
declare class CSSHostRule extends CSSRule {
    cssRules: any[];
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @see http://dev.w3.org/csswg/cssom/#the-stylesheet-interface
 */
declare class StyleSheet {
    parentStyleSheet: any;
    constructor();
}
/**
 * @constructor
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleSheet
 */
declare class CSSStyleSheet extends StyleSheet {
    cssRules: any[];
    constructor();
    /**
    * Used to insert a new rule into the style sheet. The new rule now becomes part of the cascade.
    *
    *   sheet = new Sheet("body {margin: 0}")
    *   sheet.toString()
    *   -> "body{margin:0;}"
    *   sheet.insertRule("img {border: none}", 0)
    *   -> 0
    *   sheet.toString()
    *   -> "img{border:none;}body{margin:0;}"
    *
    * @param {string} rule
    * @param {number} index
    * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleSheet-insertRule
    * @return {number} The index within the style sheet's rule collection of the newly inserted rule.
    */
    insertRule(rule: string, index: number): number;
    /**
     * Used to delete a rule from the style sheet.
     *
     *   sheet = new Sheet("img{border:none} body{margin:0}")
     *   sheet.toString()
     *   -> "img{border:none;}body{margin:0;}"
     *   sheet.deleteRule(0)
     *   sheet.toString()
     *   -> "body{margin:0;}"
     *
     * @param {number} index within the style sheet's rule list of the rule to remove.
     * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSStyleSheet-deleteRule
     */
    deleteRule(index: number): void;
    /**
   * NON-STANDARD
   * @return {string} serialize stylesheet
   */
    toString(): string;
}
/**
 * @constructor
 * @see http://www.w3.org/TR/css3-animations/#DOM-CSSKeyframesRule
 */
declare class CSSKeyframesRule extends CSSRule {
    name: string;
    cssRules: any[];
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @constructor
 * @see http://www.w3.org/TR/css3-animations/#DOM-CSSKeyframeRule
 */
declare class CSSKeyframeRule extends CSSRule {
    keyText: string;
    style: CSSStyleDeclaration;
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @see https://developer.mozilla.org/en/CSS/@-moz-document
 */
declare class MatcherList {
    length: number;
    constructor();
    /**
   * @return {string}
   */
    get matcherText(): string;
    /**
     * @param {string} value
     */
    set matcherText(value: string);
    /**
     * @param {string} matcher
     */
    appendMatcher(matcher: string): void;
    /**
     * @param {string} matcher
     */
    deleteMatcher(matcher: string): void;
}
/**
 * @constructor
 * @see https://developer.mozilla.org/en/CSS/@-moz-document
 */
declare class CSSDocumentRule extends CSSRule {
    matcher: MatcherList;
    cssRules: any[];
    type: number;
    constructor();
    get cssText(): string;
}
/**
 * @constructor
 * @see http://www.w3.org/TR/DOM-Level-2-Style/css.html#CSS-CSSValue
 */
declare class CSSValue {
    set cssText(text: void);
    get cssText(): void;
    _getConstructorName(): string;
}
/**
 * @constructor
 * @see http://msdn.microsoft.com/en-us/library/ms537634(v=vs.85).aspx
 *
 */
declare class CSSValueExpression extends CSSValue {
    _token: any;
    _idx: any;
    constructor(token: any, idx: any);
    /**
     * parse css expression() value
     *
     * @return {Object}
     *         - error:
     *         or
     *         - idx:
     *         - expression:
     *
     * Example:
     *
     * .selector {
     *    zoom: expression(documentElement.clientWidth > 1000 ? '1000px' : 'auto');
    * }
    */
    parse(): Object;
    /**
     *
     * @return {Object|false}
     *          - idx:
     *          - text:
     *          or
     *          - error:
     *          or
     *          false
     *
     */
    _parseJSComment(token: any, idx: any): Object | false;
    /**
     *
     * @return {Object|false}
     *          - idx:
     *          - text:
     *          or
     *          false
     *
     */
    _parseJSString(token: any, idx: any, sep: any): Object | false;
    /**
     * parse regexp in css expression
     *
     * @return {Object|false}
     *        - idx:
     *        - regExp:
     *        or
     *        false
     */
    _parseJSRexExp(token: any, idx: any): Object | false;
    /**
     *
     * find next sep(same line) index in `token`
     *
     * @return {Number}
     *
     */
    _findMatchedIdx(token: any, idx: any, sep: any): number;
}
/**
 * @param {string} token
 */
declare function parse(token: string): CSSStyleSheet;
/**
 * Produces a deep copy of stylesheet — the instance variables of stylesheet are copied recursively.
 * @param {CSSStyleSheet} stylesheet
 * @nosideeffects
 * @return {CSSStyleSheet}
 */
declare function clone(stylesheet: CSSStyleSheet): CSSStyleSheet;
declare const _default: {
    CSSStyleDeclaration: typeof CSSStyleDeclaration;
    CSSRule: typeof CSSRule;
    CSSGroupingRule: typeof CSSGroupingRule;
    CSSConditionRule: typeof CSSConditionRule;
    CSSStyleRule: typeof CSSStyleRule;
    MediaList: typeof MediaList;
    CSSMediaRule: typeof CSSMediaRule;
    CSSSupportsRule: typeof CSSSupportsRule;
    CSSImportRule: typeof CSSImportRule;
    CSSFontFaceRule: typeof CSSFontFaceRule;
    CSSHostRule: typeof CSSHostRule;
    StyleSheet: typeof StyleSheet;
    CSSStyleSheet: typeof CSSStyleSheet;
    CSSKeyframesRule: typeof CSSKeyframesRule;
    CSSKeyframeRule: typeof CSSKeyframeRule;
    MatcherList: typeof MatcherList;
    CSSDocumentRule: typeof CSSDocumentRule;
    CSSValue: typeof CSSValue;
    CSSValueExpression: typeof CSSValueExpression;
    parse: typeof parse;
    clone: typeof clone;
};
export default _default;
