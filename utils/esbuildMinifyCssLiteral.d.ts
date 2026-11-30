import * as esbuild from "esbuild-wasm";
export type Template = {
    start: number;
    end: number;
    quasis: [number, number][];
    exprs: [number, number][];
};
/**
 * Find the `css` tagged templates in JS/TS source: `` css`…` `` (also as a
 * member, `` x.css`…` ``) and the comment tags `` /*css*\/`…` `` and
 * `` /* css *\/`…` ``. A small scanner skips comments, strings, regular
 * expressions and other templates, so text that only looks like a tag is
 * ignored. JSX text is scanned as code (see README "Scoped CSS"): a closing
 * tag's `/` (`</p>`) starts a regular expression and a quote (`Don't`) a
 * string, each to the end of the line, so a template later on that line is
 * missed; a lone backtick pairs with the next backtick in the file.
 * @param {string} src
 * @returns {Template[]}
 */
export declare const findCssTemplates: (src: string) => Template[];
/** @type {esbuild.Plugin} */
declare const minifyCssLiteral: esbuild.Plugin;
export default minifyCssLiteral;
