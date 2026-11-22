import { defineConfig, presetWind4 } from 'unocss'

// Design tokens live in apps/client/src/styles/tokens.css as CSS variables so both
// themes resolve at runtime — utilities reference the vars, never literals.
// Theme keys follow Tailwind v4 namespaces (font/text/radius/shadow/tracking/
// container). Do not use arbitrary values (text-[15px]) for design-controlled
// sizes; add a theme entry here and in docs/DESIGN.md instead.
export default defineConfig({
  presets: [presetWind4()],
  // Shared multi-utility patterns. Shortcuts sit in a lower layer than plain
  // utilities, so call-site classes (sizes, margins, colors) override them.
  shortcuts: {
    // Pill action used by header sign-in/out and file-browser state notes.
    // The bordered variant adds `border border-solid border-hairline`.
    'pill-button':
      'inline-flex h-9 items-center rounded-pill bg-surface px-4.5 py-1.75 text-note font-semibold text-ink transition-shadow duration-150 ease-out hover:shadow-card',
    // Dialog/panel buttons — height and padding stay at the call site.
    'btn-primary':
      'rounded-pill bg-ink text-note font-semibold text-surface disabled:cursor-default disabled:opacity-60',
    'btn-ghost':
      'rounded-pill border border-solid border-hairline bg-surface text-note font-semibold text-ink',
    'btn-create':
      'inline-flex h-9 items-center gap-1.75 rounded-pill bg-ink px-4 text-note font-semibold text-surface',
    'btn-outline':
      'inline-flex h-9 items-center gap-1.75 rounded-pill border border-solid border-hairline bg-surface px-3.5 text-note font-semibold text-ink transition duration-150 ease-out enabled:hover:shadow-card disabled:cursor-default disabled:opacity-45',
    // Round bordered icon trigger (IconButton, row action menus, language).
    'icon-pill':
      'inline-flex items-center justify-center rounded-pill border border-solid border-hairline bg-surface text-muted transition duration-150 ease-out enabled:hover:text-ink enabled:hover:shadow-card disabled:cursor-default disabled:opacity-45',
    // Reka dropdown content + items.
    'menu-panel':
      'z-90 min-w-40 rounded-card border border-solid border-hairline bg-surface p-1.5 shadow-card',
    'menu-item':
      'flex cursor-default items-center gap-2 rounded-inline px-2.5 py-2 text-note text-ink outline-none select-none data-[highlighted]:bg-surface-hover',
    // Form controls.
    'field-input':
      'h-9.5 w-full rounded-well border border-solid border-hairline bg-surface px-3 text-ink',
    'field-error': 'mt-1.25 block text-helper font-semibold text-danger',
  },
  theme: {
    colors: {
      bg: 'var(--bg)',
      surface: 'var(--surface)',
      'surface-hover': 'var(--surface-hover)',
      ink: 'var(--text)',
      'ink-soft': 'var(--text-2)',
      muted: 'var(--muted)',
      hairline: 'var(--border)',
      'code-bg': 'var(--code-bg)',
      accent: 'var(--accent)',
      'accent-soft': 'var(--accent-soft)',
      dot: 'var(--dot)',
      'file-icon': 'var(--file-icon)',
      danger: 'var(--danger)',
      success: 'var(--success)',
      'syn-tag': 'var(--syn-tag)',
      'syn-attr': 'var(--syn-attr)',
      'syn-string': 'var(--syn-string)',
      'syn-punct': 'var(--syn-punct)',
      'syn-text': 'var(--syn-text)',
      scrim: 'var(--scrim)',
      'scrim-sheet': 'var(--scrim-sheet)',
      'track-off': 'var(--track-off)',
    },
    font: {
      sans: '"Open Sans Variable", "Open Sans", system-ui, sans-serif',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    },
    text: {
      'logo-glyph': { fontSize: 'var(--text-size-logo-glyph)' },
      'logo-glyph-compact': { fontSize: 'var(--text-size-logo-glyph-compact)' },
      display: { fontSize: 'var(--text-size-display)' },
      title: { fontSize: 'var(--text-size-title)' },
      heading: { fontSize: 'var(--text-size-heading)' },
      body: { fontSize: 'var(--text-size-body)', lineHeight: '1.5' },
      row: { fontSize: 'var(--text-size-row)' },
      note: { fontSize: 'var(--text-size-note)' },
      detail: { fontSize: 'var(--text-size-detail)' },
      label: { fontSize: 'var(--text-size-label)' },
      helper: { fontSize: 'var(--text-size-helper)' },
      code: { fontSize: 'var(--text-size-code)', lineHeight: '1.7' },
    },
    // Literal values — Wind4 publishes each key as a `--radius-*` var in its
    // generated :root block (tree-shaken by usage; all steps are used), so
    // scoped CSS consumes var(--radius-well) with no duplicate table.
    // Wrapping these in var(--radius-*) would self-reference and collapse.
    radius: {
      pill: '999px',
      card: '14px',
      box: '12px',
      well: '10px',
      field: '8px',
      inline: '6px',
    },
    shadow: {
      card: 'var(--shadow)',
      sheet: 'var(--sheet-shadow)',
      knob: 'var(--knob-shadow)',
    },
    tracking: {
      masthead: '-0.01em',
    },
    leading: {
      title: '1.4',
      message: '1.55',
    },
    container: {
      page: '1180px',
      prose: '60ch',
    },
  },
})
