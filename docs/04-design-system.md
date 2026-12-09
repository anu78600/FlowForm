# FormFlow: UI/UX design system

> **Status:** v1 · 8 Dec 2026. **Being replaced by v2 ("Iris & Ink") during Phase 2**: indigo brand colour, ink neutrals, Plus Jakarta Sans and Geist Mono, 12 px cards. Until this document is rewritten in Phase 2 step 6, the source of truth for colours is `src/app/globals.css`, and `npm run check:contrast` checks every pair for WCAG AA.
> **Direction:** calm, precise, data-first, drawing on Linear, Stripe Dashboard and Notion. Light theme by default; dark theme optional.
> Every colour pairing below was **measured, not eyeballed**. Text contrast follows WCAG 2.x ratios, and the chart palette passed a colour-blindness validator for both light and dark surfaces.
> **Visual preview:** [design-preview.html](design-preview.html). Open it in a browser to see these tokens applied to the Overview screen and the mobile form, with sample data.

---

## 1. Principles

1. **Clarity over decoration.** No gradients, no decorative illustrations, no colour unless it carries meaning.
2. **Data is the loudest thing on the screen.** Chrome is quiet: hairline borders, neutral surfaces, one accent colour.
3. **Calm density.** Admin screens show a lot without feeling crowded. Consistent rhythm on a 4 px grid, modest headings, tables you can scan.
4. **Built for the device in hand.** The admin area is desktop-first and fully responsive. Respondent forms are designed for a phone in one hand on a site, in sunlight.
5. **Accessible by default.** WCAG 2.2 AA, operable by keyboard, no information carried by colour alone.

---

## 2. Colour

### 2.1 Interface tokens, light theme (default)

Variable names follow shadcn/ui conventions, so components pick them up without changes.

| Token | Hex | Use | Measured contrast |
|---|---|---|---|
| `--background` | `#f6f7f9` | App canvas behind cards | n/a |
| `--card`, `--popover` | `#ffffff` | Cards, tables, panels, chart surface, sidebar | n/a |
| `--muted` / `--secondary` | `#f1f3f6` | Hover rows, secondary buttons, segmented controls | n/a |
| `--border` | `#e3e7ed` | Card edges and table dividers (decorative) | n/a |
| `--input` | `#858fa0` | **Form-control borders**: inputs, checkboxes, radios | 3.26:1 on white, 3.04:1 on canvas (≥ 3:1 ✓) |
| `--foreground` | `#0f172a` | Primary text, in deep navy-charcoal | 17.85:1 ✓ |
| `--text-secondary` | `#475569` | Secondary text, descriptions | 7.58:1 ✓ |
| `--muted-foreground` | `#5f6b7d` | Help text, captions, axis ticks, placeholders | 5.40:1 on white, 5.04:1 on canvas ✓ |
| `--primary` | `#1b64be` | Primary buttons, links, active navigation | White text on it: 5.81:1 ✓ |
| `--primary-hover` | `#1757ac` | Hover and pressed state | White text: 7.01:1 ✓ |
| `--accent` | `#eaf2fd` | Selected navigation item, info backgrounds | `#1757ac` text on it: 6.22:1 ✓ |
| `--ring` | `#338ced` | Focus ring: 2 px wide with a 2 px offset (a global `:focus-visible` outline; form controls add a soft ring) | n/a |
| `--success` / `--success-bg` | `#006c10` / `#e9f7ec` | Success badges and messages | 6.02:1 ✓ |
| `--warning` / `--warning-bg` | `#7a4a00` / `#fff5df` | Warning badges and messages | 6.90:1 ✓ |
| `--danger` / `--danger-bg` | `#b42318` / `#fdecec` | Error text and badges | 5.76:1 ✓ |
| `--destructive` | `#c0262d` | Destructive button fill | White text: 5.90:1 ✓ |
| `--neutral` / `--neutral-bg` | `#334155` / `#eef1f5` | Neutral badges (Draft, Archived) | 9.14:1 ✓ |

