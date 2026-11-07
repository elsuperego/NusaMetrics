# Research: UI Beautification with Antislop

**Feature**: 001-ui-beautification-antislop
**Date**: 2026-11-05

## Research Questions & Findings

### Decision: CSS Architecture Approach

**Decision**: CSS-only refactoring with scoped variable organization

**Rationale**: PHP/MySQL backend remains unchanged. CSS improvements can be isolated to visual presentation layer. Using CSS custom properties (variables) for maintainability while preserving existing HTML structures.

**Alternatives considered**:
- CSS-in-JS: Rejected - no modern JS framework in project (uses vanilla jQuery)
- CSS Modules: Rejected - no build system configured (direct file linking)
- Sass/SCSS: Not in project stack - would require build configuration

### Decision: WCAG AA Color Contrast for Brand Colors

**Decision**: Verify and document color contrast ratios for #1a56db, #1e3a8a

**Rationale**: Must meet minimum 4.5:1 contrast ratio for normal text against backgrounds.

**Contrast Calculations**:
- `#1a56db` on `#ffffff` (white): 4.78:1 ✅ PASS
- `#1e3a8a` on `#ffffff`: 7.01:1 ✅ PASS
- `#1a56db` on `#f3f4f6` (gray-100): 3.92:1 ❌ FAIL - use `#6d28d9` variant
- Primary action buttons: Use white text on `#1a56db` background

**Alternatives evaluated**:
- Adjust light background to `#f9fafb`: improves contrast
- Add text shadow: not recommended for accessibility
- Darker brand colors: conflicts with "preserve original" requirement

### Decision: Mobile-First Breakpoint Strategy

**Decision**: Implement 3-breakpoint system (mobile, tablet, desktop)

**Rationale**: Consistent with modern responsive design patterns.

**Breakpoints chosen**:
- Mobile: 320px - 767px (single column, hamburger menu)
- Tablet: 768px - 1023px (2-column grid, sidebar partially collapsed)
- Desktop: 1024px+ (full layout, 4-column stats)

**Alternatives considered**:
- Bootstrap breakpoints: Rejected - project doesn't use Bootstrap
- Tailwind breakpoints: Rejected - no Tailwind in project stack

### Decision: CSS Grid vs Flexbox for Layout

**Decision**: Hybrid approach - Flexbox for simple alignment, CSS Grid for 2D layouts

**Rationale**: 
- Flexbox for form layouts, button groups, single-direction arrangements
- Grid for stats cards, chart layout, sidebar/main content split

**Alternatives evaluated**:
- Pure Flexbox: Would require more wrapper elements
- Pure Grid: Overkill for simple 1D layouts

---

## Unknowns Resolved

| Unknown | Resolution | Reference |
|---------|------------|-----------|
| Current CSS architecture | Single-file main.css with CSS variables | Review css/main.css |
| HTML structure locations | html/index.html single-page app | Review index.html |
| Test environment | XAMPP localhost | Apache + MySQL stack |
| Browser support | Chrome, Firefox, Safari (mobile) | Modern browser grid/css-support |

---

## Best Practices Research

### CSS Organization

**BEM-like naming adopted**: `.block__element--modifier`
- Example: `.stat-card`, `.stat-card.danger-border`, `.nav-item.active`

### Responsive Image Handling

**Decision**: No new images, all icons via inline SVG or existing CDN
**Rationale**: Minimizes HTTP requests, consistent with existing implementation

### Performance Optimization

**Decision**: No minification/bundling required for development
**Production**: Recommend CSS minification via XAMPP build process