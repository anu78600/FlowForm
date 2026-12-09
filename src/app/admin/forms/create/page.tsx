import { FilePlus2 } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { requireAdmin } from "@/server/auth"

export const metadata: Metadata = { title: "Create form" }

export default function CreateFormPage() {
  return (
    <>
      <PageHeader
        title="Create form"
        description="Name the form, choose a category, then build it question by question."
      />
      <Suspense fallback={<CardSkeleton />}>
        <CreateFormContent />
      </Suspense>
    </>
  )
}

async function CreateFormContent() {
  await requireAdmin()
  return (
    <ModulePending
      icon={FilePlus2}
      emptyTitle="The form builder isn't built yet"
      noun={["form", "forms"]}
      existing={null}
      description="You'll drag in questions, set validation and conditional logic, preview on a phone frame, and publish when it's ready."
      phase={3}
      phaseText="Creating forms arrives with the form builder"
    />
  )
}
