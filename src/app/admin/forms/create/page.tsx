import type { Metadata } from "next"
import { Suspense } from "react"

import { CardSkeleton } from "@/components/feedback/skeletons"
import { PageHeader } from "@/components/layout/page-header"
import { requireAdmin } from "@/server/auth"
import { getAppUrl } from "@/server/env"
import { listCategories } from "@/server/queries/forms"

import { CreateForm } from "./create-form"

export const metadata: Metadata = { title: "Create form" }

export default function CreateFormPage() {
  return (
    <>
      <PageHeader
        title="Create form"
        description="Give the form a title and a link name. You'll add its questions next."
      />
      <Suspense fallback={<CardSkeleton rows={6} />}>
        <CreateFormContent />
      </Suspense>
    </>
  )
}

async function CreateFormContent() {
  const admin = await requireAdmin()
  const categories = admin.status === "admin" ? await listCategories(admin) : []
  return (
    <CreateForm
      categories={categories}
      linkPrefix={`${new URL(getAppUrl()).host}/forms/`}
      preview={admin.status === "preview"}
    />
  )
}
