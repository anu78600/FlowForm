# FormFlow: UI/UX design system

> **Status:** v2, "Iris & Ink" · 9 Dec 2026. Replaces v1 (8 Dec 2026), built in Phase 2.
> **Source of truth:** the values live in `src/app/globals.css`. `npm run check:contrast` measures every colour pair in §2 on each `npm run check` and fails the build if one falls below WCAG 2.2 AA.
> **Direction:** calm, precise and data-first, in the spirit of Linear, Stripe and Vercel: an ink sidebar, white cards on a cool canvas, and one iris accent for what you can act on.
> [design-preview.html](design-preview.html) shows v1 and is kept only for the record. The screens themselves are now the reference.

---

## 1. Principles

1. **One accent.** Iris marks what you can act on and where you are. Everything else is ink and grey.
2. **Data is the loudest thing on the screen.** Chrome stays quiet: hairline rings, white cards, and an ink sidebar that recedes.
3. **Calm density.** A 4 px grid, modest headings, and tables you can scan. A lot fits on a screen without it feeling crowded.
4. **Built for the device in hand.** The admin area is desktop-first and fully responsive. Respondent forms are designed for a phone held in one hand, outdoors.
5. **Accessible by default.** WCAG 2.2 AA, operable by keyboard, never colour alone, and checked by script rather than by eye.
6. **Honest screens.** No sample data in the product. Empty and preview states say what is true, and a screen that a later phase builds says when it arrives.
7. **Decoration is rationed.** The brand gradient appears only on the logo mark and the sign-in panel. A faint dot grid sits behind the overview hero and empty states. Nothing else is decorative.

---

## 2. Colour

Token names follow shadcn/ui conventions, so components pick them up without changes. Contrast figures are the script's measurements: text needs 4.5:1, and control edges, focus rings and meaningful graphics need 3:1.

### 2.1 Surfaces and text

| Token | Hex | Use | Measured contrast |
|---|---|---|---|
| `--background` | `#f5f6fa` | The canvas behind cards | n/a |
| `--card`, `--popover` | `#ffffff` | Cards, tables, menus, dialogs | n/a |
| `--muted`, `--secondary` | `#f2f3f8` | Table headers, the segmented-control track, secondary buttons, code chips | n/a |
| `--accent` | `#eef0f6` | Neutral hover fill: menu items and the command palette's selected row | n/a |
| `--border` | `#e4e6ef` | Hairline rings on cards, table dividers | Decorative |
| `--border-strong` | `#d3d6e2` | Outline buttons, keycaps, outline badges | Decorative |
| `--input` | `#868da3` | **Form-control borders** | 3.31:1 on cards, 3.06:1 on the canvas |
| `--selection` | `#dcd8fe` | Selected text | Ink on it: 13.59:1 |
| `--foreground` | `#0d1126` | Primary text, an ink navy | 18.66:1 on cards, 17.28:1 on the canvas |
| `--text-secondary` | `#464c63` | Descriptions, secondary text | 8.49:1, 7.86:1 |
| `--muted-foreground` | `#60667d` | Hints, captions, placeholders, table headers | 5.68:1, 5.26:1, 4.99:1 on `--accent` |

### 2.2 Brand and status

| Token | Hex | Use | Measured contrast |
|---|---|---|---|
| `--primary` | `#5b4cf5` | Iris: primary buttons, links, switches, progress | White on it: 5.53:1. As text: 5.53:1 on cards, 5.12:1 on the canvas |
| `--primary-hover` | `#4b3be0` | Hover and pressed | White on it: 7.00:1 |
| `--primary-soft` / `-foreground` | `#efedfe` / `#4232d4` | Selected states, info notices, soft buttons and badges, phase pills, avatar initials | 6.90:1, and 7.96:1 as text on cards |
| `--ring` | `#7b6dfb` | The focus outline | 3.87:1 on cards, 3.59:1 on the canvas |
| `--success` / `-bg` | `#067647` / `#ecfdf3` | Success badges and notices | 5.40:1 |
| `--warning` / `-bg` | `#b54708` / `#fffaeb` | Warnings, the preview banner, the environment badge | 5.20:1 |
| `--danger` / `-bg` | `#b42318` / `#fef3f2` | Errors | 6.05:1 |
| `--destructive` | `#d92d20` | Destructive button fill, field errors | White on it: 4.83:1, and 4.83:1 as text on cards |
| `--neutral` / `-bg` | `#3b4159` / `#eef0f5` | Neutral badges (Draft, Archived, Deactivated) | 8.83:1 |

