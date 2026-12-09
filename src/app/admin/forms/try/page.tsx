import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { BuilderSkeleton } from "@/components/form-builder/builder-skeleton"
import { FormBuilder } from "@/components/form-builder/form-builder"
import { FORM_TITLE_MAX } from "@/lib/forms/definition"
import { requireAdmin } from "@/server/auth"

export const metadata: Metadata = { title: "Try the builder" }

/**
 * The builder without a database (preview mode only): everything works except
 * saving, and the page says so. Once the database is connected, forms are
 * created and edited for real, so this page sends people to "Create form".
 */
export default function TryBuilderPage({ searchParams }: PageProps<"/admin/forms/try">) {
  return (
    <Suspense fallback={<BuilderSkeleton />}>
      <TryBuilderContent searchParams={searchParams} />
    </Suspense>
  )
}

function text(value: string | string[] | undefined, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

async function TryBuilderContent({ searchParams }: { searchParams: PageProps<"/admin/forms/try">["searchParams"] }) {
  const admin = await requireAdmin()
  if (admin.status !== "preview") redirect("/admin/forms/create")

  const params = await searchParams
  return (
    <FormBuilder
      source={{
        mode: "try",
        formId: null,
        slug: null,
        versionId: null,
        versionNumber: 1,
        revision: 0,
        liveVersionNumber: null,
        formStatus: null,
        definition: {
          title: text(params.title, FORM_TITLE_MAX) || "Untitled form",
          description: text(params.description, 5000) || null,
          confirmation_message: null,
          questions: [],
        },
        earlierKinds: [],
        repairs: [],
      }}
    />
  )
}
