"use client"

import {
  ArrowLeft,
  Check,
  CircleAlert,
  CloudOff,
  Eye,
  Keyboard,
  Loader2,
  Redo2,
  Send,
  TriangleAlert,
  Undo2,
} from "lucide-react"
import Link from "next/link"
import type { Route } from "next"
import type { ReactNode } from "react"

import { PhasePill } from "@/components/feedback/phase-pill"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useIsApple } from "@/hooks/use-is-apple"
import { cn } from "@/lib/utils"

import type { SaveStatus } from "./use-autosave"

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" })

/** What the save indicator says, for sighted users and in the accessible name. */
function describeStatus(status: SaveStatus): { icon: ReactNode; label: string; detail: string; tone: string } {
  switch (status.state) {
    case "off":
      return {
        icon: <CloudOff aria-hidden />,
        label: "Not saved",
        detail: "Preview mode: nothing is saved",
        tone: "text-muted-foreground",
      }
    case "saved":
      return {
        icon: <Check aria-hidden />,
        label: "Saved",
        detail: status.at === null ? "Every change is saved" : `Saved at ${timeFormat.format(status.at)}`,
        tone: "text-text-secondary",
      }
    case "waiting":
    case "saving":
      return {
        icon: <Loader2 className="animate-spin" aria-hidden />,
        label: "Saving…",
        detail: "Saving your changes",
        tone: "text-text-secondary",
      }
    case "blocked":
      return {
        icon: <CircleAlert aria-hidden />,
        label: "Not saved",
        detail: "Changes can't be saved until a problem is fixed",
        tone: "text-destructive",
      }
    case "rejected":
      return {
        icon: <CircleAlert aria-hidden />,
        label: "Not saved",
        detail: status.error.message,
        tone: "text-destructive",
      }
    case "retrying":
      return {
        icon: <TriangleAlert aria-hidden />,
        label: "Not saved",
        detail: `${status.error.message} Trying again shortly.`,
        tone: "text-warning",
      }
    case "conflict":
      return {
        icon: <CircleAlert aria-hidden />,
        label: "Not saved",
        detail: `${status.error.message} Choose which version to keep.`,
        tone: "text-destructive",
      }
    case "stopped":
      return {
        icon: <CircleAlert aria-hidden />,
        label: "Saving stopped",
        detail: status.error.message,
        tone: "text-destructive",
      }
  }
}

function SaveIndicator({
  status,
  onRetry,
  onShowProblem,
  onChooseVersion,
}: {
  status: SaveStatus
  onRetry: () => void
  onShowProblem: () => void
  onChooseVersion: () => void
}) {
  const { icon, label, detail, tone } = describeStatus(status)
  const problem = status.state === "blocked" || status.state === "rejected"
  const attention = problem || status.state === "retrying" || status.state === "conflict"
  return (
    <div className="flex shrink-0 items-center gap-2">
      <p
        className={cn("flex items-center gap-1.5 text-[0.8125rem] font-medium [&_svg]:size-4 [&_svg]:shrink-0", tone)}
        title={detail}
      >
        {icon}
        <span className={cn(status.state === "off" || status.state === "saved" ? "max-sm:sr-only" : undefined)}>
          {label}
        </span>
        <span className="sr-only">: {detail}</span>
      </p>
      {problem ? (
        <Button type="button" variant="outline" size="xs" onClick={onShowProblem}>
          Show problem
        </Button>
      ) : status.state === "retrying" ? (
        <Button type="button" variant="outline" size="xs" onClick={onRetry}>
          Try now
        </Button>
      ) : status.state === "conflict" ? (
        <Button type="button" variant="outline" size="xs" onClick={onChooseVersion}>
          Choose version
        </Button>
      ) : null}
      {/* Announced only when saving needs attention, not on every save. */}
      <span className="sr-only" aria-live="polite">
        {attention ? detail : ""}
      </span>
    </div>
  )
}

/**
 * An icon button with its name and keyboard shortcut in a tooltip. When it
 * can't be used it says so (aria-disabled) but stays focusable, so its tooltip
 * still explains it.
 */
function ToolButton({
  label,
  keys,
  shortcut,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  /** The keys shown in the tooltip. */
  keys?: string[]
  /** The same keys for aria-keyshortcuts, such as "Control+Z". */
  shortcut?: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-keyshortcuts={shortcut}
          aria-disabled={disabled || undefined}
          className="aria-disabled:cursor-default aria-disabled:bg-transparent aria-disabled:text-muted-foreground/60"
          onClick={disabled ? undefined : onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {keys ? (
          <KbdGroup className="ml-1.5">
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * The builder's own bar under the top bar: the way back, the form's name,
 * undo and redo, whether the draft is saved, and (from later steps) preview
 * and publish.
 */
export function BuilderHeader({
  title,
  subtitle,
  back,
  status,
  history,
  onRetry,
  onShowProblem,
  onChooseVersion,
  onShortcuts,
}: {
  title: string
  subtitle: string
  back: { href: Route; label: string }
  status: SaveStatus
  history: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void }
  onRetry: () => void
  onShowProblem: () => void
  onChooseVersion: () => void
  onShortcuts: () => void
}) {
  const isApple = useIsApple()
  const mod = isApple ? "⌘" : "Ctrl"
  const modName = isApple ? "Meta" : "Control"
  return (
    <div className="sticky top-14 z-10 -mx-4 -mt-4 mb-4 border-b border-border bg-background/85 px-4 backdrop-blur-md lg:-mx-6 lg:-mt-6 lg:mb-6 lg:px-6">
      <div className="flex h-14 items-center gap-2 @3xl:h-16 @3xl:gap-3">
        <Button asChild variant="ghost" size="icon-sm" className="-ml-1.5 shrink-0">
          <Link href={back.href} aria-label={back.label} title={back.label}>
            <ArrowLeft aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1
            className={cn(
              "truncate text-[0.9375rem] leading-5 font-semibold",
              !title.trim() && "text-muted-foreground",
            )}
          >
            {title.trim() || "Untitled form"}
          </h1>
          <p className="truncate text-xs leading-4 text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <ToolButton
            label="Undo"
            keys={[mod, "Z"]}
            shortcut={`${modName}+Z`}
            disabled={!history.canUndo}
            onClick={history.onUndo}
          >
            <Undo2 aria-hidden />
          </ToolButton>
          <ToolButton
            label="Redo"
            keys={isApple ? [mod, "Shift", "Z"] : [mod, "Y"]}
            shortcut={isApple ? "Meta+Shift+Z" : "Control+Y Control+Shift+Z"}
            disabled={!history.canRedo}
            onClick={history.onRedo}
          >
            <Redo2 aria-hidden />
          </ToolButton>
        </div>
        <SaveIndicator
          status={status}
          onRetry={onRetry}
          onShowProblem={onShowProblem}
          onChooseVersion={onChooseVersion}
        />
        <div className="hidden items-center gap-2 border-l border-border pl-3 @3xl:flex">
          <ToolButton label="Keyboard shortcuts" keys={["?"]} shortcut="Shift+?" onClick={onShortcuts}>
            <Keyboard aria-hidden />
          </ToolButton>
          <PhasePill phase={3} className="hidden @5xl:inline-flex" />
          <Button type="button" variant="outline" size="sm" disabled>
            <Eye data-icon="inline-start" aria-hidden />
            Preview
          </Button>
          <Button type="button" size="sm" disabled>
            <Send data-icon="inline-start" aria-hidden />
            Publish
          </Button>
        </div>
      </div>
    </div>
  )
}