### 2.3 The ink sidebar

| Token | Hex | Use | Measured contrast |
|---|---|---|---|
| `--sidebar` | `#0d1126` | The panel | n/a |
| `--sidebar-foreground` | `#a7aecb` | Navigation items | 8.50:1, and 7.35:1 when hovered |
| `--sidebar-muted-foreground` | `#8088a7` | Group labels, icons, the workspace status line | 5.33:1, and 4.61:1 when hovered |
| `--sidebar-accent` | `#1a1f3a` | Hover fill | White text on it: 16.14:1 |
| `--sidebar-active` | `#1f2045` | The current item's fill (iris-tinted ink) | White text on it: 15.55:1 |
| `--sidebar-primary` | `#8b7ffc` | The current item's bar and icon | 5.81:1 on the panel, 4.84:1 on the current fill |
| `--sidebar-border`, `--sidebar-ring` | `#1e2440`, `#8b7ffc` | Dividers; the focus ring (5.81:1) | |

The **Create form** button uses `--primary` on the ink panel (its edge measures 3.37:1).

### 2.4 Brand gradient

`--brand-from` `#8b7ffc` → `--brand-to` `#4232d4`, running to the bottom right. It is used only on the logo mark (a white glyph: 3.21:1 at the light end and 7.96:1 at the dark end) and for the glows on the sign-in panel. It is never placed behind body text.

### 2.5 Dark theme

Deferred to Phase 9 (decision 10). It will use its own measured steps, not an automatic inversion. The sidebar is already ink in both themes.

### 2.6 Chart colours

Kept from v1, where they passed a colour-blindness validator. Phase 8 may move the single-series colour towards iris; any change is validated again.

| Role | Light | Dark | Rule |
|---|---|---|---|
| Single series | `#257de0` | `#338ced` | Most charts have one series and use only this colour |
| Categorical, in **fixed order** | `#257de0` `#f47230` `#00b894` `#f2a600` `#ee7fac` `#008a17` `#6a4ce2` `#ec4647` | `#338ced` `#e76624` `#00a888` `#d28e05` `#e24d8b` `#0aac23` `#9887ef` `#eb6263` | Assigned in order and never cycled. A colour stays with its entity when a filter hides others. More than 8 series fold into "Other". |
| De-emphasis | `#c5ccd6` | `#3a404b` | Context series, sparkline history |
| Ordinal ramp (blue) | `#84b9f3` `#519ced` `#257de0` `#1b64be` `#0e3d7e` | n/a | Ordered buckets only |
| Status: good / warning / serious / critical | `#0aac23` / `#fbb315` / `#f18a59` / `#dc3c3d` | same | Always **with an icon and a label**; never an ordinary series colour. Also used for small status dots next to a text label. |
| Gridline / axis | `#e8ebf0` / `#c2c8d1` | `#262b34` / `#3a404b` | Solid 1 px hairlines, never dashed |

Validator results, from v1 and still current because the colours have not changed:
- Categorical, light, on `#ffffff`: worst adjacent colour-blind ΔE 11.8 (target ≥ 8) and worst normal-vision ΔE 20.5 (floor 15). **Passes.**
- Categorical, dark, on `#14171d`: 10.1 and 21.1. **Passes.**
- Ordinal ramp: monotone, every step distinguishable. **Passes.**
- Four light categorical colours (orange, aqua, yellow, pink) fall below 3:1 against white. That is why every chart has a table view and direct labels.

### 2.7 Adding a colour

Add the token to `:root` (six-digit hex) and map it in `@theme inline`. Then add every new foreground and background combination to `PAIRS` in `scripts/check-contrast.mjs`, with what it is used for, and run `npm run check:contrast`.

