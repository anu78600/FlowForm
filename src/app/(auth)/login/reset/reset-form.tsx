"use client"

import { useActionState } from "react"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

import { updatePassword, type AuthFormState } from "../actions"

const initialState: AuthFormState = { error: null, fieldErrors: {}, email: "" }

export function ResetForm() {
  const [state, formAction, pending] = useActionState(updatePassword, initialState)
  const errors = state.fieldErrors

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <FieldGroup className="gap-5">
        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor="password">New password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "password-hint password-error" : "password-hint"}
          />
          <FieldDescription id="password-hint">At least 12 characters. A short sentence works well.</FieldDescription>
          {errors.password ? <FieldError id="password-error">{errors.password}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.confirm ? true : undefined}>
          <FieldLabel htmlFor="confirm">Repeat the new password</FieldLabel>
          <Input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={errors.confirm ? true : undefined}
            aria-describedby={errors.confirm ? "confirm-error" : undefined}
          />
          {errors.confirm ? <FieldError id="confirm-error">{errors.confirm}</FieldError> : null}
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Spinner data-icon="inline-start" /> : null}
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  )
}
