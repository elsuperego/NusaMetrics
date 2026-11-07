# Color Update Workflow

## When to Use This
Use when user requests a complete color palette change (e.g., blue to purple/magenta theme).

## Brand Color Update Procedure

### 1. Define New Palette
Based on user reference image or palette:
- **PRIMARY**: Main brand color (#7c3aed for purple)
- **PRIMARY-DARK**: Darker variant for shadows/hover (#6d28d9)
- **PRIMARY-LIGHT**: Light variant for backgrounds (#ede9fe)
- **SECONDARY**: Accent color for contrast

### 2. Update CSS Variables
In `css/main.css`:
```css
:root {
  --primary: #7c3aed;
  --primary-light: #ede9fe;
  --primary-dark: #6d28d9;
  --primary-deep: #4c1d95;
}
```

### 3. Mass-Replace Hardcoded Colors
```bash
# Replace all instances of old colors
sed -i 's/#1a56db/#7c3aed/g; s/#1e3a8a/#6d28d9/g; s/#dbe8ff/#ede9fe/g' \
  Frontend/css/auth.css css/main.css \
  Frontend/js/*.js js/*.js \
  Frontend/index.html
```

### 4. Affected Files
Files to update:
- `Frontend/css/auth.css` - Login/auth styles
- `css/main.css` - Dashboard styles
- `Frontend/js/main.js` - JavaScript color assignments
- `Frontend/index.html` - Inline styles

### 5. Chart Legend Colors
For health status charts:
- Buruk (Red): `#ef4444` - Keep as danger indicator
- Baik (Green): `#22c55e` - Keep as success indicator
- Cukup (Purple): `#7c3aed` - Matches primary
- Sangat Baik (Grey): `#d1d5db` - Keep as neutral

### 6. Verify Changes
```bash
# Count remaining old colors (should be 0)
grep -oE '#[0-9a-fA-F]{6}' Frontend/css/auth.css css/main.css | grep -E '#1a56db|#1e3a8a' | wc -l

# Verify new color count
grep -oE '#[0-9a-fA-F]{6}' Frontend/css/auth.css css/main.css | grep -E '#7c3aed|#6d28d9' | wc -l
```

### 7. Visual Confirmation
After Apache restart, capture screenshot and verify with vision_analyze that:
- All primary UI elements use new purple palette
- Background gradients change appropriately
- Button states (hover, active) use correct variants