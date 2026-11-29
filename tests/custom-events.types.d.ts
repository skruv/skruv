declare module "../utilityTypes.js" {
    interface SkruvCustomEventMap {
        "todo-added": CustomEvent<{
            id: number;
        }>;
    }
}
export declare const typed: (import("../utilityTypes.js").SkruvCustomHTMLElement | import("../utilityTypes.js").SkruvDivHTMLElement | import("../utilityTypes.js").SkruvSvgSVGElement)[];
export declare const rejected: import("../utilityTypes.js").SkruvDivHTMLElement[];
