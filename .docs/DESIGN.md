---
name: Warm Editorial Metric
colors:
  surface: '#faf8ff'
  surface-dim: '#d2d9f4'
  surface-bright: '#faf8ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f3ff'
  surface-container: '#eaedff'
  surface-container-high: '#e2e7ff'
  surface-container-highest: '#dae2fd'
  on-surface: '#131b2e'
  on-surface-variant: '#46464c'
  inverse-surface: '#283044'
  inverse-on-surface: '#eef0ff'
  outline: '#76767d'
  outline-variant: '#c6c6cc'
  surface-tint: '#595e6f'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#161b2a'
  on-primary-container: '#7f8395'
  inverse-primary: '#c2c6da'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#00201d'
  on-tertiary-container: '#0c9488'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dee2f6'
  primary-fixed-dim: '#c2c6da'
  on-primary-fixed: '#161b2a'
  on-primary-fixed-variant: '#424657'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#89f5e7'
  tertiary-fixed-dim: '#6bd8cb'
  on-tertiary-fixed: '#00201d'
  on-tertiary-fixed-variant: '#005049'
  background: '#faf8ff'
  on-background: '#131b2e'
  surface-variant: '#dae2fd'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 30px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 26px
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 26px
  body-bold:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 26px
  label-mono-lg:
    fontFamily: JetBrains Mono
    fontSize: 16px
    fontWeight: '500'
    lineHeight: 24px
  label-mono-md:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-mono-sm:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  caption:
    fontFamily: Plus Jakarta Sans
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-sm: 1rem
  margin: 2rem
  margin-sm: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system embodies the rigor of authoritative economic journalism crossed with the disciplined craftsmanship of modern SaaS tools. Built for high-stakes business analytics and institutional monitoring, the aesthetic intentionally rejects disposable design tropes—there are no ambient purple glows, faux 3D blobs, or low-contrast decorative text.

The emotional signature is steady, credible, and humane:
- **Authoritative & Grounded:** Communicates structural integrity and analytical weight, reminiscent of economic periodicals and audited ledgers.
- **Warm & Legible:** High-contrast pigment-on-paper feel with a slightly softened baseline canvas that reduces visual fatigue for diverse demographics and extended sessions.
- **Editorial Utility:** Data, typography, and crisp structural delineations take primacy over ornamentation. Layouts prioritize scannability, deterministic hierarchy, and immediate comprehension over novelty.

## Colors

The palette is engineered for WCAG AAA accessibility across key reading workflows, maintaining a crisp paper-like atmosphere with purposeful chromatic signifiers:

- **Midnight Ink (`#0A0F1D` / `#0F172A`):** The primary structural and textual color. Anchors typography with the weight of editorial print ink rather than generic charcoal.
- **Porcelain & Crisp Canvas (`#FFFFFF`, `#F8FAFC`, `#F1F5F9`):** Surface layers that form an unpolluted, glare-free background stack. `#FFFFFF` serves as elevated card stock; `#F8FAFC` provides the root canvas.
- **Royal Cobalt (`#2563EB`):** Secondary interactive anchor for primary actions, active navigational states, and high-priority analytical indicators.
- **Vivid Emerald (`#0D9488`):** Tertiary operational indicator signaling positive fiscal trajectory, health, and verified status metrics.
- **Border Slate (`#E2E8F0`):** Precise 1px hairline boundary separating analytical modules without visual noise.

Light mode serves as the primary standard to uphold reading comfort and tactile print familiarity.

## Typography

The type hierarchy prioritizes human optical comfort and numeric scannability:

- **Primary Typeface (Plus Jakarta Sans):** Chosen for its tall x-height, clear apertures, and structural geometric stability. It avoids geometric sterility while maintaining strict editorial clarity across wide age groups.
- **Data & Metric Typeface (JetBrains Mono):** Dedicated to numeric values, IDs, timestamps, balance counters, and tabular financial summaries. Ensures vertically aligned digits across columns and charts.
- **Size Floor:** Body text holds a firm baseline of 16px to guarantee readability under varied ambient lighting and hardware configurations.
- **Tabular Figures:** When rendering numeric content using the primary font, enable CSS feature setting `"tnum"` 1 to prevent figure-width jittering during updates.

## Layout & Spacing

The layout is built upon an architectural 12-column grid system paired with strict 8pt rhythm multiples:

