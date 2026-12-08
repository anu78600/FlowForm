import { ClipboardList } from "lucide-react"

/** Sign-in pages: a single centred card on the canvas, no navigation. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ClipboardList className="size-4.5" aria-hidden />
        </span>
        <span className="text-lg font-semibold tracking-tight">FormFlow</span>
      </div>
      <div className="w-full max-w-[400px]">{children}</div>
    </main>
  )
}
