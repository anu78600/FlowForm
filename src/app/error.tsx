"use client"

import { ErrorState } from "@/components/feedback/error-state"

export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <ErrorState error={error} retry={retry} />
    </main>
  )
}