- **Desktop (1280px+):** 12 columns, 1.5rem (`24px`) gutters, centered container capped at `1440px` with minimum `2rem` outer margins. Bento grids resolve symmetrically into 3, 4, 6, or 12-column segments.
- **Tablet (768px - 1279px):** 8 columns, 1rem (`16px`) gutters, 1.5rem outer canvas margins. Multi-metric bento rows collapse to binary pairs.
- **Mobile (Below 768px):** 4 columns, 1rem (`16px`) gutters, 1rem (`16px`) margins. Cards, metrics, and actionable tools reflow vertically into single-column modules.
- **Density Guidelines:** Component interiors enforce minimum `space-md` (`16px`) padding to eliminate cramped visuals and support immediate thumb target acquisition.

## Elevation & Depth

Depth is established through tactile edge definition and subtle physical grounding, avoiding synthetic atmospheric gradients:

- **Structural Outlines:** Every container, card, and modular surface utilizes a uniform `1px solid #E2E8F0` border. Separations rely on line sharpness rather than heavy drop-shadows.
- **Tactile Base Shadow:** Surface containers carry an offset shadow simulating low-angle desk lighting: `0 1px 3px 0 rgba(10, 15, 29, 0.05), 0 1px 2px -1px rgba(10, 15, 29, 0.05)`.
- **Interactive Lift (Hover):** Interactive modules elevate subtly: `0 4px 6px -1px rgba(10, 15, 29, 0.07), 0 2px 4px -2px rgba(10, 15, 29, 0.05)`, accompanied by a border state transition to `#CBD5E1`.
- **Modals & Overlays:** Backdrop uses a solid `#0A0F1D` scrim at 40% opacity with no blur filter. The modal card uses `0 20px 25px -5px rgba(10, 15, 29, 0.1), 0 8px 10px -6px rgba(10, 15, 29, 0.08)`.

## Shapes

The geometric visual language balances architectural precision with approachable software ergonomics:

- **Standard Containers & Cards:** Set to `0.5rem` (`8px`) corner radius. Provides clean modularity for complex analytics dashboards without appearing clinical or rigid.
- **Inner Interactive Elements:** Buttons, inputs, and chips share the consistent `0.5rem` (`8px`) radius to maintain structural rhythm when nested within cards.
- **Large Bento Panels & Modals (`rounded-lg`):** Scaled to `1rem` (`16px`) to soften large canvas partitions while preserving crisp corner definition.

## Components

### Buttons
- **Touch Target:** Mandatory minimum height of `48px` (`h-12`) with `1.25rem` horizontal padding.
- **Primary:** Background `#0A0F1D`, foreground `#FFFFFF`, font weight 600. Active state scales subtly down (`scale-[0.99]`).
- **Secondary:** Background `#FFFFFF`, border `1px solid #E2E8F0`, foreground `#0F172A`. Hover state applies background `#F8FAFC` and border `#CBD5E1`.
- **Accent Action:** Background `#2563EB`, foreground `#FFFFFF`. Reserved for conversion actions and active data workflows.

### Cards & Bento Modules
- **Frame:** Solid white background (`#FFFFFF`), `1px solid #E2E8F0`, base tactile shadow.
- **Content Distribution:** Clear sectional hierarchy: metric label in `caption` with muted tone, KPI numbers in `display-lg` or `headline-xl` (tabular numerals), and contextual delta badges positioned top-right.

### Chips & Health Indicators
- **Dimensions:** Fixed height of `28px` to `32px`, `0.5rem` radius, padding `0.25rem 0.75rem`.
- **Status (Positive/Health):** Background `#F0FDFA`, border `1px solid #CCFBF1`, text `#0D9488` in `label-mono-sm`.
- **Status (Neutral):** Background `#F8FAFC`, border `1px solid #E2E8F0`, text `#475569`.

### Input Fields
- **Dimensions:** Minimum height of `48px`, `0.75rem 1rem` padding, font size `16px` to eliminate mobile auto-zoom.
- **States:** Default border `1px solid #E2E8F0`, background `#FFFFFF`. Focus state applies border `2px solid #2563EB` with no fuzzy outer halos.

### Checkboxes & Radios
- **Target Envelope:** Minimum tap wrapper area of `44px x 44px`. Visual glyph size of `20px x 20px` with `4px` radius for checkboxes.
- **Selected State:** Fill `#0A0F1D` with crisp `#FFFFFF` checkmark icon.

### Data Tables
- **Header:** Background `#F8FAFC`, border bottom `1px solid #E2E8F0`, typography `label-mono-sm` in uppercase tracking.
- **Row:** Height minimum `52px`, vertical text alignment centered, numeric columns right-aligned using tabular monospace typography.