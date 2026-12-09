"use client"

import { useActionState, useEffect, type ReactNode } from "react"
import { toast } from "sonner"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  LOCALE_OPTIONS,
  TIMEZONE_OPTIONS,
  WEEKDAY_OPTIONS,
  type SettingsField,
  type SettingsInput,
} from "@/lib/validators/settings"
import { updateSettings, type SettingsState } from "@/server/actions/settings"

export interface SettingsFormValues {
  organization_name: string
  timezone: string
  locale: string
  default_phone_country: string
  week_starts_on: number
  default_confirmation_message: string | null
  audit_retention_days: number | null
  require_admin_mfa: boolean
}

const initialState: SettingsState = { status: "idle" }

function toInput(values: SettingsFormValues): SettingsInput {
  return {
    organization_name: values.organization_name,
    timezone: values.timezone,
    locale: values.locale,
    default_phone_country: values.default_phone_country,
    week_starts_on: String(values.week_starts_on),
    default_confirmation_message: values.default_confirmation_message ?? "",
    audit_retention_days: values.audit_retention_days === null ? "" : String(values.audit_retention_days),
  }
}

/** Keeps the saved value selectable even if it isn't one of the suggested options. */
function withCurrent<T extends { value: string | number; label: string }>(options: readonly T[], current: string) {
  return options.some((option) => String(option.value) === current)
    ? options
    : [{ value: current, label: current } as unknown as T, ...options]
}

/** One group of settings: what it is on the left, its fields in a card on the right (stacked on phones). */
function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid max-w-5xl gap-x-10 gap-y-4 border-t border-border py-8 first-of-type:border-t-0 first-of-type:pt-0 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]"
    >
      <div>
        <h2 id={id} className="text-[0.9375rem] font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">{description}</p>
      </div>
      <Card>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  )
}

