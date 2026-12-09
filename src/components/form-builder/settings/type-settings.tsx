"use client"

import { useState } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { BuilderAction } from "@/lib/forms/builder"
import {
  FILE_KIND_LABELS,
  FILE_KINDS,
  MAX_FILE_MB,
  MAX_FILES_PER_QUESTION,
  RATING_SCALE,
  TEXT_ANSWER_LIMITS,
  type Question,
  type QuestionOf,
} from "@/lib/forms/definition"

import { describedBy, NumberSetting, SettingsSection, SwitchSetting, TextSetting } from "./fields"
import { OptionsEditor } from "./options-editor"

export type IssuePath = readonly (string | number)[]

/** What stops a save (error) or only a publish (warning) at one place in a question. */
export interface Issue {
  error?: string
  warning?: string
}

export type IssueAt = (path: IssuePath) => Issue

interface SettingsProps<T extends Question> {
  question: T
  idPrefix: string
  dispatch: (action: BuilderAction) => void
  issueAt: IssueAt
}

const thousands = new Intl.NumberFormat("en-GB")

/** Setters for one rule (`validation`) or setting of the question, by name. */
function settersFor({ question, dispatch }: Pick<SettingsProps<Question>, "question" | "dispatch">) {
  return {
    rule: (name: string) => (value: unknown) => dispatch({ type: "question/rule", id: question.id, name, value }),
    setting: (name: string) => (value: unknown) => dispatch({ type: "question/setting", id: question.id, name, value }),
  }
}

function TextRules(props: SettingsProps<QuestionOf<"short_text" | "long_text">>) {
  const { question, idPrefix, issueAt } = props
  const { rule } = settersFor(props)
  const limit = TEXT_ANSWER_LIMITS[question.type]
  return (
    <SettingsSection title="Answer rules" description={`Answers can be up to ${thousands.format(limit)} characters.`}>
      <div className="grid grid-cols-2 gap-4">
        <NumberSetting
          id={`${idPrefix}-min-length`}
          label="Fewest characters"
          value={question.validation.min_length}
          onChange={rule("min_length")}
          min={1}
          max={limit}
          step={1}
          error={issueAt(["validation", "min_length"]).error}
        />
        <NumberSetting
          id={`${idPrefix}-max-length`}
          label="Most characters"
          value={question.validation.max_length}
          onChange={rule("max_length")}
          min={1}
          max={limit}
          step={1}
          error={issueAt(["validation", "max_length"]).error}
        />
      </div>
    </SettingsSection>
  )
}

function NumberRules(props: SettingsProps<QuestionOf<"number" | "percentage">>) {
  const { question, idPrefix, issueAt } = props
  const { rule, setting } = settersFor(props)
  const percentage = question.type === "percentage"
  return (
    <>
      <SettingsSection title="Answer rules" description={percentage ? "Answers are from 0 to 100." : undefined}>
        <div className="grid grid-cols-2 gap-4">
          <NumberSetting
            id={`${idPrefix}-min`}
            label="Lowest allowed"
            value={question.validation.min}
            onChange={rule("min")}
            min={percentage ? 0 : undefined}
            max={percentage ? 100 : undefined}
            suffix={percentage ? "%" : undefined}
            error={issueAt(["validation", "min"]).error}
          />
          <NumberSetting
            id={`${idPrefix}-max`}
            label="Highest allowed"
            value={question.validation.max}
            onChange={rule("max")}
            min={percentage ? 0 : undefined}
            max={percentage ? 100 : undefined}
            suffix={percentage ? "%" : undefined}
            error={issueAt(["validation", "max"]).error}
          />
        </div>
        <NumberSetting
          id={`${idPrefix}-decimals`}
          label="Decimal places"
          hint="Leave it empty to allow any."
          value={question.validation.decimals}
          onChange={rule("decimals")}
          min={0}
          max={percentage ? 2 : 6}
          step={1}
          error={issueAt(["validation", "decimals"]).error}
        />
      </SettingsSection>
      {question.type === "number" ? (
        <SettingsSection title="Display">
          <TextSetting
            id={`${idPrefix}-unit`}
            label="Unit"
            hint="Shown after the box, such as kg, m² or ₹."
            value={question.settings.unit}
            onChange={setting("unit")}
            maxLength={12}
            placeholder="kg"
            className="w-40"
            error={issueAt(["settings", "unit"]).error}
          />
        </SettingsSection>
      ) : null}
    </>
  )
}

