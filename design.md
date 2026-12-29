# Design: Scent Syntax

The locked system. Every Hallmark run reads this first and pages share it. Change it on purpose; the file is the rule.

## System
- Genre: editorial
- Shape of the first page: app screen
- Theme: brand (Scent Syntax: cream paper, charcoal ink, rose accent from the logo)
- Axes: light/grotesk-sans/chromatic-rose · posture: restrained

## Tokens
`app/tokens.css` is the source of truth. The roles:
```css
:root {
  --color-paper: oklch(97.5% 0.008 75);  --color-paper-2: oklch(94.5% 0.012 70);  --color-paper-3: oklch(90.5% 0.014 65);
  --color-ink: oklch(22% 0.015 255);  --color-ink-2: oklch(33% 0.015 255);  --color-muted: oklch(46% 0.015 40);  --color-rule: oklch(86% 0.012 65);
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
