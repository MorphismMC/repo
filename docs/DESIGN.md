---
name: haven
description: Reposilite 3 browser UI for a serverless Maven repository — grey ground, white pill rows, violet-lit code wells.
colors:
  accent: '#7c3aed'
  accent-soft: '#f3e8ff'
  file-icon: '#a78bfa'
  syn-tag: '#7c3aed'
  syn-attr: '#6d28d9'
  syn-string: '#9333ea'
  syn-punct: '#8b5cf6'
  bg: '#f3f4f6'
  surface: '#ffffff'
  surface-hover: '#f9fafb'
  text: '#111827'
  text-2: '#374151'
  muted: '#6b7280'
  border: '#e5e7eb'
  code-bg: '#f3f4f6'
  dot: '#4b5563'
  danger: '#dc2626'
  scrim: 'rgb(0 0 0 / 0.4)'
  scrim-sheet: 'rgb(0 0 0 / 0.3)'
typography:
  logo-glyph:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '48px'
    fontWeight: 700
  logo-glyph-compact:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '36px'
    fontWeight: 700
  display:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '22px'
    fontWeight: 500
    letterSpacing: '-0.01em'
  title:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '18px'
    fontWeight: 600
  heading:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '16px'
    fontWeight: 700
  body:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '16px'
    fontWeight: 400
    lineHeight: 1.5
  row:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '15px'
    fontWeight: 600
  note:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '14px'
    fontWeight: 400
  helper:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '12.5px'
    fontWeight: 600
  label:
    fontFamily: 'Open Sans Variable, Open Sans, system-ui, sans-serif'
    fontSize: '13px'
    fontWeight: 600
  code:
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    fontSize: '13.5px'
    lineHeight: 1.7
rounded:
  pill: '999px'
  card: '14px'
  box: '12px'
  well: '10px'
  field: '8px'
  inline: '6px'
spacing:
  page-gutter: '32px'
  column-gap: '40px'
  card-padding: '24px'
  row-padding-x: '24px'
components:
  button-primary:
    backgroundColor: '{colors.text}'
    textColor: '{colors.surface}'
    rounded: '{rounded.pill}'
    padding: '0 18px'
    height: '38px'
  button-ghost:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.pill}'
    padding: '0 18px'
    height: '38px'
  button-danger:
    backgroundColor: '{colors.danger}'
    textColor: '{colors.surface}'
    rounded: '{rounded.pill}'
    padding: '0 18px'
    height: '38px'
  icon-button:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.muted}'
    rounded: '{rounded.pill}'
    size: '32px'
  chip:
    backgroundColor: '{colors.surface-hover}'
    textColor: '{colors.text-2}'
    rounded: '{rounded.pill}'
    padding: '2px 10px'
  input:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.well}'
    height: '38px'
    padding: '0 12px'
  file-row:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.pill}'
    height: '44px'
    padding: '0 24px'
  details-card:
    backgroundColor: '{colors.surface}'
    rounded: '{rounded.card}'
    padding: '24px'
  code-well:
    backgroundColor: '{colors.code-bg}'
    rounded: '{rounded.well}'
    padding: '16px 18px'
---

# Design System: haven

## Overview

**Creative North Star: "The Category Standard"**

haven's browser UI is the Reposilite 3 interface played straight at full craft — the user locked the category standard over an original world, so the system's identity is fidelity, not novelty. A visitor who knows Reposilite should feel at home instantly: grey-100 ground, white surfaces, white pill rows, a white details card with a soft large shadow, and a grey code well lit in violet. haven's own contribution is correctness — snippets that compile when pasted, honest auth states — and none of that changes the look.

The system is quiet and dense-by-default: one accent hue rationed to syntax and interactive hints, ink-on-paper primary actions, hairline separators instead of borders-as-decoration, and Open Sans for every word of UI text with the system mono stack reserved for code, secrets, and route paths. Light and dark are equal citizens via a single `[data-theme]` token flip; dark is a black ground with neutral grey cards (`#17171C`) and a stepped code well (`#24242C`), not an inverted afterthought.

**Key Characteristics:**

- Grey-100 (`#F3F4F6`) ground with white surfaces; the code well shares the ground color so code sits _in_ the page, not on a card.
- Violet (`#7C3AED` family) appears only on syntax, focus rings, switch on-state, compact-row hover, and the add-route link — never on buttons or headings.
- Primary actions are ink pills (near-black background, white text), not accent-colored.
- Full-pill geometry for anything row-like or clickable; 12–14px radii for containment surfaces.
- Shadows are soft and large, reserved for resting cards/dialogs and hover response on rows and buttons.
- Open Sans Variable throughout; system mono stack for code, secrets, and route paths.