---

## 3. Typography

**Typefaces:** Plus Jakarta Sans for everything, and Geist Mono for codes and IDs. Both are variable fonts, self-hosted through `next/font`, so no request reaches Google at runtime. Fallbacks are `system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif` (Noto Sans covers Devanagari on Android) and `ui-monospace, "Cascadia Mono", Consolas, monospace`.

| Role | Size / line height (px) | Weight | Tracking | Where |
|---|---|---|---|---|
| Hero heading | 30 / 38 (24 / 32 on phones) | 600 | −0.02em | Overview greeting |
| Sign-in title | 28 / 36 | 600 | −0.02em | Sign-in, reset password |
| KPI value | 28 / 32 | 600 | −0.02em | Stat tiles, with tabular figures |
| Page title | 24 / 32 | 600 | −0.02em | Every module page |
| Card title | 16 / 24 | 600 | −0.01em | Cards |
| Settings section title | 15 / 24 | 600 | | Settings |
| Lead | 15 / 24 | 400 | | Hero and sign-in descriptions |
| Body (admin) | 14 / 20 | 400 | | Default |
| Small | 13 / 20 | 400 | | Step details, meta |
| Caption | 12 / 16 | 400–500 | | Captions, table headers (sentence case) |
| Group label | 11 (one line) | 600 | +0.08em, upper case | Sidebar groups and command-palette groups only |
| **Respondent body and inputs** | **16 / 24** | 400 | | 16 px stops iOS zooming into fields |
| Respondent question title | 16 / 24 | 600 | | |
| Respondent form title | 22 / 28 | 600 | | |

Numbers in tables, tiles and counters use tabular figures. Headings use `text-balance`.

---

## 4. Space, shape and elevation

| Aspect | Specification |
|---|---|
| Grid | 4 px base. Steps: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 |
| Page padding | 24 px from 1024 px wide, 16 px below. Content is at most 1440 px wide. |
| Card padding | 24 px (`--card-spacing`), 16 px for small cards. Stat tiles 20 px (16 px on phones). 16–24 px between cards; 24–32 px between sections. |
| Radius | **6** chips, keycaps, extra-small buttons · **8** buttons, inputs, tooltips, menu and navigation items · **12** cards, tables, menus, stat tiles, the setup meter, command-palette rows · **16** dialogs and the overview hero · **20** the command palette and empty-state icon tiles · **full** badges, pills, avatars, status dots |
| Edges | Cards and tables use a 1 px ring in `--border`, which doesn't change layout. Tables use row dividers only, with no vertical rules. |
| Shadows | Tinted with ink (`rgb(13 17 38 / …)`). `xs` cards, buttons, fields · `sm` the active tab, the setup meter · `md` hovered tiles, icon tiles · `lg` menus, sheets · `xl` dialogs · `2xl` the command palette. Rings separate things; shadows lift them. |
| Control heights | Admin: 24 (xs), 32 (small), 36 (default), 40 (large). Respondent: **48**, with touch targets of at least 44 × 44. |
| Tables | Header 40 px on a 60 % muted fill, 12 px medium muted labels. Cells 16 px across and 12 px down. Hover `--muted` at 40 %; selected `--primary-soft` at 60 %. |
| Breakpoints | Tailwind defaults (640, 768, 1024, 1280, 1536). The sidebar becomes a slide-over sheet below 1024 px. |

---

## 5. Iconography

- **Lucide**, with a 1.75 stroke for a lighter line than the default 2. It is set once in `globals.css` on `svg.lucide`, and that rule beats the `strokeWidth` prop, so use a `stroke-[n]` class for exceptions such as a bold tick.
- 16 px in buttons, tables, navigation and dense UI; 24 px inside the 56 px icon tile of an empty state; 16 px inside the 32 px soft tile of a stat tile.
- Icons take text colours. The current navigation item's icon is iris. An icon never carries meaning alone: it always sits with a label or a tooltip.
- **Brand mark:** three answer lines of falling length on the brand gradient, drawn in CSS and inline SVG (`src/components/brand/brand-mark.tsx`). It is decorative, because the word "FormFlow" always sits beside it.