function RatingSettings(props: SettingsProps<QuestionOf<"rating">>) {
  const { question, idPrefix, issueAt } = props
  const { rule, setting } = settersFor(props)
  const points = Array.from({ length: RATING_SCALE.max - RATING_SCALE.min + 1 }, (_, i) => RATING_SCALE.min + i)
  return (
    <SettingsSection title="Scale">
      <div className="grid grid-cols-2 gap-4">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-scale`}>Points</FieldLabel>
          <NativeSelect
            id={`${idPrefix}-scale`}
            className="w-full"
            value={String(question.validation.scale ?? RATING_SCALE.default)}
            onChange={(event) => rule("scale")(Number(event.target.value))}
          >
            {points.map((n) => (
              <NativeSelectOption key={n} value={n}>
                1 to {n}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-icon`}>Shown as</FieldLabel>
          <NativeSelect
            id={`${idPrefix}-icon`}
            className="w-full"
            value={question.settings.icon ?? "star"}
            onChange={(event) => setting("icon")(event.target.value)}
          >
            <NativeSelectOption value="star">Stars</NativeSelectOption>
            <NativeSelectOption value="number">Numbers</NativeSelectOption>
          </NativeSelect>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextSetting
          id={`${idPrefix}-low-label`}
          label="Low end label"
          value={question.settings.low_label}
          onChange={setting("low_label")}
          maxLength={40}
          placeholder="Poor"
          error={issueAt(["settings", "low_label"]).error}
        />
        <TextSetting
          id={`${idPrefix}-high-label`}
          label="High end label"
          value={question.settings.high_label}
          onChange={setting("high_label")}
          maxLength={40}
          placeholder="Excellent"
          error={issueAt(["settings", "high_label"]).error}
        />
      </div>
    </SettingsSection>
  )
}

/** Today's date where the administrator is, as YYYY-MM-DD: a starting point for a set date. */
function localToday(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

type DateMode = "none" | "today" | "date"
const modeOf = (value: string | undefined): DateMode =>
  value === undefined ? "none" : value === "today" ? "today" : "date"

/** No limit, "today" (which moves with the calendar) or a set date. */
function DateLimit({
  id,
  label,
  hint,
  value,
  onChange,
  error,
}: {
  id: string
  label: string
  hint: string
  value: string | undefined
  onChange: (value: string | undefined) => void
  error?: string
}) {
  const [mode, setMode] = useState<DateMode>(modeOf(value))
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setMode(modeOf(value))
  }
  const change = (next: string | undefined) => {
    setShown(next)
    onChange(next)
  }
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={`${id}-mode`}>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2">
        <NativeSelect
          id={`${id}-mode`}
          className="w-36"
          value={mode}
          aria-describedby={describedBy(id, true, Boolean(error))}
          onChange={(event) => {
            const next = event.target.value as DateMode
            setMode(next)
            change(next === "none" ? undefined : next === "today" ? "today" : localToday())
          }}
        >
          <NativeSelectOption value="none">No limit</NativeSelectOption>
          <NativeSelectOption value="today">Today</NativeSelectOption>
          <NativeSelectOption value="date">A set date</NativeSelectOption>
        </NativeSelect>
        {mode === "date" ? (
          <Input
            type="date"
            className="w-44"
            aria-label={`${label}, date`}
            aria-invalid={error ? true : undefined}
            value={value === "today" ? "" : (value ?? "")}
            onChange={(event) => change(event.target.value || undefined)}
          />
        ) : null}
      </div>
      <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </Field>
  )
}

