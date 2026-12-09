/** The id of the element the skip link jumps to. */
export const MAIN_CONTENT_ID = "main-content"

/**
 * The first Tab stop on every admin page: it jumps past the sidebar and the top
 * bar to the page itself (WCAG 2.4.1). It waits above the viewport and slides
 * into view while it has focus, so it never covers anything for mouse users.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="fixed top-3 left-3 z-60 -translate-y-[calc(100%+1rem)] rounded-md bg-card px-3 py-2 text-sm font-semibold text-foreground shadow-lg ring-1 ring-border transition-transform duration-150 focus:translate-y-0"
    >
      Skip to main content
    </a>
  )
}
