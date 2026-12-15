# Data Model: Modern UI Redesign

**Feature**: 010-modern-ui-redesign | **Date**: 2026-12-15

No data entity, field, validation rule or state transition changes in this feature. Clients, pets, consents, visits,
incidents, documents and signatures keep the structure defined by specs 004–009 and `server/db/migrations/`.

The only "model" this feature introduces is the set of design tokens, described in
[contracts/ui-contract.md](contracts/ui-contract.md). Tokens are build-time styling values, not stored data.
