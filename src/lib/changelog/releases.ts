import type { Release, UpNext } from "./types"

/**
 * Every version of FormFlow, newest first, shown on the Version log page
 * (/admin/version-log). Each committed change adds an entry at the top:
 * version 0.<phase>.<step>, package.json set to match, and the commit tagged
 * v<version> (see AGENTS.md). The unit tests check the order, the numbering,
 * the wording rules and package.json.
 */
export const releases: readonly Release[] = [
  {
    version: "0.3.6",
    date: "2026-12-09",
    phase: 3,
    title: "Drag and drop, undo and shortcuts",
    summary:
      "Questions can now be dragged into place with a mouse, a finger or the keyboard, copied, and grouped in sections that fold. Every change can be undone, and long forms stay quick to edit.",
    changes: {
      new: [
        "Drag a question to a new place with the mouse, or with a finger on its move handle. With the keyboard, press Space on the handle, move it with the arrow keys and press Space again.",
        "Drag a question type from the list on the left onto the form, and it's added just where you let go.",
        "Dragging a section takes its questions with it, so each part of a form moves as a whole.",
        "Screen readers say where a dragged question would go, such as “Position 3 of 7, after question 2”, and where it was dropped.",
        "Duplicate any question with one click. A copy of a section brings its questions too.",
        "Sections fold, so a long form shows only the part you're working on. “Fold all” and “Unfold all” are just above the questions.",
        "Undo and Redo, at the top and with Ctrl+Z and Ctrl+Shift+Z, take back any change to the form, up to the last 100. Typing in one box counts as one change.",
        "Keyboard shortcuts on the questions: the arrow keys move between them, Alt with an arrow moves one, Ctrl+D duplicates it and Delete removes it. Press ? to see them all.",
        "Ctrl+S saves straight away, or says why the form can't be saved yet.",
        "A form close to the most one save can hold, 1,000 KB, says so. One over it can't be saved, and the message says what to shorten.",
      ],
      improved: [
        "When the form was saved in another tab first, saving now pauses and “Compare and choose” lists what differs. Keep either version, and saving carries on without reloading the page.",
        "Typing stays quick in long forms, because a change now redraws only the question it's in rather than every question.",
        "Deleting a section keeps its questions where they were, and the message that follows says so.",
        "Long help texts and descriptions scroll inside their box instead of stretching the settings.",
        "Undo and Redo show their keyboard shortcuts when you point at them.",
      ],
      docs: [
        "The progress list and the folder guide describe the dragging, the undo history and the size a save can hold.",
      ],
    },
  },
  {
    version: "0.3.5",
    date: "2026-12-09",
    phase: 3,
    title: "The form builder",
    summary:
      "Forms can now be built: add any of the 16 question types, set the rules for each, and reorder or delete them. Once the database is connected every change saves on its own; until then, “Try the builder” shows it all without saving.",
    changes: {
      new: [
        "The builder shows the question types on the left, the form in the middle and the selected question's settings on the right.",
        "Every type has its own settings, such as length limits for text, the lowest and highest numbers, units, date and time limits, rating scales, and the kinds and sizes of files.",
        "A choice question takes a pasted list: copy the options from a spreadsheet or a document, and each line becomes an option.",
        "Questions move up and down with a click. Deleting one can be undone from the message that follows, and so can a type change that removes a question's options.",
        "Once the database is connected, changes save on their own a moment after you stop typing, and the bar at the top says when they're saved.",
        "If the same form is saved in another tab, saving here stops with a message rather than overwrite the newer work.",
        "Anything that stops a save, such as a question with no title, is shown in red where it is. Anything that only stops publishing is listed in amber and marked on the question.",
        "On a tablet or phone, the question types are in a menu and the settings slide in from the side.",
        "In preview mode, “Try the builder” on the Create form page opens the builder with your title: everything works except saving.",
      ],
      improved: [
        "Creating a form now opens the builder straight away, ready for the first question.",
        "The “Edit form” button on a form's page now works. A live form gets a new draft first, and people keep answering the live version meanwhile.",
        "The breadcrumbs at the top show where you are in the builder: Forms, the form, then Edit.",
      ],
      docs: ["The folder guide lists the builder's parts and the steps for adding a question type."],
    },
  },
  {
    version: "0.3.4",
    date: "2026-12-09",
    phase: 3,
    title: "The forms list and each form's page",
    summary:
      "Forms now have their own screens: a list to search, filter and sort, a page to create a form, and a page for each form. They fill in once the database is connected, and until then they say so plainly.",
    changes: {
      new: [
        "The Forms page lists every form with its status, its number of questions and responses, and when it was last edited, 25 to a page.",
        "Tabs show how many forms are published, drafts, closed or archived. Archived forms stay in their own tab, out of the way.",
        "Search finds a form by its title or link name. You can also narrow the list by category, and sort it by last edit, newest, title or most responses.",
        "Each form has a menu to open, duplicate, close, reopen, unpublish, publish again, archive or restore it, and every change of status asks you to confirm first.",
        "Creating a form asks for a title, a link name that follows the title until you change it, a category and a short description.",
        "Each form has its own page with its status, key figures and every version, with what changed in each. A note explains anything unusual, such as “Version 4 is a draft”.",
      ],
      improved: [
        "On a phone, the status shows under each title, so titles stay readable in the forms list and in a form's versions.",
        "When a page has several buttons and the screen is narrow, the buttons move under the title instead of squeezing it.",
        "The search button at the top stays on one line on tablets.",
        "The Overview's getting-started list shows “Create a form” as ready to use, because it now is.",
      ],
      docs: ["The database guide describes the two new functions behind the forms list and each form's page."],
    },
  },
  {
    version: "0.3.3",
    date: "2026-12-09",
    phase: 3,
    title: "The builder's link to the database",
    summary:
      "The steps the builder's screens will use to create, save, publish and copy forms are ready and tested. There's still nothing new on screen: the forms list comes next.",
    changes: {
      new: [
        "A new form gets its link name from its title. If another form already has it, the next free one is used, such as “event-feedback-2”.",
        "Copying a form names the copy “Copy of …” and gives it a link name of its own.",
        "Publishing runs every check the builder knows on the draft exactly as saved, so a form that can't be filled in never goes live.",
        "If a question's saved settings ever can't be read, only those settings are reset. The builder will name the question, and the form can't be published until you've checked it.",
        "Every save, publish and status change checks again that you're signed in as an administrator, and the database checks once more.",
        "Messages say what went wrong in plain words, such as “Another form already uses this link name”, and never show database details.",
      ],
      docs: ["The database guide describes the new function that loads a form for the builder."],
    },
  },
  {
    version: "0.3.2",
    date: "2026-12-09",
    phase: 3,
    title: "Saving and publishing forms in the database",
    summary:
      "The database can now create, save, publish and copy forms safely. There's still nothing new on screen: the builder that uses this comes in the next steps.",
    changes: {
      new: [
        "A draft saves as a single change, so a form is never left half-saved.",
        "If one draft is open in two tabs, the older tab can't overwrite the newer one. It's asked to reload instead.",
        "Publishing checks the form can be filled in, puts it live, and keeps the previous version exactly as it was for the responses that used it.",
        "Editing a live form starts a new draft, and the live version keeps working until the draft is published.",
        "A question can't switch from numbers to text, or to another kind of answer, under the same name, so results stay comparable from one version to the next.",
        "Forms can be duplicated, unpublished, closed, reopened, archived and restored. An archived form can't be edited until it's restored.",
      ],
      docs: ["The database guide describes the six new functions and the messages they give."],
    },
  },
  {
    version: "0.3.1",
    date: "2026-12-09",
    phase: 3,
    title: "Groundwork for the form builder",
    summary:
      "Nothing new on screen yet: this is what the builder stands on. It defines what a form is made of, the rules for each kind of question, and the checks on every answer.",
    changes: {
      new: [
        "The 16 question types are defined, from short text to file upload, each with its own settings and rules.",
        "Rules a question can have: text length, number ranges and decimal places, date limits such as “not in the future”, time windows (night shifts too), how many options to tick, and file types and sizes.",
        "Answers are checked against these rules, with a plain message when something is wrong, such as “Choose today or an earlier date”.",
        "A form can be published only when it can be filled in: it has a question to answer, choice questions have enough options, no section is empty, and no limit contradicts another.",
        "Each new version of a form will come with a summary of what changed: questions added, removed, edited or moved.",
      ],
      improved: [
        "The Version log's Up next card says “Still to come in Phase 3” rather than repeating the title of the phase below it.",
      ],
      docs: [
        "Supabase will be set up at the end, as you decided. Until then, screens that save open in preview mode, and saving is tested automatically.",
        "The database guide lists the rules and settings of each question type.",
      ],
    },
  },
  {
    version: "0.2.7",
    date: "2026-12-09",
    phase: 2,
    title: "Version log",
    summary:
      "A page that lists every version of FormFlow and what changed in it, so you can follow the work as it happens.",
    changes: {
      new: [
        "Version log, under System in the sidebar: every version, newest first, grouped by phase.",
        "Each version links to its exact code changes on GitHub, where every version is now tagged.",
        "The overview's Workspace card shows the version you're on.",
      ],
      fixed: ["The hidden skip link no longer leaves a faint shadow along the top edge of the screen."],
    },
  },
  {
    version: "0.2.6",
    date: "2026-12-09",
    phase: 2,
    title: "Design system v2 and a skip link",
    summary:
      "Phase 2 is finished: the design guide now matches the app, and keyboard users can jump straight to the content of a page.",
    changes: {
      new: ["“Skip to main content” is the first thing the Tab key reaches on every admin page."],
      improved: [
        "Corners are consistent: 12 px on cards and tiles, 16 px on the overview's welcome panel.",
        "Drop-down lists match the other menus.",
        "The loading placeholder shows the sidebar at the same screen widths as the real one.",
      ],
      docs: [
        "Design system v2, “Iris & Ink”: colours with measured contrast, type, spacing, layouts, components and writing rules, checked against the app.",
        "The first design preview is marked as replaced.",
      ],
    },
  },
  {
    version: "0.2.5",
    date: "2026-12-09",
    phase: 2,
    title: "Sign-in, settings, People & access and audit log",
    summary: "The remaining screens get the new look, and every screen now speaks about forms and surveys in general.",
    changes: {
      new: [
        "Sign-in pages are a split screen: the form on white beside an ink panel with an illustration. Phones show the form alone.",
      ],
      improved: [
        "Settings are grouped into sections, each explained on the left, with a save bar that stays in view.",
        "People & access: the In-charges tab is now Respondents, and administrators are listed with their initials, name and email.",
        "The audit log labels people who answer forms as Respondent.",
        "Page titles are larger, and reference codes are easier to pick out.",
        "No construction-specific wording remains on any screen.",
      ],
    },
  },
  {
    version: "0.2.4",
    date: "2026-12-09",
    phase: 2,
    title: "Overview and empty states",
    summary: "A new overview to start from, and empty screens that say what will appear there and when.",
    changes: {
      new: [
        "Overview: a greeting with today's date, quick actions, a setup meter and four key figures.",
        "A Getting started checklist (create, publish, collect) and an optional Recurring reports checklist, ticked from real counts.",
        "A Workspace card with the organisation's regional settings.",
      ],
      improved: [
        "Empty screens show an icon and one clear sentence, plus an “Arrives in Phase N” label where a later phase builds them.",
        "Every module page is reworded for forms and surveys of any kind.",
        "Loading placeholders match the new layout.",
      ],
    },
  },
  {
    version: "0.2.3",
    date: "2026-12-09",
    phase: 2,
    title: "Ink sidebar and command palette",
    summary:
      "A new frame for every admin page: a dark sidebar with clear groups, and a search box that jumps anywhere.",
    changes: {
      new: [
        "Command palette: press Ctrl+K (⌘K on a Mac) from anywhere to search pages and actions.",
        "A Create form button at the top of the sidebar.",
        "The organisation's name and connection status at the foot of the sidebar.",
      ],
      improved: [
        "Navigation is grouped into Results, Organisation and System, with the current page clearly marked.",
        "The top bar is translucent and holds the search box.",
        "Users & access is renamed People & access.",
      ],
    },
  },
  {
    version: "0.2.2",
    date: "2026-12-09",
    phase: 2,
    title: "Components restyled",
    summary: "Buttons, fields, badges, tabs, tables, menus and dialogs move to the new look.",
    changes: {
      improved: [
        "Buttons are bolder, with a new soft style and a clear focus ring for keyboard users.",
        "Fields have a white fill and an iris outline while you type in them.",
        "Badges are pills, and tabs come as a segmented control or an underlined row.",
        "Tables have a muted header and roomier rows; cards and dialogs have more space and softer shadows.",
      ],
    },
  },
  {
    version: "0.2.1",
    date: "2026-12-09",
    phase: 2,
    title: "New colours and fonts",
    summary:
      "The foundation of the new look, “Iris & Ink”: a violet-blue brand colour, ink-dark text and a cool background.",
    changes: {
      new: [
        "An iris brand colour, ink greys, and paired colours for success, warnings and errors.",
        "Plus Jakarta Sans for text and Geist Mono for codes.",
        "A script checks every colour pair against the WCAG AA contrast standard, and the checks fail if one falls short.",
      ],
      improved: ["One scale of corner sizes and shadows, shared by every component."],
    },
  },
  {
    version: "0.1.2",
    date: "2026-12-09",
    phase: 1,
    title: "Plan v2: a platform for any form",
    summary:
      "FormFlow becomes a platform for any form or survey, with recurring site reports as one use case. The work is re-planned in 10 phases.",
    changes: {
      docs: [
        "Development plan v2: 10 phases, each split into small steps that are saved to GitHub as they pass their checks.",
        "Phase numbers on screens and in the documents follow the new plan.",
        "The README and the architecture describe the wider scope.",
      ],
    },
  },
  {
    version: "0.1.1",
    date: "2026-12-08",
    phase: 1,
    title: "Admin area and sign-in",
    summary: "The first working version: a secure admin area with every module, sign-in, settings and an audit list.",
    changes: {
      new: [
        "An admin area with a collapsible sidebar, breadcrumbs and an account menu, on phones too.",
        "A page for every module, each with an honest empty state until its phase is built.",
        "Sign-in, sign-out and password reset, each recorded in the audit log.",
        "Settings for the organisation, regional formats and security, checked in the browser and again on the server.",
        "Preview mode, to look around the app without a database while it is being built.",
        "Security headers, and a check that stops secret keys from ever reaching the browser.",
      ],
    },
  },
  {
    version: "0.1.0",
    date: "2026-12-08",
    phase: 1,
    title: "Foundations",
    summary: "The architecture, the database design and the project's starting code.",
    changes: {
      new: [
        "The database: tables, the one-report-per-site-per-period rule, an audit log, and row-level security so each person sees only what they should.",
        "170 automated database tests that run without a server.",
        "The project's code base: Next.js, TypeScript, Tailwind and shadcn/ui.",
      ],
      docs: ["Architecture, database, folder structure, design system and development plan, with diagrams."],
    },
  },
]

/** The next phase of the plan, shown at the top of the version log. */
export const upNext: UpNext | null = {
  phase: 3,
  summary:
    "A preview of each form on a phone and a computer, with every question type as people will see it; then publishing versions with a summary of what changed.",
  needs: null,
}
