# Data Model: UI Beautification

**Feature**: 001-ui-beautification-antislop
**Date**: 2026-11-05

## Entities

### Dashboard Layout

| Component | Description | State Transitions | Validation |
|-----------|-------------|-------------------|------------|
| Welcome Bar | Personalized greeting with menu toggle | Default → Expanded | N/A |
| Stats Grid | 4-column summary cards | Hover state | N/A |
| Charts Grid | Chart cards with data visualization | Loading → Loaded | N/A |
| Data Table | Analytics data display | Sortable headers | N/A |

### Authentication Forms

| Component | Fields | Validation Rules | State Transitions |
|-----------|--------|------------------|-------------------|
| Login Form | email, password, remember toggle | email format, non-empty | Empty → Invalid → Valid |
| Register Form | nama, email, password, sektor, lokasi | required, email format, min 8 chars | Multiple states per field |

### Navigation

| Component | Items | State Transitions | Accessibility |
|-----------|-------|-------------------|---------------|
| Sidebar | Dashboard, Analisis, Data, Bantuan | Collapsed/Expanded | aria-expanded, focus-visible |
| Topbar | Search, Notifications, Avatar | Dropdown open/closed | keyboard navigation |

## CSS Class Registry

### Core Elements

| Class | Purpose | CSS Properties | Notes |
|-------|---------|----------------|-------|
| `.card` | Containment containers | bg, border, shadow, radius | Base component |
| `.btn-primary` | Primary actions | gradient bg, white text | Uses `--primary` var |
| `.btn-secondary` | Secondary actions | white bg, gray text | Outline style |
| `.nav-item` | Navigation links | padding, gap, transition | `.active` modifier |

### Color Variables (preserving brand)

```css
:root {
  --primary: #1a56db;        /* Main brand blue */
  --primary-dark: #1e3a8a;   /* Darker brand blue */
  --primary-light: #ede9fe;  /* Light tint */
}
```

### Layout Variables

```css
:root {
  --sidebar-w: 220px;
  --topbar-h: 56px;
  --radius: 12px;
  --shadow: 0 1px 3px rgba(0,0,0,0.08);
}
```

## Accessibility Requirements

| Component | Requirement | Implementation |
|-----------|-------------|----------------|
| Color contrast | WCAG AA 4.5:1 | Verified for brand colors |
| Focus states | Visible keyboard focus | `:focus-visible` outlines |
| Button size | Min 44px touch target | Padding ensures size |
| Form labels | Proper labeling | `<label>` associated with inputs |

## No Database Changes

This feature is CSS-only - no MySQL schema modifications required.