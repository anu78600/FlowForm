"use client"

import { ErrorState } from "@/components/feedback/error-state"

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorState error={error} retry={retry} />
}
