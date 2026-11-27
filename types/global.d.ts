// Runtime globals set by skruv's code paths, not part of @types/node:
//   - CSSOM: the CSS parser, assigned to globalThis by utils/css.js and utils/minidom.js
//   - isSkruvSSR: set by utils/minidom.js while rendering server-side
// Lives in types/ (not root/utils/tests) so the pre-release `cleanup` step, which
// deletes *.d.ts build artifacts from those locations, leaves this source file alone.
declare var CSSOM: any
declare var isSkruvSSR: boolean
