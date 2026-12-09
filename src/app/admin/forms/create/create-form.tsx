"use client"

import { Eye, ListPlus, Send, type LucideIcon } from "lucide-react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition, type FormEvent } from "react"
import { toast } from "sonner"

import { Notice } from "@/components/feedback/notice"
import { PhasePill } from "@/components/feedback/phase-pill"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { FORM_TITLE_MAX } from "@/lib/forms/definition"
import type { FormError } from "@/lib/forms/errors"
import type { FormCategory } from "@/lib/forms/list"
import { cn } from "@/lib/utils"
import { SLUG_MAX_LENGTH, slugFromTitle } from "@/lib/validators/slug"
import { createForm } from "@/server/actions/forms"

type InputName = "title" | "slug" | "categoryId" | "description"

/** What comes after creating a form. A step shows its phase until it's built. */
const NEXT_STEPS: { icon: LucideIcon; title: string; text: string; phase: number | null }[] = [
  {
    icon: ListPlus,
    title: "Add questions",
    text: "Choose from 16 question types and set the rules for each answer.",
    phase: null,
  },
  { icon: Eye, title: "Preview it", text: "See it as people will, on a phone or a computer.", phase: 3 },
  {
    icon: Send,
    title: "Publish it",
    text: "Later edits become new versions, so answers already given stay intact.",
    phase: 3,
  },
]

/**
 * A new form's name, link name, category and description. The link name
 * follows the title until it's edited; left as it is, the server takes the
 * next free one if another form already uses it.
 */
