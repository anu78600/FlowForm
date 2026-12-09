"use client"

import { Fragment } from "react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { useIsApple } from "@/hooks/use-is-apple"

interface Shortcut {
  label: string
  /** Each way to do it, as the keys pressed together. */
  keys: string[][]
}

function Keys({ keys }: { keys: string[][] }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5">
      {keys.map((combination, index) => (
        <Fragment key={index}>
          {index > 0 ? <span className="text-xs text-muted-foreground">or</span> : null}
          <KbdGroup>
            {combination.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        </Fragment>
      ))}
    </span>
  )
}

/** Every keyboard shortcut in the builder, opened with ? or the keyboard button. */
export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const isApple = useIsApple()
  const mod = isApple ? "⌘" : "Ctrl"
  const alt = isApple ? "⌥" : "Alt"
  const groups: { title: string; note?: string; items: Shortcut[] }[] = [
    {
      title: "Anywhere in the builder",
      note: "In a text box, undo and redo take back typing instead.",
      items: [
        { label: "Save now", keys: [[mod, "S"]] },
        { label: "Undo", keys: [[mod, "Z"]] },
        {
          label: "Redo",
          keys: isApple
            ? [[mod, "Shift", "Z"]]
            : [
                [mod, "Y"],
                [mod, "Shift", "Z"],
              ],
        },
        { label: "Show these shortcuts", keys: [["?"]] },
      ],
    },
    {
      title: "On a card in the form",
      items: [
        { label: "Go to the card above or below", keys: [["↑"], ["↓"]] },
        { label: "Go to the first or last card", keys: [["Home"], ["End"]] },
        { label: "Select it, then edit it", keys: [["Enter"]] },
        {
          label: "Move it up or down",
          keys: [
            [alt, "↑"],
            [alt, "↓"],
          ],
        },
        { label: "Duplicate it", keys: [[mod, "D"]] },
        { label: "Delete it", keys: [["Delete"]] },
      ],
    },
    {
      title: "On a card's move button",
      items: [
        { label: "Pick it up, then drop it", keys: [["Space"]] },
        { label: "Move it while it's picked up", keys: [["↑"], ["↓"]] },
        { label: "Put it back", keys: [["Esc"]] },
      ],
    },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Everything in the builder works with a mouse or touch too.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title}>
              <h3 className="text-[0.6875rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
                {group.title}
              </h3>
              <dl className="mt-1.5 divide-y divide-border">
                {group.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[0.8125rem]">{item.label}</dt>
                    <dd>
                      <Keys keys={item.keys} />
                    </dd>
                  </div>
                ))}
              </dl>
              {group.note ? <p className="mt-1 text-xs text-muted-foreground">{group.note}</p> : null}
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