## Colors

A neutral-dominant palette: warm-cool grey ground, white surfaces, near-black text, and a single violet accent spent sparingly. Every purple in the system is a syntax or interaction color.

### Primary

- **Accent Violet** (`#7C3AED`): focus rings (`outline: 2px solid`), checkbox/radio `accent-color`, the toggle switch's on-state, the compact-row hover tint's partner, and the "Add route" link. It never fills a button or a heading.
- **Accent Soft** (`#F3E8FF`): the compact list's row-hover background — the only large violet-tinted surface.
- **File Glyph Violet** (`#A78BFA`): the small file icon inside card-mode rows; directories use a neutral dot instead.

### Secondary

None — the system runs on one accent.

### Tertiary

The syntax ramp is effectively a tertiary set, all violet-family and used only inside code wells:

- **Syntax Tag** (`#7C3AED`): XML/Maven tag names.
- **Syntax Attribute** (`#6D28D9`): attribute names and keys.
- **Syntax String** (`#9333EA`): quoted string literals.
- **Syntax Punctuation** (`#8B5CF6`): brackets, operators, sigils.

### Neutral

- **Ground** (`#F3F4F6`): page background _and_ the code-well fill — code wells are deliberately the same grey as the ground.
- **Surface** (`#FFFFFF`): cards, dialogs, pill rows, buttons, inputs — every raised or interactive plane.
- **Surface Hover** (`#F9FAFB`): chips and permission pills.
- **Ink** (`#111827`): primary text _and_ the fill of primary buttons and toasts — the system's "black" is this grey-900, never pure `#000` in light mode.
- **Ink Soft** (`#374151`): secondary text, state-note bodies.
- **Muted** (`#6B7280`): labels, sizes, dates, inactive tabs, icon-button glyphs.
- **Hairline** (`#E5E7EB`): all borders and separators — 1px, always a divider, never a decorative frame.
- **Directory Dot** (`#4B5563`): the 6px dot marking directories in card-mode rows.

### Status

- **Danger** (`#DC2626`): form errors, expired-token dates, the danger confirm button, error toasts.

### Dark theme

`[data-theme='dark']` flips the same tokens onto a neutral (blue-free) grey ramp: ground to true black `#000000`, surface `#17171C`, hover/chip surfaces `#1E1E24`, code well `#24242C`, hairlines `#2B2B33` — four visible layers above black rather than gray-900/gray-800 collapsed into one. Accent lifts to `#A78BFA` for contrast, syntax shifts to the `#C4B5FD`–`#D8B4FE` range, danger to `#F87171`. Shadows deepen (`0 8px 30px rgb(0 0 0 / 0.6)`).

### Named Rules

**The Purple Ration Rule.** Violet is spent only on syntax highlighting, focus rings, the switch on-state, compact-row hover, and the add-route link. Its rarity is the point — a screen should read grey-and-ink first, violet second.

**The Inverted Primary Rule.** Primary actions are ink pills (`--text` background, `--surface` text), never accent-filled. The accent does not get to be a button color.

**The Same-Grey Well Rule.** The code well uses `--code-bg`, which equals `--bg`. Code sits in the page's own grey, not on a raised card — the well is a recess, not a surface.

## Typography

**Display/Body Font:** Open Sans Variable (with Open Sans, system-ui, -apple-system, sans-serif fallbacks), self-hosted via `@fontsource-variable/open-sans` and imported once in `main.ts`.
**Label/Mono Font:** the system mono stack — `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` — for code wells, secrets, route paths, and the secret-reveal field.

**Character:** one humanist sans carries all UI text at weights 400/500/600/700; a quiet system mono is the only second voice, reserved for anything a build tool would read.

### Hierarchy

- **Logo Glyph** (700, 56px; 40px below 640px): the site initial inside the circular hero logo.
- **Masthead** (500, 22px, letter-spacing -0.01em): the site title in the header, doubling as the home link; the hero's "Powered by" line runs the same 500 at 15px — a clean 3:2 step down the scale.
- **Title** (600, 18px): dialog titles, card headings, the tokens panel title.
- **Heading** (700, 16px): the "Index of /path" title and details-card title.
- **Body** (400, 16px, line-height 1.5): prose, notes, empty states.
- **Row Label** (600, 15px): file and directory names in pill rows; page tabs share the size; confirm-dialog messages run at this size in 400.
- **Note** (400, 14px): state notes, the signed-in pill, toast body — body text at a quieter size.
- **Label** (600, 13px): form field labels; helper text runs 12.5–13px muted.
- **Helper** (600, 12.5px): table headers, permission chips, mobile cell labels, hash pills, the `(you)` suffix.
- **Code** (mono, 13.5px, line-height 1.7): snippet wells; secrets and route paths use the same stack at 13px.

