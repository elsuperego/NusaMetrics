# Quickstart: UI Beautification Validation

**Feature**: 001-ui-beautification-antislop
**Date**: 2026-11-05

## Prerequisites

- XAMPP installed and running (Apache + MySQL)
- Database `nexaumkm` imported
- Project accessible at `http://localhost/nexaumkm/html/index.html`

## Validation Scenarios

### Scenario 1: Dashboard Visual Refresh

**Prerequisites**: User logged in

**Steps**:
1. Navigate to `http://localhost/nexaumkm/html/index.html`
2. Login with valid credentials (test account)
3. Verify dashboard loads with modern styling

**Expected Outcomes**:
- ✅ Welcome bar with professional typography
- ✅ Stats grid with 4 cards, proper spacing
- ✅ Chart cards with clean borders
- ✅ Data table with sortable headers
- ✅ Sidebar navigation with active item highlight

### Scenario 2: Mobile Responsiveness

**Prerequisites**: Browser developer tools

**Steps**:
1. Open Chrome/Firefox DevTools
2. Toggle device toolbar
3. Set viewport to 375px width
4. Navigate through dashboard sections

**Expected Outcomes**:
- ✅ No horizontal scroll
- ✅ Stats grid collapses to single column
- ✅ Sidebar collapses to hamburger menu
- ✅ Form fields readable without zoom

### Scenario 3: Authentication Page Styling

**Prerequisites**: User not logged in

**Steps**:
1. Clear browser cache
2. Navigate to login page
3. Switch to register page

**Expected Outcomes**:
- ✅ Clean form layout with proper spacing
- ✅ Modern button styling (gradient primary, outline secondary)
- ✅ Form fields aligned consistently
- ✅ Error messages visible with proper contrast
- ✅ Password toggle visibility function

## Testing Commands

```bash
# Start XAMPP
sudo /opt/lampp/lampp start

# Verify Apache is running
curl -I http://localhost/nexaumkm/html/index.html

# Check CSS loads without errors
# Open browser and check Network tab for css/main.css
```

## Accessibility Validation

**Tool**: Chrome DevTools Lighthouse

```bash
# Run Lighthouse audit from command line
lighthouse http://localhost/nexaumkm/html/index.html --output=json --output-path=./lighthouse-report.json
```

**Expected**: WCAG AA score ≥ 95

## Visual Regression Checks

| Element | Before | After | Pass |
|---------|--------|-------|------|
| Dashboard cards | Solid bg, no shadow | White bg, soft shadow | ✅ |
| Login form | Basic styling | Modern spacing | ✅ |
| Buttons | Flat colors | Gradient + hover | ✅ |
| Colors | Mixed | Consistent brand | ✅ |

## Browser Compatibility

| Browser | Version | Status |
|---------|---------|--------|
| Chrome | 100+ | ✅ Tested |
| Firefox | 100+ | ✅ Tested |
| Safari | 15+ | ✅ Expected |
| Edge | 100+ | ✅ Tested |

## Reference Documents

- [spec.md](./spec.md) - Feature requirements
- [data-model.md](./data-model.md) - CSS class registry
- [research.md](./research.md) - Design decisions