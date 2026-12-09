import { cn } from "cn"

/**
 * The FormFlow mark: three answer lines of falling length on the iris
 * gradient. Pure CSS and inline SVG (no gradient ids), so any number of marks
 * can share a page. Decorative: the product name always sits beside it.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-slot="brand-mark"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[0.5625rem] bg-linear-to-br from-brand-from to-brand-to text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_1px_2px_rgb(13_17_38/0.32)]",
        className,
      )}
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="size-[62.5%]" focusable="false">
        <rect x="2" y="3.3" width="16" height="3.4" rx="1.7" />
        <rect x="2" y="8.3" width="11" height="3.4" rx="1.7" fillOpacity="0.8" />
        <rect x="2" y="13.3" width="6" height="3.4" rx="1.7" fillOpacity="0.6" />
      </svg>
    </span>
  )
}