---

## 6. Layouts

### 6.1 Admin shell

| Region | Specification |
|---|---|
| Sidebar | The ink panel: 248 px expanded, a 48 px icon rail when collapsed (with tooltips). Toggle with the button or Ctrl/⌘ + B; the state is kept in a cookie. Below 1024 px it becomes a slide-over sheet. |
| Sidebar, top | Brand mark, "FormFlow", "Forms & surveys" |
| Primary action | **Create form**, an iris button (a "+" in the icon rail) |
| Navigation groups | Overview, Forms · **Results:** Responses, Analytics · **Organisation:** People & access, Sites & locations, Reporting periods · **System:** Audit logs, Version log, Settings. One list, `src/components/layout/nav-config.ts`, feeds the sidebar, the command palette, the breadcrumbs and the tests. |
| Current item | The `--sidebar-active` fill, white text, an iris icon and a 3 px iris bar on the left. A sub-page keeps its module highlighted (`aria-current="true"`); the page itself gets `aria-current="page"`. |
| Sidebar, foot | The workspace card: the organisation's initial and name, and its connection state with a status dot ("Connected", "Preview · no database", "Database unreachable"). It opens Settings. |
| Top bar | 56 px and translucent over the canvas (blurred, with a hairline). It holds the sidebar toggle, breadcrumbs, the search trigger, an environment badge outside production ("Development" or "Preview deployment", from 768 px), and the account menu. |
| Command palette | Ctrl+K or ⌘K from anywhere, or the search button. Two groups, "Actions" and "Go to", matched on titles and keywords (for example "survey" finds Create form and Forms). ↑↓ to move, ↵ to open, Esc to close; focus returns to the trigger. |
| Skip link | "Skip to main content" is the first Tab stop. It slides in at the top left while it has focus and moves focus past the sidebar and the top bar. |
| Content | A page header (24 px title, one-line description, actions on the right), then the content |

```text
┌────────────┬────────────────────────────────────────────────────────────────┐
│ ▦ FormFlow │ ☰ │ Overview                   [⌕ Search or jump to…  Ctrl K] ◉ │
│ [+ Create] ├────────────────────────────────────────────────────────────────┤
│ ▌Overview  │ ┌ Wednesday, 9 December ─────────────────────┐ ┌ Setup ──────┐ │
│  Forms     │ │ Good morning, <first name>                 │ │ ▬▬ ▬▬ ▭▭    │ │
│ RESULTS    │ │ [+ Create form]  [View responses]          │ │ Next: …   → │ │
│  Responses │ └────────────────────────────────────────────┴─┴─────────────┘ │
│  Analytics │ ┌ Forms ───┐ ┌ Responses ┐ ┌ Respondents ┐ ┌ Sites & locations ┐ │
│ ORGANISAT. │ └──────────┘ └───────────┘ └─────────────┘ └───────────────────┘ │
│  People    │ ┌ Getting started ──────────────────┐ ┌ Workspace ────────────┐ │
│  Sites     │ │ ① Create a form                 → │ │ Organisation        … │ │
│  Periods   │ │ ② Publish it                    → │ │ Time zone           … │ │
│ SYSTEM     │ │ ③ Share it and collect          → │ │ Database   ● Connected│ │
│  Audit logs│ └───────────────────────────────────┘ │ Version        0.2.7 →│ │
│  Versions  │ ┌ Recurring reports · Optional ─────┐ └───────────────────────┘ │
│  Settings  │ └───────────────────────────────────┘                           │
│ [F] Org  ● │                                                                 │
└────────────┴────────────────────────────────────────────────────────────────┘
```

**The overview, until Phase 8:**
- A hero with the date and a greeting in the organisation's time zone, **Create form** and **View responses**, and a setup meter with the next step.
- Four stat tiles of real counts: forms, responses, respondents, and sites and locations. In preview mode they show "–" and "No database connected".
- Two checklists ticked from real counts, each step marked with the phase that builds its screens. **Getting started** has three steps: create, publish, share and collect. **Recurring reports** is optional and has four.
- A workspace card with the regional settings, the database connection and the FormFlow version, which opens the version log.