export function SettingsForm({ saved, readOnly }: { saved: SettingsFormValues; readOnly: boolean }) {
  const [state, formAction, pending] = useActionState(updateSettings, initialState)

  useEffect(() => {
    if (state.status === "saved") toast.success("Settings saved.")
  }, [state])

  // After a rejected save, show what was typed; otherwise the saved values.
  const values = state.status === "error" ? state.values : toInput(saved)
  const errors: Partial<Record<SettingsField, string>> = state.status === "error" ? state.fieldErrors : {}
  const disabled = readOnly || pending

  const invalid = (field: SettingsField) => (errors[field] ? true : undefined)
  const describedBy = (field: SettingsField, hint?: boolean) =>
    [hint ? `${field}-hint` : null, errors[field] ? `${field}-error` : null].filter(Boolean).join(" ") || undefined
  const error = (field: SettingsField) =>
    errors[field] ? <FieldError id={`${field}-error`}>{errors[field]}</FieldError> : null

  return (
    <form action={formAction} noValidate className="flex flex-col">
      {readOnly || state.status === "error" ? (
        <div className="mb-8 flex max-w-5xl flex-col gap-3">
          {readOnly ? (
            <Notice tone="warning" title="Read-only in preview mode">
              These are the database defaults. Connect the database to change and save them.
            </Notice>
          ) : null}
          {state.status === "error" ? <Notice tone="danger">{state.message}</Notice> : null}
        </div>
      ) : null}

      <SettingsSection
        id="settings-organisation"
        title="Organisation"
        description="Shown on forms, confirmation pages and exports."
      >
        <FieldGroup className="gap-5">
          <Field data-invalid={invalid("organization_name")}>
            <FieldLabel htmlFor="organization_name">Organisation name</FieldLabel>
            <Input
              id="organization_name"
              name="organization_name"
              defaultValue={values.organization_name}
              maxLength={120}
              required
              disabled={disabled}
              autoComplete="organization"
              aria-invalid={invalid("organization_name")}
              aria-describedby={describedBy("organization_name")}
            />
            {error("organization_name")}
          </Field>
          <Field data-invalid={invalid("default_confirmation_message")}>
            <FieldLabel htmlFor="default_confirmation_message">Default confirmation message</FieldLabel>
            <Textarea
              id="default_confirmation_message"
              name="default_confirmation_message"
              defaultValue={values.default_confirmation_message}
              maxLength={2000}
              rows={3}
              disabled={disabled}
              placeholder="Thank you. Your response has been received."
              aria-invalid={invalid("default_confirmation_message")}
              aria-describedby={describedBy("default_confirmation_message", true)}
            />
            <FieldDescription id="default_confirmation_message-hint">
              Shown after someone submits a form, unless the form has its own message.
            </FieldDescription>
            {error("default_confirmation_message")}
          </Field>
        </FieldGroup>
      </SettingsSection>

      <SettingsSection
        id="settings-regional"
        title="Regional"
        description="Deadlines, response times and dates in exports all use this time zone, whatever device people use."
      >
        <FieldGroup className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={invalid("timezone")}>
            <FieldLabel htmlFor="timezone">Time zone</FieldLabel>
            <NativeSelect
              id="timezone"
              name="timezone"
              defaultValue={values.timezone}
              disabled={disabled}
              className="w-full"
              aria-invalid={invalid("timezone")}
              aria-describedby={describedBy("timezone")}
            >
              {withCurrent(TIMEZONE_OPTIONS, values.timezone).map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {error("timezone")}
          </Field>
          <Field data-invalid={invalid("locale")}>
            <FieldLabel htmlFor="locale">Date and number format</FieldLabel>
            <NativeSelect
              id="locale"
              name="locale"
              defaultValue={values.locale}
              disabled={disabled}
              className="w-full"
              aria-invalid={invalid("locale")}
              aria-describedby={describedBy("locale")}
            >
              {withCurrent(LOCALE_OPTIONS, values.locale).map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {error("locale")}
          </Field>
          <Field data-invalid={invalid("week_starts_on")}>
            <FieldLabel htmlFor="week_starts_on">Week starts on</FieldLabel>
            <NativeSelect
              id="week_starts_on"
              name="week_starts_on"
              defaultValue={values.week_starts_on}
              disabled={disabled}
              className="w-full"
              aria-invalid={invalid("week_starts_on")}
              aria-describedby={describedBy("week_starts_on", true)}
            >
              {WEEKDAY_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={String(option.value)}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription id="week_starts_on-hint">The first day of each weekly reporting period.</FieldDescription>
            {error("week_starts_on")}
          </Field>
          <Field data-invalid={invalid("default_phone_country")}>
            <FieldLabel htmlFor="default_phone_country">Default country code</FieldLabel>
            <Input
              id="default_phone_country"
              name="default_phone_country"
              defaultValue={values.default_phone_country}
              inputMode="tel"
              maxLength={5}
              disabled={disabled}
              className="max-w-32"
              aria-invalid={invalid("default_phone_country")}
              aria-describedby={describedBy("default_phone_country", true)}
            />
            <FieldDescription id="default_phone_country-hint">
              Added to phone numbers entered without one, such as +91.
            </FieldDescription>
            {error("default_phone_country")}
          </Field>
        </FieldGroup>
      </SettingsSection>

      <SettingsSection
        id="settings-security"
        title="Security"
        description="How administrators sign in, and how long the audit log is kept."
      >
        <FieldGroup className="gap-5">
          <Field orientation="horizontal" data-disabled="true">
            <FieldContent>
              <FieldLabel htmlFor="require_admin_mfa">Require two-factor sign-in for administrators</FieldLabel>
              <FieldDescription>
                Administrators confirm each sign-in with a code from an authenticator app. Available once two-factor
                sign-in is set up, after the database is connected.
              </FieldDescription>
            </FieldContent>
            <Switch id="require_admin_mfa" checked={saved.require_admin_mfa} disabled />
          </Field>
          <Field data-invalid={invalid("audit_retention_days")}>
            <FieldLabel htmlFor="audit_retention_days">Keep audit entries for (days)</FieldLabel>
            <Input
              id="audit_retention_days"
              name="audit_retention_days"
              defaultValue={values.audit_retention_days}
              inputMode="numeric"
              placeholder="Forever"
              disabled={disabled}
              className="max-w-40"
              aria-invalid={invalid("audit_retention_days")}
              aria-describedby={describedBy("audit_retention_days", true)}
            />
            <FieldDescription id="audit_retention_days-hint">
              Leave empty to keep every entry. The minimum is 30 days.
            </FieldDescription>
            {error("audit_retention_days")}
          </Field>
        </FieldGroup>
      </SettingsSection>

      {/* Stays in view while scrolling; flush with the bottom of the page at the end */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-2 -mb-4 border-t border-border/70 bg-background/85 px-4 py-3 backdrop-blur-xl lg:-mx-6 lg:-mb-6 lg:px-6">
        <div className="flex max-w-5xl items-center justify-end gap-3">
          <p className="mr-auto text-sm text-muted-foreground">
            {readOnly ? "Read-only in preview mode." : "Changes apply as soon as they are saved."}
          </p>
          <Button type="submit" disabled={disabled}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </div>
      </div>
    </form>
  )
}
