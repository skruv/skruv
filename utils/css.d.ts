/**
 * Scoped CSS helper
 * @param {TemplateStringsArray} strings
 * @param {(String | Number | Boolean | undefined)[]} keys
 * @returns {string}
 */
export declare const css: (strings: TemplateStringsArray, ...keys: (string | number | boolean | undefined)[]) => string;
/**
 * @returns {AsyncGenerator<string>}
 */
export declare function cssTextGenerator(): AsyncGenerator<string>;
