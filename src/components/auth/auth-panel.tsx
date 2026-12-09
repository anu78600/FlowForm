import type { ReactNode } from "react"

/** The heading, form and footer of a sign-in page, on the white column of the auth layout. */
export function AuthPanel({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div>
      <h1 className="text-[1.75rem] leading-9 font-semibold tracking-[-0.02em]">{title}</h1>
      {description ? <p className="mt-2 text-[0.9375rem] leading-6 text-text-secondary">{description}</p> : null}
      <div className="mt-8">{children}</div>
      {footer ? <div className="mt-6 text-sm text-text-secondary">{footer}</div> : null}
    </div>
  )
}
