"use client"

import { useState, type ReactNode } from "react"

import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

/** The ids a field's hint and error get, for aria-describedby. */
export function describedBy(id: string, hint: boolean, error: boolean): string | undefined {
  return [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined
}

/** A titled group of settings in the panel. */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-5">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

interface FieldProps {
  id: string
  label: string
  hint?: ReactNode
  error?: string
}

/**
 * A number for an optional rule, such as a maximum length. Empty means no
 * rule. What's typed stays as it is until it's a number ("1." on the way to
 * "1.5"), and a change from outside, such as a new question type, replaces it.
 */
export function NumberSetting({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  min,
  max,
  step = "any",
  suffix,
}: FieldProps & {
  value: number | undefined
  onChange: (value: number | undefined) => void
  min?: number
  max?: number
  step?: number | "any"
  suffix?: string
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value))
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setText(value === undefined ? "" : String(value))
  }
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          className="w-32"
          value={text}
          min={min}
          max={max}
          step={step}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, Boolean(hint), Boolean(error))}
          onChange={(event) => {
            const raw = event.target.value
            setText(raw)
            const next = raw.trim() === "" ? undefined : Number(raw)
            if (next === undefined || Number.isFinite(next)) {
              setShown(next)
              onChange(next)
            }
          }}
        />
        {suffix ? <span className="text-sm text-muted-foreground">{suffix}</span> : null}
      </div>
      {hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}

/** A short optional label, such as a unit. Empty means none. */
export function TextSetting({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  maxLength,
  placeholder,
  className,
}: FieldProps & {
  value: string | undefined
  onChange: (value: string | undefined) => void
  maxLength: number
  placeholder?: string
  className?: string
}) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value ?? ""}
        maxLength={maxLength}
        placeholder={placeholder}
        className={cn("w-full", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(hint), Boolean(error))}
        onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value)}
      />
      {hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}

/** An on-or-off setting with its explanation beside the switch. */
export function SwitchSetting({
  id,
  label,
  hint,
  checked,
  onChange,
}: Omit<FieldProps, "error"> & { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint ? <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription> : null}
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={hint ? `${id}-hint` : undefined} />
    </Field>
  )
}