Two values were changed after measurement. The muted grey was darkened from `#64748b` (4.44:1 on the canvas, which fails) to `#5f6b7d`. Control borders were darkened from the common `#94a3b8` (2.56:1, which fails) to `#858fa0`. Light grey input borders are typical of modern UI kits, but they fail WCAG and are hard to see outdoors.

### 2.2 Interface tokens, dark theme (optional, Phase 9)

| Token | Hex | Measured contrast |
|---|---|---|
| `--background` | `#0e1015` | n/a |
| `--card` | `#14171d` | n/a |
| `--border` | `#262b34` | n/a |
| `--input` | `#646d7e` | 3.44:1 ✓ |
| `--foreground` | `#e8eaee` | 14.90:1 ✓ |
| `--text-secondary` | `#a3aab8` | 7.69:1 ✓ |
| `--muted-foreground` | `#8a93a3` | 5.80:1 ✓ |
| `--primary` (button fill) | `#2370cd` | White text: 4.92:1 ✓ |
| Link text | `#6aabf1` | 7.44:1 ✓ |

Dark mode uses colour steps chosen and validated for it, not an automatic inversion of the light theme.

### 2.3 Chart colours

| Role | Light | Dark | Rule |
|---|---|---|---|
| Single series | `#257de0` | `#338ced` | Most charts have one series and use only this colour |
| Categorical, in **fixed order** | `#257de0` `#f47230` `#00b894` `#f2a600` `#ee7fac` `#008a17` `#6a4ce2` `#ec4647` | `#338ced` `#e76624` `#00a888` `#d28e05` `#e24d8b` `#0aac23` `#9887ef` `#eb6263` | Assigned in order and never cycled. A colour stays with its entity when a filter hides others. More than 8 series are folded into "Other". |
| De-emphasis | `#c5ccd6` | `#3a404b` | Context series, sparkline history |
| Ordinal ramp (blue) | `#84b9f3` `#519ced` `#257de0` `#1b64be` `#0e3d7e` | n/a | Ordered buckets only |
| Status: good / warning / serious / critical | `#0aac23` / `#fbb315` / `#f18a59` / `#dc3c3d` | same | Always shown **with an icon and a label**, never colour alone. Never used as an ordinary series colour. |
| Gridline / axis | `#e8ebf0` / `#c2c8d1` | `#262b34` / `#3a404b` | Solid 1 px hairlines, never dashed |

Validator results:
- Categorical, light, on `#ffffff`: worst adjacent colour-blind ΔE 11.8 (target ≥ 8) and worst normal-vision ΔE 20.5 (floor 15). **Passes.**
- Categorical, dark, on `#14171d`: 10.1 and 21.1. **Passes.**
- Ordinal ramp: monotone, all steps distinguishable. **Passes.**
- Four light-mode categorical colours (orange, aqua, yellow, pink) fall below 3:1 against white. That is why every chart has a table view and direct labels, which the validator requires as relief.

---

## 3. Typography

**Typeface:** Inter, self-hosted through `next/font` so there are no runtime requests to Google. Fallbacks: `system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif`. Noto Sans covers Devanagari on Android if questions are written in Hindi. Site IDs and reference codes use `ui-monospace, "Cascadia Mono", Consolas, monospace`.

| Role | Size / line height | Weight | Notes |
|---|---|---|---|
| Hero figure (one per view) | 48 / 52 | 600 | Same typeface; proportional figures |
| KPI value | 28 / 32 | 600 | Proportional figures |
| Page title | 20 / 28 | 600 | Kept deliberately small, so there are no oversized headings |
| Section title | 16 / 24 | 600 | |
| Card title | 14 / 20 | 600 | |
| Body (admin) | 14 / 20 | 400 | |
| Small / meta | 13 / 18 | 400 | |
| Caption / table header | 12 / 16 | 500 | Sentence case, muted, not all caps |
| **Respondent body and inputs** | **16 / 24** | 400 | 16 px stops iOS zooming into fields |
| Respondent question title | 16 / 24 | 600 | |
| Respondent form title | 22 / 28 | 600 | |

Numbers in tables and on axes use `font-variant-numeric: tabular-nums` and are right-aligned. Large standalone numbers use proportional figures.

---

## 4. Space, shape and elevation