### Named Rules

**The One Family Rule.** Open Sans is the only UI typeface. A second sans or a display face does not exist in this system; the mono stack is the sole exception and only inside code contexts.

## Layout

Everything lives in a centered column: `max-width: 1180px` with 32px side gutters (`--page-gutter`), shared by the header inner, hero, tabs strip, and page body. The header is a flat 72px band with a hairline bottom border — it is _not_ sticky and scrolls away with the page. Below it, the hero pairs a 128px circular logo (96px under 640px) with "Powered by {title}", an optional homepage link, and description.

A full-width hairline carries the page tabs (Overview, Tokens when permitted); the active tab gets a 2px ink underline. The body is two equal columns with a 40px gap (`--column-gap`): file browser left, details card right. Below 768px it collapses to one column where the details card precedes the browser (DOM order is card-first; desktop reorders via `order`). The details card is `position: sticky; top: 24px` only at ≥768px.

The spacing rhythm is compact and consistent: 6px between pill rows, 24px card padding, 20px inside the compact box, 40px top page padding (28px under 640px) with a 72px bottom allowance for toasts; the hero sits close to the header (20px above the logo) and 40px sits between the logo and the tabs strip — the asymmetric rhythm grounds the lockup on the hairline, so spacing grows from header to content instead of floating the hero. Breakpoints in use: 560px (header pill name collapses to visually-hidden), 640px (hero logo shrinks), 768px (two-column layout, sticky card, tokens table goes stacked, snippet tabs become a 2×2 grid).

## Elevation & Depth

Depth is ambient and soft: one shadow token does all the work. `--shadow` (`0 8px 30px rgb(0 0 0 / 0.08)`, deepening to `/ 0.6` in dark) is a large, diffuse lift. Resting elevation belongs to cards, dialogs, the tokens panel, toasts, and the details card; interactive rows and icon buttons earn the same shadow only on hover. The bottom sheet gets a stronger upward variant, `--sheet-shadow` (`0 -8px 40px rgb(0 0 0 / 0.12)`). Hairline borders stay flat separators — they never pretend to be shadows.

### Shadow Vocabulary

- **Ambient card** (`box-shadow: var(--shadow)`): resting state of the details card, dialogs, tokens panel, toast, and hover state of pill rows, pill buttons, and icon buttons.
- **Sheet** (`box-shadow: var(--sheet-shadow)`): the adjustments bottom sheet only — upward-cast so it reads as rising from the viewport edge.
- **Knob** (`box-shadow: 0 1px 3px rgb(0 0 0 / 0.25)`): the toggle switch's sliding knob — the one small structural shadow in the system.

### Named Rules

**The Hover-Lift Rule.** Rows, pills, and icon buttons are flat at rest and lift on hover; cards and dialogs carry the shadow permanently. Elevation answers state, it doesn't decorate.

## Shapes

The form language is pill-first: anything that is a row, chip, button, logo, switch track, or toast is a full `999px` radius. Containment surfaces step down through `14px` (details card, dialogs, tokens panel) to `12px` (compact box, state notes) to `10px` (code well, text inputs) to `8px` (route-path input) — radius shrinks as the element gets more utilitarian. The only non-pill geometry is the 128px circular logo and the 6px hover radius inside compact rows. Borders are uniformly 1px `--border` hairlines.

## Components

### Buttons

- **Shape:** full pill (`999px`), 38px tall, 14px/600 label.
- **Primary:** ink fill — `background: var(--text)`, `color: var(--surface)` (Sign in submit, Create token, Done, Create token header button).
- **Ghost:** white fill, 1px `--border`, `--text` label (Cancel, header Sign in pill, Go up, Retry, Sign in on 401).
- **Danger:** `--danger` fill with `--surface` text, used only for destructive confirms (Revoke token).
- **Hover / Focus:** ghost and icon buttons pick up `var(--shadow)` on hover; focus is a 2px `--accent` outline offset 2px everywhere.

### Icon Buttons

- **Style:** 32px circle (`sm`, the default — view toggle, adjustments, copy, row actions) or 36px (`md`, the header theme toggle); white fill, hairline border, `--muted` glyph that darkens to `--text` on hover with the ambient shadow. Every icon-only button carries an `aria-label` (rendered as `title` too).

### Chips

- **Style:** `999px` radius, `--surface-hover` fill, 1px `--border`, `--text-2` 12.5px text — used for token type (`persistent`/`temporal`) and `token:*` permission pills. `None` renders as plain muted text, not a chip.

