"use client"

import Link from "next/link"
import { useActionState } from "react"

import { Notice } from "@/components/feedback/notice"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

import { signIn, type AuthFormState } from "./actions"

export interface LoginMessage {
  tone: "success" | "warning" | "danger"
  text: string
}

const initialState: AuthFormState = { error: null, fieldErrors: {}, email: "" }

export function LoginForm({
  next,
  message,
  preview,
}: {
  next: string
  message: LoginMessage | null
  preview: boolean
}) {
  const [state, formAction, pending] = useActionState(signIn, initialState)
  const errors = state.fieldErrors

  if (preview) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="warning" title="Preview mode">
          No database is connected, so there is nothing to sign in to yet. You can look around the admin area; lists are
          empty and nothing is saved.
        </Notice>
        <Button asChild>
          <Link href="/admin">Open the admin area</Link>
        </Button>
      </div>
    )
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      {state.error ? (
        <Notice tone="danger">{state.error}</Notice>
      ) : message ? (
        <Notice tone={message.tone}>{message.text}</Notice>
      ) : null}

      <input type="hidden" name="next" value={next} />
      <FieldGroup className="gap-5">
        <Field data-invalid={errors.email ? true : undefined}>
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
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
          {errors.email ? <FieldError id="email-error">{errors.email}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.password ? true : undefined}>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Link href="/login/forgot" className="text-[0.8125rem] font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "password-error" : undefined}
          />
          {errors.password ? <FieldError id="password-error">{errors.password}</FieldError> : null}
        </Field>
      </FieldGroup>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Spinner data-icon="inline-start" /> : null}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  )
}
