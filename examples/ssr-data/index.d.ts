export type Todo = {
    text: string;
    done: boolean;
};
export type AppState = {
    todos: Todo[];
    loaded: boolean;
};
export declare const state: {
    todos: ({
        text: string;
        done: boolean;
    } & import("skruv/utilityTypes").StateMethods<Todo>)[] & import("skruv/utilityTypes").StateMethods<Todo[]> & import("../../utils/stateTypes.js").StateArrayWriters<Todo>;
    loaded: boolean;
} & import("skruv/utilityTypes").StateMethods<AppState>;
declare const doRender: () => Promise<void>;
export default doRender;