| Aspect | Specification |
|---|---|
| Grid | 4 px base. Steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 |
| Page padding | 24 px from 1024 px wide; 16 px below |
| Card padding | 20 px on desktop, 16 px on mobile; gap between cards 16 px (24 px between sections) |
| Radius | Controls 6 px · cards 8 px · dialogs and sheets 12 px · badges and pills fully rounded. Rounded, but not soft. |
| Borders | Cards: 1 px `--border`. Tables: row dividers only, no vertical rules. |
| Shadows | `xs` `0 1px 2px rgb(15 23 42 / .05)` on cards · `md` `0 4px 12px rgb(15 23 42 / .08)` on popovers · `lg` `0 12px 32px rgb(15 23 42 / .12)` on dialogs. Borders separate things; shadows only lift overlays. |
| Control heights | Admin: 32 (small) and 36 (default). Respondent: **48**. Touch targets on respondent pages are at least 44 × 44. |
| Table rows | 40 px, 14 px text, sticky header, hover with `--muted` |
| Breakpoints | Tailwind defaults: 640, 768, 1024, 1280, 1536 |

---

## 5. Iconography

- **Lucide**, with a 1.75 stroke for a lighter, more refined line than the default 2.
- 16 px in buttons, tables, navigation and dense UI; 40 px inside a 64 px muted circle for empty states. The 1.75 stroke is set once in `globals.css` (`svg.lucide`).
- Icons take text colours. An icon is never the only carrier of meaning; it always sits with a label or tooltip.

---

## 6. Layouts

### 6.1 Admin shell

