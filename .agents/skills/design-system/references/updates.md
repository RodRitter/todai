# Reconcile changes

Preserve a base store, including its token projection, before editing records. Use a separate output directory for repeated extraction.

Check source freshness:

```sh
python3 design-system/scripts/design_system.py check-drift --repo /path/to/repository --store /path/to/repository/docs/design-records
```

Compare the base store with the edited store:

```sh
python3 design-system/scripts/design_system.py reconcile --repo /path/to/repository --base /tmp/design-base --store /path/to/repository/docs/design-records
```

The report lists changed records, dependent records, source drift, validation errors, and required decisions. It also lists metadata changes and unresolved conflicts.

The command does not modify records or create approval.

Exit code `1` means review, drift, or validation remains. Inspect the report before continuing the affected choice.

A valid existing approval can cover the exact reviewed change. Reconciliation does not infer approval from source recency or frequency.

## Routine updates

Update an example or moved binding without new design approval when the meaning follows approved rules.

Preserve the established rule and its approval. Store new usage evidence separately if changing the rule record would alter its reviewed digest.

A path-only refresh still requires source and reference checks. Do not change approved rule content merely to silence drift.

The conservative reconciler requests review for changed record content without a matching approval. A human reviewer can confirm a routine, unchanged meaning.

## Rule changes and conflicts

Prepare a candidate for a new shared rule or a changed established rule. Keep the old approved record until a replacement is approved.

Use `supersedes` and dependencies to preserve migration links. Retain deprecated identifiers until consumers migrate.

Record each conflict with `id`, `status`, `recordIds`, `evidenceIds`, and a description. Link the conflict from each affected record.

Resolve a conflict only with an approved decision and its original human evidence. Keep the decision scope and alternatives.

Compare concurrent edits against their base. Do not accept the last write automatically.

## Proposal shape

Use proposals for unresolved baseline decisions and changes:

```json
{
  "id": "proposal.example",
  "status": "proposed",
  "recordIds": ["component.example"],
  "summary": "State the decision needed.",
  "evidenceIds": [],
  "alternatives": [],
  "recommendation": "State the proposed option and reason.",
  "impact": "State affected areas and migration work.",
  "verification": ["State the required check."]
}
```

The tools do not submit feedback to a service. Use the host's authorized feedback channel for human decisions.
