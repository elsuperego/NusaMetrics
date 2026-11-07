---
name: "speckit-constitution"
description: "Create or update the project constitution from interactive or provided principle inputs."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "github-spec-kit"
  source: "templates/commands/constitution.md"
---

## When to Use
- Project lacks governance documentation
- Need to update principles or policy
- Constitution needs version bump

## Procedure

### 1. Check for Extension Hooks (Pre-Execution)
```bash
test -f .specify/extensions.yml && cat .specify/extensions.yml
```
- Parse for `hooks.before_constitution` entries
- Execute hooks, skip those with `enabled: false`
- Run mandatory hooks before proceeding

### 2. Resolve Template
```powershell
.specify/scripts/powershell/resolve-template.ps1 constitution-template -Json
```
**Pitfall**: When PowerShell unavailable, manually read `.specify/templates/constitution-template.md` and apply placeholders directly. The JSON output format is not essential.

### 3. Load Existing Constitution (if exists)
Read `.specify/memory/constitution.md` to preserve existing values.

### 4. Fill Placeholders
Replace all `[UPPERCASE_IDENTIFIERS]`:
- `[PROJECT_NAME]` - Extract from project context or user input
- `[PRINCIPLE_N_NAME/DESCRIPTION]` - From user input or inference
- `[CONSTITUTION_VERSION]` - Increment per semver rules
- `[RATIFICATION_DATE]` - YYYY-MM-DD format
- `[LAST_AMENDED_DATE]` - YYYY-MM-DD (today if changed)

**Pitfall**: Always verify no `[BRACKETED_TOKENS]` remain after editing - they indicate missing content.

### 5. Write Constitution
Include HTML Sync Impact Report at top:
```markdown
<!-- Sync Impact Report -->
<!-- Version change: old → new -->
<!-- Modified principles: ... -->
<!-- Added sections: ... -->
<!-- Removed sections: ... -->
<!-- Deferred: ... -->
```

**Pitfall**: Never write to template source files (`.specify/templates/`). Only write to `.specify/memory/constitution.md`.

### 6. Post-Execution Hooks
Check `.specify/extensions.yml` for `hooks.after_constitution` entries and execute if present.

## Version Bump Rules
- **MAJOR**: Breaking governance/principle removals or redefinitions
- **MINOR**: New principle/section added or materially expanded
- **PATCH**: Clarifications, wording, typo fixes, refinements

## Pitfalls

**PowerShell dependency**: When `pwsh` command is unavailable, manually apply template logic by reading the template file directly and replacing placeholders without the JSON output format.

**Incomplete placeholders**: Always verify no `[BRACKETED_TOKENS]` remain after editing - they indicate missing content that will confuse future readers.

**Date format errors**: Use strict YYYY-MM-DD format. ISO 8601 ensures chronological sorting and tool compatibility.

**Overwriting template layers**: Never write back to `.specify/templates/constitution-template.md` or any template source. Only write to `.specify/memory/constitution.md`.

**Missing sync impact report**: Include an HTML comment block at file top documenting: version change, modified principles, added/removed sections, deferred items.

**Trailing whitespace**: Avoid trailing whitespace when writing markdown files.

## File Locations
- Template: `.specify/templates/constitution-template.md`
- Output: `.specify/memory/constitution.md`
- Template registry: `.specify/memory/.constitution-template.json`