Phase 8 replaces the checklists with the live dashboard: key figures, the response trend, recent responses and recent activity.

### 6.2 Sign-in pages

From 1024 px the screen is split in two.
- **Form column, on white:** the brand mark at the top left, the form centred at up to 384 px wide, and "Need access? Ask your FormFlow administrator." at the bottom.
- **Ink brand panel, on the right:** gradient glows, a faint dot grid, and an abstract picture of a form, a response arriving and its results, drawn as shapes only with no sample text or numbers. Below it sits the line "Ask anything. Understand every answer."

Phones get the form column alone. Sign-in, forgot password and reset password all share the layout.

### 6.3 Settings pattern

Each group of settings is a two-column section. Its title and one sentence sit on the left (256 px); its fields sit in a card on the right. Sections stack on phones. Everything is one form, so a sticky save bar spans the content width and stays in view while scrolling.

### 6.4 Form builder (Phase 3)

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ ← Forms  Event feedback  [v3 · Draft]  Saved 2 s ago        Preview Publish │
├──────────────────┬──────────────────────────────────┬───────────────────────┤
│ Add question     │ Section · Your visit             │ How would you rate…   │
│ [Search types ]  │ ┌──────────────────────────────┐ │ Settings  Logic       │
│                  │ │ :: How would you rate it? Req│ │                       │
│ Text             │ │    ★ ★ ★ ★ ☆                 │ │ Title                 │
│   Short text     │ └──────────────────────────────┘ │ Key   overall_rating  │
│   Long text      │ ┌──────────────────────────────┐ │ Required         [on] │
│ Choice           │ │ :: What did you like most?   │ │ Scale     1 to 5      │
│   Dropdown       │ │    ( ) Speakers (•) Venue    │ │ Labels    Poor…Great  │
│   Single choice  │ └──────────────────────────────┘ │                       │
│   Multiple       │ + Add question                   │                       │
│ Number & scale   │                                  │                       │
│ Date & time      │                                  │                       │
│ Media · Layout   │                                  │                       │
└──────────────────┴──────────────────────────────────┴───────────────────────┘
```

| Region | Specification |
|---|---|
| Top bar (56 px) | Back to forms, an editable title, version and status badges, autosave state ("Saving…", "Saved 2 s ago", "Offline: changes kept"), **Preview**, **Publish** (primary) |
| Palette (264 px) | Question types grouped as Text, Choice, Number & scale, Date & time, Media and Layout, with a search box. Click to add below the selected question, or drag onto the canvas. |
| Canvas (fluid, content up to 720 px) | Question cards. The selected card gets a 2 px `--primary` ring. Each card has a drag handle (`::`), an inline title, and quick actions: duplicate, delete, and a required toggle. |
| Inspector (360 px) | Tabs: **Settings** (title, help text, placeholder, key, required, default), **Validation** (only the rules that apply to the type), **Logic** (a sentence-style editor: "Show this question when *Attended* is *Yes*"), and **Analytics** (how the answer is summarised) |
| Narrow screens | Below 1280 px the inspector becomes a right-hand sheet; below 1024 px the palette becomes an "Add question" menu. |
| Keyboard | `Ctrl+S` save · `Ctrl+D` duplicate · `Delete` (with confirmation) · `Alt+↑/↓` move · drag handle: Space to pick up, arrows to move, Space to drop, with screen-reader announcements |
| Preview | The real respondent component in a desktop or phone frame. Submitting is disabled. |
| Publish dialog | Changes against the live version (+3 added, −1 removed, 2 changed), a required note, and a reminder that existing responses stay linked to the version they were given on |

### 6.5 Respondent form (Phase 5; recurring reports in Phase 6)

```text
┌────────────────────────────────┐
│ [logo]  Event feedback         │
│ 3 questions · about 2 minutes  │
├────────────────────────────────┤
│ How would you rate it? Required│
│ ★ ★ ★ ★ ☆                      │
│                                │
│ What did you like most?        │
│ ( ) Speakers                   │
│ (•) Venue                      │
│ ( ) Networking                 │
│                                │
│ Anything we could improve?     │
│ [                            ] │
├────────────────────────────────┤
│ 1 of 1 required answered       │
│ [           Submit           ] │
└────────────────────────────────┘
```

| Element | Specification |
|---|---|
| Container | A single column up to 640 px wide; works from a 320 px screen. Three formats arrive in Phase 4: classic, step by step, and one question at a time. |
| Context header | The organisation's logo and the form's title. A recurring report adds the person's name, the period and the deadline. |
| Site picker (recurring reports) | A searchable list showing ID and name. It lists only eligible sites, refreshes when opened, and says how many of the person's sites are still to report. |
| Sections | Cards with 16 px padding. Required fields are marked with the word "Required", not just an asterisk. |
| Inputs | 48 px tall with 16 px text, the right mobile keyboard (`inputmode="decimal"`, `tel`, `email`), and native date and time pickers |
| Sticky action bar | How many required questions are answered, and the primary button within thumb reach |
| Review step (recurring reports) | A summary dialog with the **site and period in large type**, and Edit and Submit buttons. This is the main protection against reporting for the wrong site. |
| Errors | An error summary at the top with links to each field, inline messages with an icon and text, and a scroll to the first error |
| Resilience | Answers autosave in the browser and are restored after a refresh. Photos are downscaled before upload, each with its own progress bar and retry. |
| Confirmation | A reference number (`FF-7K2Q-X9MD`) and the time. For a recurring report, also the site and period, and "Submit for another site (2 remaining)" when more are pending. |

### 6.6 Version log

What changed in each version, written for the owner. The entries live in `src/lib/changelog/releases.ts`, newest first. Unit tests check their order, numbering and wording, and that `package.json` matches the newest entry.

| Element | Specification |
|---|---|
| Column | One reading column up to 896 px wide, header included, so the header's GitHub button lines up with the cards |
| Up next | A dashed card at the top: what comes next and what is needed first. It names the next phase, or reads “Still to come in Phase N” while that phase is under way, so its title isn't repeated by the phase section below |
| Phase sections | An `h2` per phase over a hairline, with the number of versions and their dates on the right |
| Versions | From 1024 px, the version number and date sit in a 128 px column on the left, sticky while their card scrolls past. A timeline runs between them and the cards: a dot level with each title (iris for the newest) and a 1 px line down to the next dot. Below 1024 px the number and date sit in one row above the card. |
| Version card | The title (an `h3` that includes the version for screen readers), a one-line summary, then **New**, **Improved**, **Fixed** and **Documentation** groups, each a status badge over a bulleted list, and a link to the code changes on GitHub. The newest card carries a solid **Latest** badge. |
| Numbering | 0.phase.step until the go-live, which is 1.0.0. Every version is tagged on GitHub (`v0.2.7`), and each card links to the comparison with the version before it. |

---

## 7. Components

Built on shadcn/ui (Radix primitives, owned source in `src/components/ui`) and restyled with the tokens above. **Bold** marks FormFlow's own components.

| Group | Built | Planned |
|---|---|---|
| Actions | Button: primary (iris, with an inset highlight), soft, outline, secondary, ghost, destructive and link; sizes xs, small, default and large, plus icon sizes. Dropdown menu. | Copy button |
| Inputs | Input, Textarea, NativeSelect, Select, Switch, Field (label, description, error) | Combobox, Checkbox, Radio group, Date picker, Slider, File drop zone |
| Display | Card, Badge (soft by default, solid, secondary, outline, destructive, ghost, link), **StatusBadge**, Tooltip, Avatar, Separator, Kbd, `.code-id`, **BrandMark**, **PhasePill** | |
| Navigation | Sidebar, Breadcrumb, Tabs (segmented, and line with an iris underline), **CommandMenu** (cmdk), **SkipLink** | Pagination |
| Overlays | Dialog, AlertDialog, Sheet, Toast (sonner) | Popover |
| Data | Table, **StatTiles**, the segmented setup meter | **DataTable**, **FilterBar**, **ChartCard** (title, chart, "View as table", CSV) |
| Feedback | Skeletons shaped like their page, **EmptyState**, **ModulePending**, **ErrorState**, **Notice**, Spinner | Progress |
| Overview | **WelcomeHero**, **ChecklistCard**, **WorkspaceSummary**, **WorkspaceCard** (sidebar) | Live dashboard (Phase 8) |
| Version log | **VersionLog**: the up-next card, phase sections, and version cards on a timeline | |
| Domain | | QuestionCard, InspectorPanel, ConditionEditor, VersionBadge, PublishDialog, ShareCard (link, copy, QR, embed), SitePicker, PeriodBanner, ReviewDialog, Receipt |

**Focus:** a global `:focus-visible` outline (2 px `--ring`, 2 px offset) on everything. Fields add an iris border and a soft 3 px ring (`--primary` at 20 %). Invalid fields use `--destructive` the same way.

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
| Response | Received | success | `circle-check` |
| | Reviewed | primary | `check-check` |
| | Flagged | danger | `flag` |
| | Returned for correction | warning | `undo-2` |
| | Void | neutral | `ban` |
| Recurring report | On time | success | `circle-check` |
| | Late | warning | `clock` |
| | Pending (before the deadline) | neutral | `circle-dashed` |
| | Missing (after the deadline) | danger | `circle-alert` |
| Person | Active · Deactivated | success · neutral | `circle-check` · `ban` |

---

## 8. Data visualisation

### 8.1 The form follows the question

| What you need to see | Form | Not this |
|---|---|---|
| Headline counts | **Stat tiles**: label, value, a caption, and later the change against the previous period and an optional sparkline | A grouped bar chart |
| Answers to a choice question | **Horizontal bars, largest first**, one colour, with counts and percentages | A pie chart |
| Ratings, scales and sliders | **A distribution** (one bar per value) with the mean and median stated | A gauge |
| Net Promoter Score | **The score, with a tall segmented bar** of detractors, passives and promoters | A donut chart |
| Matrix questions | **A heat table** with the numbers in the cells | Stacked bars per row |
| Responses over time | **A line or column chart, one per measure** | Two y-axes on one chart |
| Completion of a recurring report | **Hero figure with a meter** ("62% · 161 of 260") | A donut chart |
| How progress is spread across sites | **Histogram** with 10 % bins, one colour | A pie chart |
| Progress per site (hundreds of sites) | **A sortable table with an inline meter in each row**, plus the lowest 10 as ranked bars | Hundreds of bars |
| Reporting by person | **Meter list**: name, bar, "12 of 15" | A gauge per person |
| On time / late / not submitted | **Tall segmented bar** in status colours, with a legend | A donut chart |

### 8.2 Mark specifications

- Bars are at most 24 px thick, with a 4 px rounded end and a square base. Lines are 2 px. Markers are at least 8 px with a 2 px ring in the surface colour.
- A 2 px gap in the surface colour separates touching segments. Marks have no outline strokes.
- Gridlines and axes are solid 1 px hairlines in muted colours.
- A legend appears whenever there are two or more series. Direct labels are used sparingly, for the latest point or an extreme value, never on every point.
- Labels and values use text colours, never the series colour.
- Tooltips appear on hover **and** keyboard focus, with hit areas larger than the mark.
- **Every chart has a "View as table" twin and a CSV download.**
- One filter row sits above all the charts it controls. Charts never carry their own filters.
- When data refetches, the previous chart stays visible at reduced opacity, so the layout doesn't jump and no skeleton flashes.
- Numbers follow the locale (`en-IN`: 1,00,000), with compact notation on axes (12.9K). Percentages have at most one decimal place.
- Averages always say what they are: "Simple average · 161 of 260 sites" or "Weighted by contract value".

---

## 9. States and feedback

| State | Pattern |
|---|---|
| First load | Skeletons shaped like the final page: the overview, settings sections, tables. The admin frame's skeleton includes the ink sidebar. |
| Refetch | Keep the content, dim it slightly, and show a small spinner in the filter row |
| Empty | An iris icon on a raised 56 px tile over a fading dot grid, a one-line title, one sentence and the next action. For example: "**No forms yet.** Build a form or survey from any of the question types… [Create form]" |
| Arriving later | A screen that a later phase builds shows an **"Arrives in Phase N"** pill above the title and a footnote under its disabled action. If records already exist (added by SQL or an import), the title says how many instead of "none yet". |
| Preview mode | An amber banner under the top bar. Counts show "–" with "No database connected", and settings are read-only. |
| Error (admin) | What happened and what to do, a **Try again** button, and a reference that matches the server log entry |
| Error (respondent) | Plain language, with no technical detail. For example: "This form has closed. Contact the organiser if you still need to respond." |
| Success | Admin: a toast for 4 seconds. Respondent: a full confirmation screen with the reference number. |
| Confirmation | An AlertDialog for anything destructive or irreversible (publishing, closing a form, deactivating a site, revoking a link, voiding a response). It names the object and the consequence. Bulk destructive actions require typing the name. |
| Offline (respondent) | A banner: "You're offline. Your answers are saved on this phone." Submitting waits until the connection returns. |

---

## 10. Motion

- 150 ms for hover and press (buttons move down 1 px when pressed). Menus and dialogs appear in 100 ms while the backdrop fades in over 150 ms; sheets slide in over 200 ms. Drag-and-drop (Phase 3) settles in 150 ms.
- Tiles lift with a shadow on hover, and arrows in step rows nudge 2 px. Nothing animates decoratively or in a loop.
- `prefers-reduced-motion` turns off non-essential motion everywhere, set once in `globals.css`.

---

## 11. Writing style

- **Sentence case** everywhere: "Create form", not "Create Form". Upper case only for the tiny group labels.
- **Buttons say exactly what happens:** "Publish version 3", "Import 260 sites", "Revoke link".
- **The same words everywhere:**
  - *form*, *question*, *version*;
  - *response* for a submitted set of answers, and *respondent* for the person who gives them;
  - *site* or *location*, *reporting period*, *personal link*;
  - *report* only for recurring reports.
- **Dates and times:** "9 Dec 2026", or "9 Dec 2026, 14:05" with a time; on the overview, "Wednesday, 9 December". Times use the 24-hour clock in the organisation's time zone, never the browser's. The activity feed (Phase 8) will show relative times ("5 min ago") with the exact time in a tooltip.
- **Errors** say what to do next, never just what went wrong.
- **Sample content** in examples is generic (an event feedback form). Product screens never contain sample data.

---

## 12. Accessibility checklist

- [x] Text contrast is at least 4.5:1, and control borders, focus rings and meaningful graphics at least 3:1. Measured by `npm run check:contrast` (51 pairs).
- [x] A visible focus ring on everything (2 px `--ring`, 2 px offset). Dialogs trap focus and return it on close; the command palette returns focus to its trigger.
- [x] One `h1` per page, with sections under `h2`. Lists of steps are ordered lists, and progress has `role="progressbar"` with a text value.
- [x] Status is never shown by colour alone: an icon and a label always go with it.
- [x] Every field has a visible label, and help text and errors are linked with `aria-describedby`.
- [x] Navigation marks the current page (`aria-current`), and the icon rail has tooltips.
- [x] "Skip to main content" is the first Tab stop on admin pages. It moves focus to the page content, just below the sticky top bar.
- [ ] Drag-and-drop with a full keyboard alternative and screen-reader announcements (Phase 3, dnd-kit sensors).
- [ ] An error summary on submit for respondent forms (Phase 5).
- [ ] Respondent touch targets of at least 44 × 44 px, with sizes in `rem` so the user's font size is respected (Phase 5).
- [ ] Charts with table views (Phase 8).
- [ ] Automated axe checks in Playwright, a manual keyboard pass, and screen-reader smoke tests with NVDA on Windows and TalkBack on Android (Phase 9).
