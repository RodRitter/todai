---
name: design-system
description: Extract, bootstrap, use, and reconcile web design systems from repository evidence, with portable records and human approval controls.
---

# Design system

Use repository code and documentation as required sources. Use available interfaces, screenshots, Figma, and discussion records as supporting evidence.

Keep evidence separate from rules. An observation does not establish an approved design rule.

## Select a mode

- **Discover:** Inventory packages, documentation, native tokens, components, layouts, and build configuration.
- **Extract:** Preserve authored facts and prepare candidate records. Read [extraction](references/extraction.md) and the [CSS adapter](references/adapters/css.md).
- **Bootstrap:** Create a blank store or a proposed baseline. Read [records](references/records.md).
- **Use:** Select approved records for implementation. Read [agent use](references/use.md).
- **Reconcile:** Check source changes and prepare updates. Read [updates](references/updates.md).

Run the local tools with Node.js 24 or later. No package installation or build step is required:

```sh
node design-system/scripts/design_system.mjs --help
```

Use an explicit repository path and store path. Resolve the store path to `docs/design-records` under the target repository.

Read existing design records from this directory before creating or updating records. Save project design records in this directory.

Pass this path to `--store` for record commands and `--out` for initial bootstrap or extraction.

Use separate temporary directories for base snapshots and repeated extraction. Reconcile changes into `docs/design-records` without overwriting existing records.

Keep generated project records separate from this skill package.

## Preserve authority

Retain an existing token source as the editable owner. Treat extracted DTCG files as read-only projections.

DTCG means Design Tokens Community Group. The adapter supports a limited subset of its token format.

Require human approval for new shared rules, conflicts, and changes to established rules. Preserve the exact decision source and scope.

Reuse an established approval only for its reviewed content. An agent cannot grant approval by changing a record field.

Pause a blocked design choice. Continue independent work within approved rules.

Keep candidates outside normative guidance. Generate `DESIGN.md` from validated, approved records only.

## Verify and hand over

Read [verification](references/verification.md) before reporting results. Record unavailable checks and unvisited interface states.

Use [workflow examples](references/scenarios.md) when a task needs an example. Use [templates](assets/record-templates/system.json) for neutral records.

This package does not register itself with agent hosts. Add a project instruction or install the skill through the host's normal process.
