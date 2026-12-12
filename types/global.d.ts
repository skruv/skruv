// Runtime globals set by skruv's code paths, not part of @types/node or lib.dom:
//   - isSkruvSSR: true while rendering server-side or in tests (set by
//     utils/minidom.js); undefined in the browser
//   - skruvSSRScript: the app bundle, set by the SSR entry points (skruv-ssr,
//     skruv-ssg, renderBundle) so the app can inline it in a <script>;
//     undefined in the browser
// Published with the package and referenced from utilityTypes.ts, so apps that
// read `globalThis.isSkruvSSR` type-check without declaring it themselves.
// Lives in types/ (not root/utils/tests) so the pre-release `cleanup` step, which
// deletes *.d.ts build artifacts from those locations, leaves this source file alone.
declare var isSkruvSSR: boolean | undefined
declare var skruvSSRScript: string | undefined
