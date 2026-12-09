import { Archive, FileText, PencilLine } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { EmptyState } from "@/components/feedback/empty-state"
import { BuilderSkeleton } from "@/components/form-builder/builder-skeleton"
import { FormBuilder } from "@/components/form-builder/form-builder"
import { PageHeader } from "@/components/layout/page-header"
import { Button } from "@/components/ui/button"
import { liveVersion, type FormOverview } from "@/lib/forms/overview"
import { requireAdmin } from "@/server/auth"
import { getFormOverview, getFormVersion } from "@/server/queries/forms"

import { StartDraftButton } from "./start-draft"

export const metadata: Metadata = { title: "Edit form" }

const card = "rounded-lg bg-card shadow-xs ring-1 ring-border"

export default function EditFormPage({ params }: PageProps<"/admin/forms/[id]/edit">) {
  return (
    <Suspense fallback={<BuilderSkeleton />}>
      <EditFormContent params={params} />
    </Suspense>
  )
}

async function EditFormContent({ params }: { params: PageProps<"/admin/forms/[id]/edit">["params"] }) {
  const admin = await requireAdmin()
  if (admin.status === "preview") {
    return (
      <>
        <PageHeader title="Edit form" />
        <EmptyState
          className={card}
          icon={FileText}
          title="No forms in preview mode"
          description="Forms are kept in the database, which isn't connected yet. You can still try the builder: everything works except saving."
          action={
            <Button asChild>
              <Link href="/admin/forms/try">Try the builder</Link>
            </Button>
          }
        />
      </>
    )
  }

  const { id } = await params
  const form = await getFormOverview(admin, id)
  if (!form) notFound()

  if (form.status === "archived") {
    return (
      <>
        <PageHeader title={form.title} />
        <EmptyState
          className={card}
          icon={Archive}
          title="This form is archived"
          description="An archived form can't be edited. Restore it from its page first."
          action={
            <Button asChild variant="outline">
              <Link href={`/admin/forms/${form.id}`}>Go to the form</Link>
            </Button>
          }
        />
      </>
    )
  }

  const draft = form.draftVersionId ? await getFormVersion(admin, form.draftVersionId) : null
  // No draft, or it was published a moment ago: changes start from the live version.
  if (!draft || draft.status !== "draft") return <StartDraft form={form} />

  const live = liveVersion(form)
  return (
    <FormBuilder
      source={{
        mode: "edit",
        formId: form.id,
        slug: form.slug,
        versionId: draft.versionId,
        versionNumber: draft.versionNumber,
        revision: draft.revision,
        liveVersionNumber: live?.versionNumber ?? null,
        formStatus: form.status,
        definition: draft.definition,
        earlierKinds: [...draft.earlierKinds],
        repairs: draft.repairs,
      }}
    />
  )
}

function StartDraft({ form }: { form: FormOverview }) {
  const live = liveVersion(form)
  const latest = form.versions[0]?.versionNumber ?? 0
  const description =
    form.status === "published" && live
      ? `People are answering version ${live.versionNumber}. Your changes go into a new draft, version ${latest + 1}, and people keep answering version ${live.versionNumber} until you publish it.`
      : `Your changes go into a new draft, version ${latest + 1}, made from version ${live?.versionNumber ?? latest}. Answers already given stay with the version they were given to.`
  return (
    <>
      <PageHeader title={form.title} description="Edit the form" />
      <EmptyState
        className={card}
        icon={PencilLine}
        title="Start a new draft"
        description={description}
        action={<StartDraftButton formId={form.id} />}
      />
    </>
  )
}
