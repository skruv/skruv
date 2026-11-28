// Runtime globals set by skruv's code paths, not part of @types/node:
//   - CSSOM: the CSS parser, assigned to globalThis by utils/css.js and utils/minidom.js
//   - isSkruvSSR: set by utils/minidom.js while rendering server-side
//   - Deno: the Deno runtime global (these utils work with both node and deno)
//   - skruvSSRScript: the SSR script, assigned to globalThis by the SSR entry points
// Lives in types/ (not root/utils/tests) so the pre-release `cleanup` step, which
// deletes *.d.ts build artifacts from those locations, leaves this source file alone.
declare var CSSOM: any
declare var isSkruvSSR: boolean
declare var Deno: {
  args: string[]
  exit: (code: number) => void
}
declare var skruvSSRScript: string