function DateRules(props: SettingsProps<QuestionOf<"date">>) {
  const { question, idPrefix, issueAt } = props
  const { rule } = settersFor(props)
  return (
    <SettingsSection title="Answer rules">
      <DateLimit
        id={`${idPrefix}-min-date`}
        label="Earliest date"
        hint="Today moves with the calendar: no date before the day someone answers."
        value={question.validation.min}
        onChange={rule("min")}
        error={issueAt(["validation", "min"]).error}
      />
      <DateLimit
        id={`${idPrefix}-max-date`}
        label="Latest date"
        hint="Today here means no date in the future."
        value={question.validation.max}
        onChange={rule("max")}
        error={issueAt(["validation", "max"]).error}
      />
    </SettingsSection>
  )
}

function TimeRules(props: SettingsProps<QuestionOf<"time">>) {
  const { question, idPrefix, issueAt } = props
  const { rule } = settersFor(props)
  const limits = [
    { name: "min", label: "Earliest time", value: question.validation.min },
    { name: "max", label: "Latest time", value: question.validation.max },
  ] as const
  return (
    <SettingsSection
      title="Answer rules"
      description="For a night shift, set the earliest time later than the latest, such as 22:00 to 06:00."
    >
      <div className="grid grid-cols-2 gap-4">
        {limits.map(({ name, label, value }) => {
          const id = `${idPrefix}-${name}-time`
          const error = issueAt(["validation", name]).error
          return (
            <Field key={name} data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
              <Input
                id={id}
                type="time"
                className="w-full"
                value={value ?? ""}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy(id, false, Boolean(error))}
                onChange={(event) => rule(name)(event.target.value || undefined)}
              />
              {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
            </Field>
          )
        })}
      </div>
    </SettingsSection>
  )
}

function ChoiceSettings(props: SettingsProps<QuestionOf<"single_choice" | "multiple_choice" | "dropdown">>) {
  const { question, idPrefix, dispatch, issueAt } = props
  const { rule, setting } = settersFor(props)
  return (
    <>
      <SettingsSection
        title="Options"
        description={
          question.type === "multiple_choice" ? "People can tick as many as they like." : "People choose one of them."
        }
      >
        <OptionsEditor question={question} idPrefix={idPrefix} dispatch={dispatch} issueAt={issueAt} />
      </SettingsSection>
      {question.type === "multiple_choice" ? (
        <SettingsSection title="Answer rules">
          <div className="grid grid-cols-2 gap-4">
            <NumberSetting
              id={`${idPrefix}-min-selections`}
              label="Fewest choices"
              value={question.validation.min_selections}
              onChange={rule("min_selections")}
              min={1}
              max={Math.max(1, question.options.length)}
              step={1}
              error={issueAt(["validation", "min_selections"]).error}
            />
            <NumberSetting
              id={`${idPrefix}-max-selections`}
              label="Most choices"
              value={question.validation.max_selections}
              onChange={rule("max_selections")}
              min={1}
              max={Math.max(1, question.options.length)}
              step={1}
              error={issueAt(["validation", "max_selections"]).error}
            />
          </div>
        </SettingsSection>
      ) : null}
      <SettingsSection title="Display">
        <SwitchSetting
          id={`${idPrefix}-shuffle`}
          label="Shuffle the options"
          hint="Each person sees them in a different order, so the first one isn't favoured."
          checked={question.settings.shuffle === true}
          onChange={(checked) => setting("shuffle")(checked || undefined)}
        />
      </SettingsSection>
    </>
  )
}

