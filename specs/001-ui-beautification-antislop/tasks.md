# Tasks: UI Beautification with Antislop

**Input**: Design documents from `/specs/001-ui-beautification-antislop/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Manual validation tests only (CSS changes - no test automation required per spec.md)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Web app**: `html/css/main.css`, `html/index.html`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure preparation

### Backup & Preparation

- [ ] T001 Backup current CSS file to `html/css/main.css.bak` for rollback capability
- [ ] T002 Verify brand colors (#1a56db, #1e3a8a) exist in `html/css/main.css` and document their usage
- [ ] T003 [P] Create development branch backup checkpoint with comments in CSS

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core CSS structure preparation - MUST be complete before user stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Create antislop CSS variable structure in `:root` for consistent theming
- [ ] T005 Define base component classes (.card, .btn-primary, .btn-secondary) following antislop patterns
- [ ] T006 Setup responsive utility classes for mobile-first breakpoints
- [ ] T007 Document CSS class changes in contracts/ui.md

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Dashboard Visual Refresh (Priority: P1) 🎯 MVP

**Goal**: Apply antislop visual design principles to dashboard layout, replacing ad-hoc styling with consistent, professional design patterns

**Independent Test**: Navigate to dashboard after login, verify modern styling, improved layout structure, and consistent color scheme match visual design standards

### Implementation for User Story 1

- [ ] T008 [US1] Refactor welcome bar styling in `html/css/main.css` with proper spacing and typography
- [ ] T009 [US1] Implement stats grid 4-column layout with CSS Grid in `html/css/main.css`
- [ ] T010 [US1] Apply card-based styling for charts and data tables in `html/css/main.css`
- [ ] T011 [US1] Add visual hierarchy improvements to sidebar navigation in `html/css/main.css`
- [ ] T012 [US1] Implement hover states and transitions for interactive dashboard elements in `html/css/main.css`
- [ ] T013 [US1] Verify WCAG AA color contrast compliance for dashboard elements

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

---

## Phase 4: User Story 2 - Login/Register Page Modernization (Priority: P2)

**Goal**: Implement mobile-responsive design for login and registration pages with modern form styling

**Independent Test**: Navigate to login page, verify modern form styling, proper spacing, visual feedback for input states, and mobile-responsive layout

### Implementation for User Story 2

- [ ] T014 [US2] Style login form container with consistent spacing in `html/css/main.css`
- [ ] T015 [US2] Apply modern input field styling with focus states in `html/css/main.css`
- [ ] T016 [US2] Implement password toggle visibility button in `html/css/main.css`
- [ ] T017 [US2] Style primary (login) and secondary (register) buttons with gradient effect in `html/css/main.css`
- [ ] T018 [US2] Add validation feedback styling for form errors in `html/css/main.css`
- [ ] T019 [US2] Implement mobile-responsive form layout at 320-480px viewport in `html/css/main.css`

**Checkpoint**: At this point, User Stories 1 AND 2 should both work independently

---

## Final Phase: Polish & Validation

**Purpose**: Testing, documentation, and final quality checks

- [ ] T020 Visual regression test: Dashboard looks modern and professional
- [ ] T021 Visual regression test: Login/Register forms have consistent styling
- [ ] T022 Mobile viewport test: Dashboard readable without horizontal scroll (320-480px)
- [ ] T023 Touch target test: Primary action buttons have minimum 44px touch targets
- [ ] T024 Run quickstart.md validation scenarios to confirm all visual requirements met
- [ ] T025 Update spec.md with "Done" status if all criteria met

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Or sequentially in priority order (P1 → P2 → P3)
- **Polish (Final Phase)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 2 (P2)**: Can start after Foundational (Phase 2) - No dependencies on other stories

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel
- All Foundational tasks marked [P] can run in parallel (within Phase 2)
- Once Foundational phase completes, User Story 1 and 2 can start in parallel
- Dashboard and auth page CSS changes can be developed simultaneously

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test User Story 1 independently
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 2 → Test independently → Deploy/Demo
4. Each story adds value without breaking previous stories

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- CSS-only changes: No automated tests, manual validation per quickstart.md
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Avoid: vague tasks, cross-story dependencies that break independence