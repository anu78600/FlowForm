import type { FormStatus } from "./stored"

/**
 * A form's lifecycle as the admin screens offer it: which status changes are
 * possible from where, what each is called, and what it means for the people
 * who answer the form. set_form_status (migration 09) allows the same moves;
 * a database test checks that the two agree.
 */

export type StatusMoveId = "unpublish" | "close" | "reopen" | "republish" | "archive" | "restore"

export interface StatusMove {
  id: StatusMoveId
  to: FormStatus
  /** The button: says exactly what happens. */
  label: string
  /** The confirmation's title, with the form's title in it. */
  title: (formTitle: string) => string
  /** What changes for the people who answer it, and how to undo it. */
  description: string
  /** The confirmation after it's done. */
  done: (formTitle: string) => string
  /** Moves that stop people answering are confirmed with a warning. */
  tone: "default" | "warning"
}

const MOVES = {
  unpublish: {
    id: "unpublish",
    to: "draft",
    label: "Unpublish",
    title: (form) => `Unpublish “${form}”?`,
    description:
      "Its link stops working until you publish it again. Responses already received are kept, and the live version is kept as it is.",
    done: (form) => `“${form}” is unpublished.`,
    tone: "warning",
  },
  close: {
    id: "close",
    to: "closed",
    label: "Close",
    title: (form) => `Close “${form}”?`,
    description:
      "People who open its link see that it has closed and can't respond. Responses already received are kept, and you can reopen it at any time.",
    done: (form) => `“${form}” is closed.`,
    tone: "warning",
  },
  reopen: {
    id: "reopen",
    to: "published",
    label: "Reopen",
    title: (form) => `Reopen “${form}”?`,
    description: "Its link works again and people can respond to the live version.",
    done: (form) => `“${form}” is open again.`,
    tone: "default",
  },
  republish: {
    id: "republish",
    to: "published",
    label: "Publish again",
    title: (form) => `Publish “${form}” again?`,
    description: "Its link works again and people can respond to the version that was live before.",
    done: (form) => `“${form}” is live again.`,
    tone: "default",
  },
  archive: {
    id: "archive",
    to: "archived",
    label: "Archive",
    title: (form) => `Archive “${form}”?`,
    description:
      "It moves to the Archived tab, its link stops working, and it can't be edited until it's restored. Responses already received are kept.",
    done: (form) => `“${form}” is archived.`,
    tone: "warning",
  },
  restore: {
    id: "restore",
    to: "draft",
    label: "Restore",
    title: (form) => `Restore “${form}”?`,
    description: "It comes back as an unpublished draft. Publish it again when people should respond to it.",
    done: (form) => `“${form}” is restored as a draft.`,
    tone: "default",
  },
} satisfies Record<string, StatusMove>

/**
 * The status changes offered for a form, most usual first. A draft goes live
 * through the builder's Publish button, unless a version was live before
 * (it was unpublished), when it can simply be published again.
 */
export function statusMoves(status: FormStatus, hasLiveVersion: boolean): StatusMove[] {
  switch (status) {
    case "published":
      return [MOVES.close, MOVES.unpublish, MOVES.archive]
    case "closed":
      return [MOVES.reopen, MOVES.archive]
    case "draft":
      return hasLiveVersion ? [MOVES.republish, MOVES.archive] : [MOVES.archive]
    case "archived":
      return [MOVES.restore]
  }
}
