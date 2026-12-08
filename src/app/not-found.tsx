import { FileQuestion } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-muted">
          <FileQuestion className="size-8 text-muted-foreground" strokeWidth={1.75} aria-hidden />
        </div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-text-secondary">
          The page may have moved, or the link may be incomplete. Check the address, or go back to the start.
        </p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/admin">Go to the dashboard</Link>
        </Button>
      </div>
    </main>
  )
}
