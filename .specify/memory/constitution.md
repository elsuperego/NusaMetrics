<!-- Sync Impact Report -->
<!-- Version change: template → 1.0.0 -->
<!-- Modified principles: 5 principle sections added -->
<!-- Added sections: UKM Health Analytics Domain, Development Workflow -->
<!-- Removed sections: None -->
<!-- Deferred: None -->
# NexaUMKM Constitution


## Core Principles

### I. Modular Architecture
PHP classes for backend logic organized in separation of API layer, data access, and business logic. Libraries are self-contained, independently testable, and documented. Reusable components preferred over duplicated code.

### II. Data-Driven Decision Making
All user data flows through MySQL database with proper normalization. Data integrity and validation mandatory at every layer. Analytics features provide actionable insights for UKM owners.

### III. Test-First Development (NON-NEGOTIABLE)
TDD mandatory: PHPUnit tests written before implementation, Red-Green-Refactor cycle strictly enforced. Integration tests required for all API endpoints.

### IV. Secure Authentication
All API endpoints require authentication. Passwords hashed with bcrypt. Sessions managed with timeout and proper cleanup. Input sanitization mandatory for all user inputs.

### V. Maintainable Code
PSR-12 coding standards for PHP. Clear inline documentation. Git feature branching with descriptive commit messages. Simple solutions preferred (YAGNI).

## UKM Health Analytics Domain
Platform supports UKM (Usaha Kecil Menengah) owners tracking health metrics across multiple sectors. Features include:
- Omzet (revenue) tracking and reporting
- Location-based analytics (lokasi)
- Multi-sector support (sektor)
- User management by role (owner, admin, validator)

## Development Workflow
1. Create feature branch from `main`
2. Write tests first (TDD)
3. Implement and verify tests pass
4. Submit pull request for review
5. Code review by at least one peer
6. Merge after approval and CI pass

## Governance
This constitution supersedes all other development practices. Amendments require documentation, approval from core team, and migration plan. All PRs must verify constitution compliance.

**Version**: 1.0.0 | **Ratified**: 2026-11-05 | **Last Amended**: 2026-11-05