function YesNoSettings(props: SettingsProps<QuestionOf<"yes_no">>) {
  const { question, idPrefix, issueAt } = props
  const { setting } = settersFor(props)
  return (
    <SettingsSection title="Labels" description="The two buttons people choose between.">
      <div className="grid grid-cols-2 gap-4">
        <TextSetting
          id={`${idPrefix}-yes-label`}
          label="Yes button"
          value={question.settings.yes_label}
          onChange={setting("yes_label")}
          maxLength={20}
          placeholder="Yes"
          error={issueAt(["settings", "yes_label"]).error}
        />
        <TextSetting
          id={`${idPrefix}-no-label`}
          label="No button"
          value={question.settings.no_label}
          onChange={setting("no_label")}
          maxLength={20}
          placeholder="No"
          error={issueAt(["settings", "no_label"]).error}
        />
      </div>
    </SettingsSection>
  )
}

function FileSettings(props: SettingsProps<QuestionOf<"file_upload">>) {
  const { question, idPrefix, issueAt } = props
  const { rule, setting } = settersFor(props)
  const accept = question.validation.accept ?? [...FILE_KINDS]
  const acceptError = issueAt(["validation", "accept"]).error
  return (
    <SettingsSection title="Files">
      <div className="grid grid-cols-2 gap-4">
        <NumberSetting
          id={`${idPrefix}-max-files`}
          label="Most files"
          value={question.validation.max_files}
          onChange={rule("max_files")}
          min={1}
          max={MAX_FILES_PER_QUESTION}
          step={1}
          error={issueAt(["validation", "max_files"]).error}
        />
        <NumberSetting
          id={`${idPrefix}-max-file-mb`}
          label="Largest file"
          suffix="MB"
          value={question.validation.max_file_mb}
          onChange={rule("max_file_mb")}
          min={1}
          max={MAX_FILE_MB}
          step={1}
          error={issueAt(["validation", "max_file_mb"]).error}
        />
      </div>
      <FieldSet data-invalid={acceptError ? true : undefined} className="gap-3">
        <FieldLegend variant="label" className="mb-0">
          Kinds of file
        </FieldLegend>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {FILE_KINDS.map((kind) => {
            const id = `${idPrefix}-accept-${kind}`
            return (
              <Field key={kind} orientation="horizontal">
                <Checkbox
                  id={id}
                  checked={accept.includes(kind)}
                  aria-invalid={acceptError ? true : undefined}
                  onCheckedChange={(checked) =>
                    rule("accept")(
                      FILE_KINDS.filter((item) => (item === kind ? checked === true : accept.includes(item))),
                    )
                  }
                />
                <FieldLabel htmlFor={id} className="font-normal">
                  {FILE_KIND_LABELS[kind]}
                </FieldLabel>
              </Field>
            )
          })}
        </div>
        {acceptError ? <FieldError>{acceptError}</FieldError> : null}
      </FieldSet>
      <SwitchSetting
        id={`${idPrefix}-camera`}
        label="Open the camera on phones"
        hint="For photos taken on the spot, such as site progress."
        checked={question.settings.use_camera === true}
        onChange={(checked) => setting("use_camera")(checked || undefined)}
      />
    </SettingsSection>
  )
}

/** The settings that belong to the question's type: its options, answer rules and display. */
export function TypeSettings({ question, ...rest }: SettingsProps<Question>) {
  switch (question.type) {
    case "short_text":
    case "long_text":
      return <TextRules question={question} {...rest} />
    case "number":
    case "percentage":
      return <NumberRules question={question} {...rest} />
    case "rating":
      return <RatingSettings question={question} {...rest} />
    case "date":
      return <DateRules question={question} {...rest} />
    case "time":
      return <TimeRules question={question} {...rest} />
    case "single_choice":
    case "multiple_choice":
    case "dropdown":
      return <ChoiceSettings question={question} {...rest} />
    case "yes_no":
      return <YesNoSettings question={question} {...rest} />
    case "file_upload":
      return <FileSettings question={question} {...rest} />
    case "email":
    case "phone":
    case "section":
    case "info":
      return null
    default: {
      // A new question type fails the typecheck here until it has settings (or none, listed above).
      const unknown: never = question
      return unknown
    }
  }
}
