"use client"

import { useActionState, useEffect } from "react"
import { toast } from "sonner"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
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
    <form action={formAction} noValidate className="flex max-w-3xl flex-col gap-6">
      {readOnly ? (
        <Notice tone="warning" title="Read-only in preview mode">
          These are the database defaults. Connect the database to change and save them.
        </Notice>
      ) : null}
      {state.status === "error" ? <Notice tone="danger">{state.message}</Notice> : null}

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Organisation</h2>
          </CardTitle>
          <CardDescription>Shown on forms, confirmation pages and exports.</CardDescription>
        </CardHeader>
        <CardContent>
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
                placeholder="Thank you. Your report has been received."
                aria-invalid={invalid("default_confirmation_message")}
                aria-describedby={describedBy("default_confirmation_message", true)}
              />
              <FieldDescription id="default_confirmation_message-hint">
                Shown after a report is submitted, unless a form has its own message.
              </FieldDescription>
              {error("default_confirmation_message")}
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Regional</h2>
          </CardTitle>
          <CardDescription>
            Deadlines, report times and dates in exports all use this time zone, whatever device people use.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
              <FieldDescription id="week_starts_on-hint">
                The first day of each weekly reporting period.
              </FieldDescription>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Security</h2>
          </CardTitle>
          <CardDescription>How administrators sign in, and how long the audit log is kept.</CardDescription>
        </CardHeader>
        <CardContent>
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
        </CardContent>
        <CardFooter className="justify-end border-t border-border pt-(--card-spacing)">
          <Button type="submit" disabled={disabled}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