### Cards / Containers

- **Details card:** `14px` radius, white surface, `var(--shadow)` at rest, 24px padding, sticky on desktop; holds the snippet tabs and code well.
- **Repositories panel:** the same card + hairline-row grammar as the tokens panel — head (title + count + create button) above `border-bottom` rows. Each row is a name link to the repo's browse path (`/{name}`) plus a visibility pill (`Globe`/`Lock` icon + label), a muted `Created {date}` meta, and a `···` menu: a single visibility toggle item (Make private/public, icon mirrors the target state) above a separator and a danger Delete below — deleting purges all artifacts, so it always goes through the confirm dialog. The create dialog is a name field (Maven-safe lowercase names) plus a public/private radio pair, each option carrying a one-line consequence hint.

- **Tokens panel:** the Stripe/GitHub credential-list pattern — one `14px` white card owns the head (title + count, semantic sort dropdown, ghost "Purge expired (n)" when stale rows exist, primary create button) and a hairline-separated row list (`border-bottom` on each row, not per-row cards). Each compact row carries a name block on the left — name + `(you)` + `已过期` danger chip, then a muted meta line (`{description} · Created {date} · Used {rel}|Never used` in nowrap segments), then grant scope as plain mono text items joined by `·` separators (no chip chrome) — with a right-aligned expiry block (`Intl.RelativeTimeFormat` phrasing over a muted absolute date, expired in `--danger`, `Never` for persistent) and a `···` dropdown menu (edit/rotate/extend/duplicate above a separator, revoke in `--danger` below). Sorting is a semantic preset dropdown (name A–Z / newest / oldest / expiring soonest), not column headers. Under 640px rows wrap to two lines: content full-width on top, expiry + menu on a bottom line. Loading renders row-shaped skeletons inside the card; the empty state pairs a `KeyRound` glyph with a hint and a create CTA.
- **Panel head (AdminPanel):** title + count on the left, then the secondary tools (sort, purge, audit filter), then the primary create pill, on one line from 640px up. Below that the head stacks: title, primary action, tools row — the page never scrolls sideways at 390px. Rows in the token and repository lists are two-column grids (content | `···` menu) so the menu stays pinned top-right; on phones the token expiry folds under the meta line with an `Expires` label. Audit rows share one column grid on desktop (subgrid) so time, actor, action and target line up down the log, and become two lines on phones.
- **Segmented control:** a Reka `RadioGroup` styled as a ground-grey pill track with the checked segment lifted as a white pill (`--shadow`, no accent). Used for the token type (with a one-line consequence hint beneath) and the audit event filter (All / Tokens / Repos / Artifacts; counts follow the filter). Full-width with equal segments on phones.
- **Compact box / state notes:** `12px` radius white boxes — the compact directory list and every empty/error/401/403/404 note share this container.
- **Browser rows & inline delete:** the pill owns the whole `<li>` — the link inside it is a transparent flex-1 strip, so a trailing `Trash2` affordance can sit inside the same white row (28px ghost icon, `muted → danger` on hover, `mr-8px`). It renders only when the signed-in token's `delete` route grant covers the row prefix, and never at the repository root (repo deletion lives in the admin panel). File deletes go through the shared confirm dialog; directory deletes warn "and everything under it" — a Maven un-release.
- **My-token dialog:** the header's signed-in pill is a button opening a `sm` dialog — a label/value grid (name, type, created, last-used relative time, expiry, mono permissions + routes) with a ghost "Rotate secret" action that self-serves `POST /api/me/rotate` (no admin permission needed) and hands the new secret to the existing reveal dialog.

### Inputs / Fields

- **Style:** 38–40px tall, white fill, 1px `--border`, `10px` radius (secret-reveal field uses the `--code-bg` grey instead), 14px text.
- **Focus:** the global `:focus-visible` 2px violet outline — inputs do not grow their own focus ring.
- **Error:** `--danger` border (`.invalid`) plus a 12.5px `--danger` message under the field.

### Navigation

- **Header:** site title (22px/500) links home; right side holds the signed-in pill (key icon + token name, visually-hidden name under 560px but still in the a11y tree) or a ghost Sign in pill, plus the round theme IconButton.
- **Page tabs:** hairline-separated strip; active tab gets a 2px `--text` underline. On mobile the snippet tabs reflow to a 2×2 grid, each cell keeping its own bottom-border track.
- **Index title:** "Index of" followed by every path segment as a link, `<wbr>` after each slash so lines break at separators, and the last segment plus parent icon wrapped in a `nowrap` span so the icon never orphans.

