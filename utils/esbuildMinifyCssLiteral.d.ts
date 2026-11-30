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
 * ignored. JSX text is scanned as code; a quote in it (`Don't`) ends at the
 * end of the line, like an unterminated string.
 * @param {string} src
 * @returns {Template[]}
 */
export declare const findCssTemplates: (src: string) => Template[];
/** @type {esbuild.Plugin} */
declare const minifyCssLiteral: esbuild.Plugin;
export default minifyCssLiteral;