export function CreateForm({
  categories,
  linkPrefix,
  preview,
}: {
  categories: FormCategory[]
  /** The start of the form's address, such as "forms.example.com/forms/". */
  linkPrefix: string
  preview: boolean
}) {
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [slug, setSlug] = useState("")
  const [slugEdited, setSlugEdited] = useState(false)
  const [error, setError] = useState<FormError | null>(null)
  const [pending, startTransition] = useTransition()

  const shownSlug = slugEdited ? slug : title.trim() ? slugFromTitle(title) : ""
  const fieldError = (field: InputName) => error?.fieldErrors?.[field]
  const disabled = pending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (preview) {
      // Nothing can be created without the database: the builder opens with this title, unsaved.
      if (!title.trim()) {
        setError({
          code: "invalid",
          message: "Give the form a title.",
          fieldErrors: { title: "Give the form a title." },
        })
        return
      }
      const query = new URLSearchParams({ title: title.trim() })
      const description = String(data.get("description") ?? "").trim()
      if (description) query.set("description", description)
      router.push(`/admin/forms/try?${query}` as Route)
      return
    }
    startTransition(async () => {
      const result = await createForm({
        title,
        slug: slugEdited ? slug : null,
        categoryId: String(data.get("categoryId") ?? "") || null,
        description: String(data.get("description") ?? ""),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success(`“${title.trim()}” is created.`)
      router.push(`/admin/forms/${result.data.formId}/edit`)
    })
  }

  const describedBy = (field: InputName, hint: boolean) =>
    [hint ? `${field}-hint` : null, fieldError(field) ? `${field}-error` : null].filter(Boolean).join(" ") || undefined

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,42rem)_minmax(0,18rem)] xl:gap-10">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {preview ? (
          <Notice tone="info" title="Preview mode">
            Forms can&apos;t be saved until the database is connected. You can still try the builder with this title:
            everything works except saving.
          </Notice>
        ) : null}
        {error && !error.fieldErrors ? <Notice tone="danger">{error.message}</Notice> : null}

        <Card>
          <CardContent>
            <FieldGroup className="gap-6">
              <Field data-invalid={fieldError("title") ? true : undefined}>
                <FieldLabel htmlFor="title">Form title</FieldLabel>
                <Input
                  id="title"
                  name="title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={FORM_TITLE_MAX}
                  required
                  autoFocus
                  disabled={disabled}
                  placeholder="Event feedback"
                  aria-invalid={fieldError("title") ? true : undefined}
                  aria-describedby={describedBy("title", false)}
                />
                {fieldError("title") ? <FieldError id="title-error">{fieldError("title")}</FieldError> : null}
              </Field>

              <Field data-invalid={fieldError("slug") ? true : undefined}>
                <FieldLabel htmlFor="slug">Link name</FieldLabel>
                <div
                  className={cn(
                    "flex h-9 w-full min-w-0 items-center overflow-hidden rounded-md border border-input bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20",
                    fieldError("slug") && "border-destructive ring-[3px] ring-destructive/15",
                    disabled && "border-border-strong bg-muted shadow-none",
                  )}
                >
                  <span className="hidden h-full max-w-[55%] shrink-0 items-center truncate border-r border-border bg-muted/60 px-3 text-sm text-muted-foreground sm:flex">
                    {linkPrefix}
                  </span>
                  <input
                    id="slug"
                    name="slug"
                    value={shownSlug}
                    onChange={(event) => {
                      setSlugEdited(true)
                      setSlug(event.target.value)
                    }}
                    maxLength={SLUG_MAX_LENGTH}
                    disabled={disabled}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoComplete="off"
                    placeholder="event-feedback"
                    className="h-full min-w-0 flex-1 bg-transparent px-3 text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:text-text-secondary md:text-sm"
                    aria-invalid={fieldError("slug") ? true : undefined}
                    aria-describedby={describedBy("slug", true)}
                  />
                </div>
                <FieldDescription id="slug-hint">
                  The end of the form&apos;s address. {slugEdited ? "" : "It follows the title until you change it. "}
                  Use lower-case letters, digits and hyphens.
                </FieldDescription>
                {fieldError("slug") ? <FieldError id="slug-error">{fieldError("slug")}</FieldError> : null}
              </Field>

              {categories.length > 0 ? (
                <Field data-invalid={fieldError("categoryId") ? true : undefined}>
                  <FieldLabel htmlFor="categoryId">
                    Category <span className="font-normal text-muted-foreground">(optional)</span>
                  </FieldLabel>
                  <NativeSelect
                    id="categoryId"
                    name="categoryId"
                    defaultValue=""
                    disabled={disabled}
                    className="w-full sm:w-72"
                    aria-invalid={fieldError("categoryId") ? true : undefined}
                    aria-describedby={describedBy("categoryId", false)}
                  >
                    <NativeSelectOption value="">No category</NativeSelectOption>
                    {categories.map((category) => (
                      <NativeSelectOption key={category.id} value={category.id}>
                        {category.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {fieldError("categoryId") ? (
                    <FieldError id="categoryId-error">{fieldError("categoryId")}</FieldError>
                  ) : null}
                </Field>
              ) : null}

              <Field data-invalid={fieldError("description") ? true : undefined}>
                <FieldLabel htmlFor="description">
                  Description <span className="font-normal text-muted-foreground">(optional)</span>
                </FieldLabel>
                <Textarea
                  id="description"
                  name="description"
                  rows={3}
                  maxLength={5000}
                  disabled={disabled}
                  placeholder="What the form is for, and how long it takes."
                  aria-invalid={fieldError("description") ? true : undefined}
                  aria-describedby={describedBy("description", true)}
                />
                <FieldDescription id="description-hint">Shown under the title at the top of the form.</FieldDescription>
                {fieldError("description") ? (
                  <FieldError id="description-error">{fieldError("description")}</FieldError>
                ) : null}
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="justify-end gap-2 border-t">
            <Button asChild variant="ghost">
              <Link href="/admin/forms">Cancel</Link>
            </Button>
            <Button type="submit" disabled={disabled}>
              {pending ? <Spinner data-icon="inline-start" /> : null}
              {preview ? "Try the builder" : "Create form"}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <aside aria-labelledby="next-steps" className="rounded-lg bg-muted/50 p-5 ring-1 ring-border/70">
        <h2 id="next-steps" className="text-sm font-semibold">
          What happens next
        </h2>
        <ol className="mt-4 flex flex-col gap-4">
          {NEXT_STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs ring-1 ring-border">
                <step.icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                </p>
                <p className="mt-0.5 text-[0.8125rem] leading-5 text-text-secondary">{step.text}</p>
                {step.phase ? <PhasePill phase={step.phase} className="mt-2" /> : null}
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  )
}