### File Rows (signature component)

- **Card mode (default):** white `999px` pill rows, min-height 44px, 24px horizontal padding, 6px gaps. Directories get a 6px `--dot` glyph; files get the violet `File` lucide icon and a right-aligned tabular size. Private repositories show a `Lock` glyph after the name.
- **Compact mode:** a `12px` white box with a real `<ul>` disc list — `display: list-item` rows at 30px, violet-tinted hover.
- **States:** five skeleton pill rows while loading (after a 150ms delay), then ready / empty / 404 / 401-private / 403 / error notes, each inside the shared `12px` white box.

### Code Well & Snippet Tabs

- **Code well:** `--code-bg` grey, `10px` radius, 16px/18px padding, `13.5px` mono at 1.7 line-height, horizontal scroll for long lines. Tokens are pre-classified spans (`tag`/`attr`/`string`/`punct`/`text`) colored by the syntax ramp — no client-side highlighting pass.
- **Snippet tabs:** Maven | Gradle Kotlin | Gradle Groovy | SBT as underline tabs inside the details card; selection persists to `localStorage`. Artifact coordinates and private-repo credential hints render as muted text under the well.

### Dialogs, Sheet & Toast

- **Dialogs:** Reka `Dialog*` primitives (portaled `div[role=dialog]`, `AppDialog` wraps them) centered, `14px` radius, white surface, `var(--shadow)`, max 420px (`sm`) or 640px (`lg`); forms scroll internally with a sticky action footer.
- **Form aids:** `FormField` takes an optional one-line `hint` under its label (token routes explain prefixes and `*`; an empty route list says the token cannot touch any artifacts). The repository form previews the Maven URL (`{origin}/{name}/`) in mono once the name is valid — the URL is the interface. Deleting a repository uses the confirm dialog's typed confirmation: the danger button stays disabled until the repository name is typed, because the delete purges every artifact.
- **Adjustments sheet:** bottom-anchored (`bottom: 16px`), `14px` top radius feel via full rounding, `--sheet-shadow`, slides up 200ms; holds the newest-first and show-hash toggles.
- **Toast:** Reka `Toast*` in `ToastRegion` fed by the toast store — bottom-center pill, ink fill with `--bg` text (inverted in dark), `--danger` fill for errors, 3s auto-dismiss, swipe-down to dismiss.

## Do's and Don'ts

### Do:

- **Do** take every color, radius, and shadow from the `var(--*)` tokens — colors and shadows are authored in `styles/tokens.css` (both themes wired through `[data-theme='dark']`), while radii come from the `radius` theme in `uno.config.ts`, which Wind4 publishes as `--radius-*` vars.
- **Do** keep primary actions as ink pills (`--text` on `--surface`) and reserve `--accent` for syntax, focus, switches, and compact-row hover.
- **Do** give icon-only buttons an `aria-label` (IconButton also shows it as a Reka tooltip) and keep touch targets ≥44px on rows.
- **Do** break long index paths at slashes (`<wbr>` after each `/`) and keep the parent icon glued to the last segment.
- **Do** render the code well in the system mono stack with the four syntax colors — never a second syntax theme.
- **Do** prefer UnoCSS utilities that resolve to `uno.config.ts` theme entries (`text-row`, `rounded-pill`, `bg-surface`, `hover:shadow-card`, `max-w-page`) for plain layout, spacing, and token values — they all expand to `var(--*)`, so both themes work with no `dark:` variant. Scoped CSS keeps complex selectors (Reka `[data-state]`, pseudo-elements, media queries, keyframes) and component-specific values.
- **Do** show secrets exactly once, in the reveal dialog after create/rotate; never persist or re-display them.

### Don't:

- **Don't** fill buttons, headings, or large surfaces with the accent violet — the Purple Ration Rule exists because the reference never does.
- **Don't** introduce a second typeface, a display face, or emoji/glyph icons — Lucide (`@lucide/vue`) is the only icon source.
- **Don't** make the header sticky or cover the sticky details card; the header scrolls away like the reference.
- **Don't** use borders as elevation — hairlines are 1px separators; depth comes only from the two shadow tokens.
- **Don't** hide the signed-in token name with `display: none` on mobile — clip it visually but keep it in the accessibility tree.
- **Don't** invent empty-state copy per surface — the file browser routes all three cases through `browser.emptyRepos`/`emptyRepo`/`onlyHashes`.
- **Don't** use arbitrary UnoCSS values (`text-[15px]`, `bg-[#fff]`, `rounded-[7px]`) for design-controlled sizes, colors, or radii — add a theme entry to `uno.config.ts` instead, so every utility stays on the documented ramp.
