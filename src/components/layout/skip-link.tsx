/** The id of the element the skip link jumps to. */
export const MAIN_CONTENT_ID = "main-content"

/**
 * The first Tab stop on every admin page: it jumps past the sidebar and the top
 * bar to the page itself (WCAG 2.4.1). It waits above the viewport and slides
 * into view while it has focus, so it never covers anything for mouse users. Its
 * shadow is added only on focus: while it waits, a shadow would reach into the
 * viewport and smudge the top bar.
 */
export function SkipLink() {
  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="fixed top-3 left-3 z-60 -translate-y-[calc(100%+1.5rem)] rounded-md bg-card px-3 py-2 text-sm font-semibold text-foreground shadow-none ring-1 ring-border transition-transform duration-150 focus:translate-y-0 focus:shadow-lg"
    >
      Skip to main content
    </a>
  )
}
