# Design: Scent Syntax

The locked system. Every Hallmark run reads this first and pages share it. Change it on purpose; the file is the rule.

## System
- Genre: editorial
- Shape of the first page: app screen
- Theme: brand (Scent Syntax: cool grey ground, charcoal text, rose buttons unchanged)
- Axes: light/grotesk-sans/chromatic-rose · posture: restrained

## Tokens
`app/tokens.css` is the source of truth. The roles:
```css
:root {
  --color-paper: oklch(96.7% 0.003 265);  --color-paper-2: oklch(93.6% 0.005 258);  --color-paper-3: oklch(91.2% 0.006 255);
  --color-ink: oklch(24.1% 0.012 248);  --color-ink-2: oklch(34.5% 0.012 248);  --color-muted: oklch(45.5% 0.012 248);  --color-rule: oklch(88.1% 0.006 255);
  --color-accent: oklch(47% 0.11 8);  --color-accent-ink: oklch(98.5% 0.006 20);  --color-focus: oklch(50% 0.18 8);
  --font-display: "Figtree", ui-sans-serif, system-ui, sans-serif;  --font-body: "Figtree", ui-sans-serif, system-ui, sans-serif;  --font-outlier: var(--font-body);
  --radius-card: 8px;  --radius-pill: 999px;  --rule-hair: 1px;  --shadow-card: none;
}
```
The spacing scale, the type scale, the easings and the durations are the scaffold's and live in `app/tokens.css`.

## Controls
- Primary: accent fill, accent-deep on hover · 6px · 40px (44px below 1024px)
- Secondary: rule-2 outline on paper · same radius and height
- Fields: muted outline on field · same radius and height
- Filters: outlined chips, ink fill when selected

## Layout
- Shell: fixed sidebar on desktop, drawer and bottom bar below.
- Pages: left-aligned header, then one toolbar, then tables or ruled rows.
- Figures: tabular numbers; one lead figure per screen, the rest in a ledger or a stat row.
- Panels: paper-2 without shadow; never a panel inside a panel.
- Logo: `public/images/logo-circle-clean.png`, cropped to the mark in the chrome and shown whole on sign-in.

## Motion
- Character: brisk; no page reveals; under reduced motion everything ends at once.

## Exports
`app/tokens.css` in this project, exposed to Tailwind 4 through `@theme static`. DTCG or shadcn blocks are added here on request, per `export-formats.md`.
