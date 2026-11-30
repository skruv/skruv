/**
 * Scoped CSS helper: returns a class name, and wraps the stylesheet in a
 * native `@scope` rule for elements with that class. `:scope` is the element
 * itself; other selectors match inside it.
 * @param {TemplateStringsArray} strings
 * @param {(String | Number | Boolean | undefined)[]} keys
 * @returns {string}
 */
export declare const css: (strings: TemplateStringsArray, ...keys: (string | number | boolean | undefined)[]) => string;
/**
 * @returns {AsyncGenerator<string>}
 */
export declare function cssTextGenerator(): AsyncGenerator<string>;
