"use client"

import { useActionState } from "react"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

import { requestPasswordReset, type AuthFormState } from "../actions"

const initialState: AuthFormState = { error: null, fieldErrors: {}, email: "" }

export function ForgotForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialState)

  if (state.done) {
    return (
      <Notice tone="success" title="Check your email">
        If <strong className="font-semibold break-all">{state.email}</strong> belongs to an administrator account, a
        reset link is on its way. It works once and expires after an hour.
      </Notice>
    )
  }

  const emailError = state.fieldErrors.email
  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
      <Field data-invalid={emailError ? true : undefined}>
        <FieldLabel htmlFor="email">Email address</FieldLabel>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          spellCheck={false}
          required
          defaultValue={state.email}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "email-error" : undefined}
        />
        {emailError ? <FieldError id="email-error">{emailError}</FieldError> : null}
      </Field>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Spinner data-icon="inline-start" /> : null}
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  )
}
