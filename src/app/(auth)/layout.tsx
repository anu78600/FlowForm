import { AuthShowcase } from "@/components/auth/auth-showcase"
import { BrandMark } from "@/components/brand/brand-mark"

/**
 * Sign-in pages: the form on a white column, and from large screens up the
 * ink brand panel beside it. No navigation.
 */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh bg-card lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex min-w-0 flex-col px-6 py-6 sm:px-12 sm:py-10">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-[1.0625rem] font-bold tracking-[-0.01em]">FormFlow</span>
        </div>
        <div className="mx-auto flex w-full max-w-[24rem] flex-1 flex-col justify-center py-12">{children}</div>
        <p className="text-xs text-muted-foreground">Need access? Ask your FormFlow administrator.</p>
      </main>
      <AuthShowcase />
    </div>
  )
}
