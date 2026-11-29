// Runtime globals set by skruv's code paths, not part of @types/node:
//   - isSkruvSSR: set by utils/minidom.js while rendering server-side
//   - skruvSSRScript: the SSR script, assigned to globalThis by the SSR entry points
// Lives in types/ (not root/utils/tests) so the pre-release `cleanup` step, which
// deletes *.d.ts build artifacts from those locations, leaves this source file alone.
declare var isSkruvSSR: boolean
declare var skruvSSRScript: string