| Region | Specification |
|---|---|
| Sidebar | 248 px expanded, 48 px collapsed (icon rail with tooltips; shadcn's rail width, which fits 16 px icons). Toggle with the button or Ctrl/⌘ + B. The state is remembered in a cookie. Below 1024 px it becomes a slide-over sheet. |
| Navigation groups | **Overview** · **Forms:** Forms, Create form · **Collection:** Responses, Reporting periods, Analytics · **Directory:** Sites & locations, Users & access · **System:** Audit logs, Settings. The account menu sits in the top bar, so it is also reachable on phones. |
| Active item | `--accent` background, `--primary-hover` text and icon |
| Top bar | 56 px: sidebar toggle, breadcrumbs, a "Development" environment badge outside production, account menu |
| Content | Maximum width 1440 px. Order: page header (title, one-line description, primary action on the right), then one filter row, then content. |

```text
┌────────────┬───────────────────────────────────────────────────────────────┐
│ Sidebar    │ Overview                    [Form ▾]  [Period: Week 1 ▾]      │
│ 248 px     │ Week 1 · 7–13 Dec · open · deadline Sun 11:59 PM              │
│            ├───────────────────────────────────────────────────────────────┤
│ Overview   │ ┌ Current period ───────────┐ ┌ KPI ──┐ ┌ KPI ──┐ ┌ KPI ──┐   │
│ Forms      │ │ 62%                 hero  │ │       │ │       │ │       │   │
│ Create     │ │ ██████████████░░░░░ meter │ └───────┘ └───────┘ └───────┘   │
│ Responses  │ │ 161 of 260 · 99 pending   │ ┌ KPI ──┐ ┌ KPI ──┐ ┌ KPI ──┐   │
│ Periods    │ │ 12 late                   │ │       │ │       │ │       │   │
│ Analytics  │ └───────────────────────────┘ └───────┘ └───────┘ └───────┘   │
│ Sites      │ ┌ Completion by period ─────┐ ┌ Progress distribution ──────┐ │
│ Users      │ │ line chart, 12 periods    │ │ histogram, 10 % bins        │ │
│ Audit logs │ └───────────────────────────┘ └─────────────────────────────┘ │
│ Settings   │ ┌ Recent submissions ───────┐ ┌ Recent activity ────────────┐ │
│            │ │ table, 8 rows             │ │ feed, 8 events              │ │
│            │ └───────────────────────────┘ └─────────────────────────────┘ │
└────────────┴───────────────────────────────────────────────────────────────┘
```

The Overview places every figure the brief asks for:
- **Current period card:** reporting completion as the hero figure with a meter, plus pending submissions and late reports.
- **Six KPI tiles:** total questionnaires, published questionnaires, total responses, registered sites, active reporting periods, and average work progress, labelled simple or weighted, with its coverage.
- **Charts:** completion by period (line) and site progress distribution (histogram).
- **Lists:** recent submissions and recent activity.

### 6.2 Form builder

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ ← Forms  Weekly site progress  [v3 · Draft]  Saved 2 s ago  Preview Publish │
├──────────────────┬──────────────────────────────────┬───────────────────────┤
│ Add question     │ Section · Progress               │ Overall progress (%)  │
│ [Search types ]  │ ┌──────────────────────────────┐ │ Settings  Logic       │
│                  │ │ :: Overall progress (%)  Req │ │                       │
│ Text             │ │    [ 45 ] %                  │ │ Title                 │
│   Short text     │ └──────────────────────────────┘ │ Key   work_progress   │
│   Long text      │ ┌──────────────────────────────┐ │ Required         [on] │
│ Choice           │ │ :: Issues this week          │ │ Min 0     Max 100     │
│   Dropdown       │ │    [x] Material  [ ] Labour  │ │ Decimals  0           │
│   Single choice  │ └──────────────────────────────┘ │ Progress metric  [on] │
│   Multiple       │ + Add question                   │                       │
│ Number & scale   │                                  │                       │
│ Date & time      │                                  │                       │
│ Media · Layout   │                                  │                       │
└──────────────────┴──────────────────────────────────┴───────────────────────┘
```

| Region | Specification |
|---|---|
| Top bar (56 px) | Back to forms, an editable title, version and status badges, autosave state ("Saving…", "Saved 2 s ago", "Offline: changes kept"), **Preview**, **Publish** (primary) |
| Palette (264 px) | Question types grouped as Text, Choice, Number & scale, Date & time, Media, Layout. Search box. Click to add below the selected question, or drag onto the canvas. |
| Canvas (fluid, content up to 720 px) | Question cards. The selected card gets a 2 px `--primary` ring. Each card has a drag handle (`::`), an inline title, and quick actions: duplicate, delete, a required toggle. |
| Inspector (360 px) | Tabs: **Settings** (title, help text, placeholder, key, required, default), **Validation** (only the rules that apply to the type), **Logic** (a sentence-style editor: "Show this question when *Work stopped* is *Yes*"), and **Analytics** (progress metric or issues). |
| Narrow screens | Below 1280 px the inspector becomes a right-hand sheet; below 1024 px the palette becomes an "Add question" menu. |
| Keyboard | `Ctrl+S` save · `Ctrl+D` duplicate · `Delete` (with confirmation) · `Alt+↑/↓` move · drag handle: Space to pick up, arrows to move, Space to drop, with screen-reader announcements |
| Preview | Renders the real respondent component in a desktop or phone frame, with live sites and the open period. Submitting is disabled. |
| Publish dialog | Changes against the live version (+3 added, −1 removed, 2 changed), a required note, and a reminder that existing responses stay linked to v2 |

### 6.3 Respondent form (mobile-first)

```text
┌────────────────────────────────┐
│ [logo]  Weekly site progress   │
│ Rahul Sharma · Week 1          │
│ 7–13 Dec · due Sun 11:59 PM    │
├────────────────────────────────┤
│ Site (required)                │
│ [ A3 · Sector 21 Tower B    ▾] │
│ 3 of your 4 sites to report    │
│                                │
│ ┌ Progress ──────────────────┐ │
│ │ Overall progress (%)       │ │
│ │ [ 45                  ] %  │ │
│ │ Workers on site today      │ │
│ │ [ 32                    ]  │ │
│ └────────────────────────────┘ │
│ ┌ Issues ────────────────────┐ │
│ │ [x] Material  [ ] Labour   │ │
│ └────────────────────────────┘ │
├────────────────────────────────┤
│ 7 of 12 required answered      │
│ [      Review and submit     ] │
└────────────────────────────────┘
```

| Element | Specification |
|---|---|
| Container | Single column, up to 640 px wide; works from a 320 px screen |
| Context header | Organisation logo and form title. Restricted forms add the respondent's name. Always shows the period and deadline. |
| Site picker | A searchable list showing ID and name. It lists only eligible sites, refreshes when opened, and says how many of the respondent's sites are still to report. |
| Sections | Cards, 16 px padding. Required fields are marked with the word "Required", not just an asterisk. |
| Inputs | 48 px tall, 16 px text, the right mobile keyboard (`inputmode="decimal"`, `tel`, `email`), and native date and time pickers |
| Sticky action bar | Required questions answered so far, and the primary button "Review and submit" within thumb reach |
| Review step | A summary dialog with the **site and period in large type** ("You're submitting for **A3 · Sector 21 Tower B**, **Week 1 (7–13 Dec)**") and Edit / Submit buttons. This is the main protection against reporting for the wrong site. |
| Errors | An error summary at the top with links to each field, plus inline messages with an icon and text, and the page scrolls to the first error |
| Resilience | Answers autosave in the browser and are restored after a refresh. Photos are downscaled before upload, each with its own progress bar and retry. |
| Confirmation | Reference number (`FF-7K2QX9`), site, period and time. If more of their sites are still pending: "Submit report for another site (2 remaining)". |

---

## 7. Components

Built on shadcn/ui (Radix primitives, owned source) and restyled with the tokens above.

| Group | Components |
|---|---|
| Actions | Button (primary, secondary, outline, ghost, destructive, link; sizes small, default, large), Icon button, Dropdown menu, Copy button |
| Inputs | Input, Textarea, Select, Combobox (search: site picker, filters), Checkbox, Radio group, Switch, Date picker (admin), native date and time inputs (respondent), Slider (percentage, optional), File drop zone |
| Display | Card, Badge, **StatusBadge** (icon + label), Tooltip, Avatar, Separator, Kbd, Code (site IDs, references) |
| Navigation | Sidebar, Breadcrumb, Tabs, Pagination, Command menu (⌘K quick jump, Phase 2) |
| Overlays | Dialog, **AlertDialog** (confirmations), Sheet, Popover, Toast (sonner) |
| Data | **DataTable** (sorting, column visibility, row actions, server pagination, URL-synced filters), **FilterBar**, **KpiTile**, **ChartCard** (title, subtitle, chart, "View as table", CSV), Meter, Segmented bar |
| Feedback | Skeleton, **EmptyState**, **ErrorState**, inline Alert, Progress |
| Domain | QuestionCard, InspectorPanel, ConditionEditor, VersionBadge, PublishDialog, ShareCard (link, copy, QR, access), SitePicker, PeriodBanner, ReviewDialog, Receipt |

### Status vocabulary

Every status is shown as an **icon plus a label**; colour only reinforces it.

| Domain | State | Tone | Lucide icon |
|---|---|---|---|
| Form | Draft | neutral | `pencil-line` |
| | Published | success | `circle-check` |
| | Closed | warning | `lock` |
| | Archived | neutral | `archive` |
| Version | Draft · Live · Superseded | neutral · success · neutral | `pencil-line` · `radio` · `history` |
| Period | Upcoming | neutral | `calendar-clock` |
| | Open | primary | `calendar-check` |
| | Late window | warning | `clock-alert` |
| | Closed · Cancelled | neutral | `lock` · `ban` |
| Report | On time | success | `circle-check` |
| | Late | warning | `clock` |
| | Pending (before the deadline) | neutral | `circle-dashed` |
| | Missing (after the deadline) | danger | `circle-alert` |
| | Flagged | danger | `flag` |
| | Returned for correction | warning | `undo-2` |
| | Void | neutral | `ban` |

---

## 8. Data visualisation

### 8.1 The form follows the question

| What you need to see | Form | Not this |
|---|---|---|
| Completion for this period | **Hero figure with a meter** ("62% · 161 of 260") | A donut chart |
| Headline counts | **KPI tiles**: label, value, change against the previous period, optional 12-period sparkline | A grouped bar chart |
| Completion or average progress over time | **Line chart, one per measure** | Two y-axes on one chart |
| How progress is spread across sites | **Histogram** with 10% bins, one colour | A pie chart |
| Progress per site (260 sites) | **Sortable table with an inline meter in each row**, plus "lowest 10" as ranked bars | 260 bars |
| Reporting by in-charge | **Meter list**: name, bar, "12 of 15" | A gauge per person |
| On time / late / not submitted | **Tall segmented bar** in status colours, with a legend | A donut chart |
| Major issues | **Ranked horizontal bars**, largest first, one colour | A multi-colour pie chart |

### 8.2 Mark specifications

- Bars at most 24 px thick, with a 4 px rounded end and a square base. Lines 2 px. Markers at least 8 px with a 2 px ring in the surface colour.
- A 2 px gap in the surface colour between touching segments. No outline strokes around marks.
- Gridlines and axes are solid 1 px hairlines in muted colours.
- A legend appears whenever there are two or more series. Direct labels are used sparingly, for the latest point or an extreme value, never on every point.
- Labels and values use text colours, never the series colour.
- Tooltips appear on hover **and** keyboard focus, with hit areas larger than the mark.
- **Every chart has a "View as table" twin and a CSV download.**
- One filter row sits above all the charts it controls. Charts never carry their own filters.
- When data refetches, the previous chart stays visible at reduced opacity, so the layout doesn't jump and no skeleton flashes.
- Numbers use the locale (`en-IN`: 1,00,000) and compact notation on axes (12.9K). Percentages have at most one decimal place.
- Averages always say what they are: "Simple average · 161 of 260 sites" or "Weighted by contract value".

---

## 9. States and feedback

| State | Pattern |
|---|---|
| First load | Route-level skeletons that match the final layout |
| Refetch | Keep the content, dim it slightly, and show a small spinner in the filter row |
| Empty | A muted icon, a one-line title, one sentence of explanation and the next action. For example: "**No sites yet.** Import your site list from Excel, or add sites one at a time. [Import sites]" |
| Error (admin) | An inline alert saying what happened and what to do, a retry button, and the request ID |
| Error (respondent) | Plain language and no technical detail. For example: "A3 already has a report for Week 1. Choose another site, or contact the office if this is a mistake." |
| Success | Admin: a toast for 4 seconds. Respondent: a full confirmation screen with the reference number. |
| Confirmation | An AlertDialog for anything destructive or irreversible (publishing, closing a form, deactivating a site, revoking a link, voiding a report). It names the object and its consequence. Bulk destructive actions require typing the name. |
| Offline (respondent) | A banner saying "You're offline. Your answers are saved on this phone." Submit waits until the connection returns. |

---

## 10. Motion

- 150 ms ease-out for hover and press; 200 ms for overlays and sheets; drag-and-drop transitions at 150 ms.
- No decorative or looping animation. `prefers-reduced-motion` turns off non-essential motion.

---

## 11. Writing style

- **Sentence case** everywhere: "Create form", not "Create Form".
- Buttons say exactly what happens: "Publish version 3", "Import 260 sites", "Revoke link".
- Dates: "8 Dec 2026"; ranges: "7–13 Dec 2026"; times follow the locale ("10:42 AM"). Recent events show relative time ("5 min ago") with the exact time in a tooltip.
- Errors say what to do next, never just what went wrong.
- Same words everywhere: *form*, *version*, *response* (in the admin area) or *report* (for respondents), *site*, *in-charge*, *reporting period*.

---

## 12. Accessibility checklist

- [ ] Every action is reachable by keyboard; visible focus ring (2 px `--ring`, 2 px offset); a skip link; dialogs trap focus and return it on close.
- [ ] Drag-and-drop has a full keyboard alternative and screen-reader announcements (dnd-kit sensors).
- [ ] Every field has a visible label; help text and errors are linked with `aria-describedby`; an error summary appears on submit.
- [ ] Text contrast is at least 4.5:1 and control borders at least 3:1 (tokens in §2 already measured).
- [ ] Respondent touch targets are at least 44 × 44 px; text sizes use `rem`, so the user's font size is respected.
- [ ] Charts have table views; status is never shown by colour alone.
- [ ] Automated axe checks in Playwright, a manual keyboard pass, and screen-reader smoke tests (NVDA on Windows, TalkBack on Android).
