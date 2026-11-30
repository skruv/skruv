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
 * Yields the CSS of every stylesheet registered with the css tag, then again
 * after each new one. Any number of instances can run at once.
 * @returns {AsyncGenerator<string>}
 */
export declare function cssTextGenerator(): AsyncGenerator<string>;
