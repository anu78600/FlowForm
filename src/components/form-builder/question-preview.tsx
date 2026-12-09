import { CalendarDays, ChevronDown, Clock, Star, Upload } from "lucide-react"

import { FILE_KIND_LABELS, RATING_SCALE, type Question } from "@/lib/forms/definition"
import { cn } from "@/lib/utils"

/** How many options a choice preview lists before "and n more". */
const OPTIONS_SHOWN = 5

const box = "flex h-9 items-center rounded-md border border-input bg-background/60 px-3 text-sm text-muted-foreground"

function MoreOptions({ total }: { total: number }) {
  return total > OPTIONS_SHOWN ? (
    <li className="pl-6 text-xs text-muted-foreground">and {total - OPTIONS_SHOWN} more</li>
  ) : null
}

/**
 * A quiet picture of the answer field, so the canvas reads like the form. It
 * isn't the respondent's field (that's the form renderer, from step 7) and
 * takes no input.
 */
export function QuestionPreview({ question }: { question: Question }) {
  switch (question.type) {
    case "short_text":
    case "email":
    case "phone":
      return (
        <div className={box}>
          {question.placeholder ||
            { short_text: "Short answer", email: "name@example.com", phone: "Phone number" }[question.type]}
        </div>
      )
    case "long_text":
      return <div className={cn(box, "h-20 items-start py-2")}>{question.placeholder || "Long answer"}</div>
    case "number":
    case "percentage": {
      const unit = question.type === "percentage" ? "%" : question.settings.unit
      return (
        <div className={cn(box, "max-w-64 justify-between gap-3")}>
          <span className="truncate">{question.placeholder || "0"}</span>
          {unit ? <span className="shrink-0 text-text-secondary">{unit}</span> : null}
        </div>
      )
    }
    case "rating": {
      const scale = question.validation.scale ?? RATING_SCALE.default
      const { low_label: low, high_label: high } = question.settings
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: scale }, (_, i) =>
              question.settings.icon === "number" ? (
                <span
                  key={i}
                  className="flex size-8 items-center justify-center rounded-md border border-input text-sm text-text-secondary tabular-nums"
                >
                  {i + 1}
                </span>
              ) : (
                <Star key={i} className="size-6 text-border-strong" />
              ),
            )}
          </div>
          {low || high ? (
            <div className="flex max-w-80 justify-between gap-4 text-xs text-muted-foreground">
              <span>{low}</span>
              <span>{high}</span>
            </div>
          ) : null}
        </div>
      )
    }
    case "date":
    case "time": {
      const Icon = question.type === "date" ? CalendarDays : Clock
      return (
        <div className={cn(box, "max-w-56 justify-between")}>
          <span>{question.type === "date" ? "Pick a date" : "Pick a time"}</span>
          <Icon className="size-4" />
        </div>
      )
    }
    case "single_choice":
    case "multiple_choice":
      return (
        <ul className="flex flex-col gap-2">
          {question.options.slice(0, OPTIONS_SHOWN).map((option) => (
            <li key={option.value} className="flex min-w-0 items-center gap-2.5 text-sm text-text-secondary">
              <span
                className={cn(
                  "size-4 shrink-0 border border-border-strong bg-background",
                  question.type === "single_choice" ? "rounded-full" : "rounded-[4px]",
                )}
              />
              <span className="truncate">{option.label || "Untitled option"}</span>
            </li>
          ))}
          <MoreOptions total={question.options.length} />
        </ul>
      )
    case "dropdown":
      return (
        <div className={cn(box, "max-w-80 justify-between gap-3")}>
          <span className="truncate">{question.placeholder || "Choose an option"}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs">
            {question.options.length} {question.options.length === 1 ? "option" : "options"}
            <ChevronDown className="size-4" />
          </span>
        </div>
      )
    case "yes_no":
      return (
        <div className="flex gap-2">
          {[question.settings.yes_label || "Yes", question.settings.no_label || "No"].map((label, i) => (
            <span
              key={i}
              className="inline-flex h-9 min-w-20 items-center justify-center rounded-md border border-input px-4 text-sm text-text-secondary"
            >
              {label}
            </span>
          ))}
        </div>
      )
    case "file_upload": {
      const { max_files: files = 1, accept = [] } = question.validation
      return (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-border-strong bg-background/60 px-4 py-3 text-sm text-text-secondary">
          <Upload className="size-4 shrink-0" />
          <span className="min-w-0">
            Upload {files === 1 ? "a file" : `up to ${files} files`}
            <span className="block truncate text-xs text-muted-foreground">
              {accept.map((kind) => FILE_KIND_LABELS[kind]).join(", ")}
            </span>
          </span>
        </div>
      )
    }
    case "section":
    case "info":
      return null
    default: {
      // A new question type fails the typecheck here until it has a preview.
      const unknown: never = question
      return unknown
    }
  }
}
