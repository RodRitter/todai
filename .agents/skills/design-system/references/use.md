# Select implementation context

Read `docs/design-records/system.json` from the target repository and select the package scope. Check source freshness before implementation.

Generate a compact record index when identifiers are unknown:

```sh
python3 design-system/scripts/design_system.py index --repo /path/to/repository --store /path/to/repository/docs/design-records
```

The index includes candidate status for discovery. It does not grant authority to use candidates as rules.

Request relevant records explicitly:

```sh
python3 design-system/scripts/design_system.py context --repo /path/to/repository --store /path/to/repository/docs/design-records --scope app --id component.button
```

The tool includes transitive dependencies and approved principles in the selected package. It rejects candidates, stale evidence, and unresolved conflicts.

The tool validates the whole store first. Repair invalid records before treating the store as implementation guidance.

Inspect the full scope on every returned record. Package selection does not broaden theme, route, width, or state conditions.

Load native bindings, required states, examples, exceptions, and verification steps. Read approval sources when authority is uncertain.

Follow the existing component implementation. Do not copy component source into neutral contracts.

If no rule covers a decision, prepare a candidate proposal. Continue independent work within approved rules.

## Generate the entry summary

Generate a readable view after approval and validation:

```sh
python3 design-system/scripts/design_system.py summary --repo /path/to/repository --store /path/to/repository/docs/design-records > /tmp/DESIGN.md
```

Generate into a temporary file first. Replace the stored summary only when the command succeeds.

The summary includes approved records only. A blank system receives a plain entry guide without invented token values.

This version uses plain Markdown and JSON blocks. It does not claim compatibility with Google's alpha `DESIGN.md` schema.

Keep `system.json` and the declared token owner authoritative. Regenerate the summary after approved changes.

Check a stored summary without rewriting it:

```sh
python3 design-system/scripts/design_system.py summary --repo /path/to/repository --store /path/to/repository/docs/design-records --check /tmp/DESIGN.md
```
