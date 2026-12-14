# Workflow examples

These examples describe intended agent use. They do not approve project design rules.

## Established system

Request: “Add an account settings form with the existing design system.”

1. Inventory native tokens, components, and documents.
2. Read existing decision sources and approved form contracts.
3. Select field, button, error, and layout records with their dependencies.
4. Implement with the native bindings.
5. Verify relevant focus, errors, loading, and narrow widths.
6. Record usage evidence and reconcile affected sources.

Reuse needs no new design decision within the existing approval scope. Propose any new shared validation rule separately.

## Inconsistent legacy interface

Request: “Extract the system. Buttons and spacing differ between pages.”

1. Extract authored declarations as separate candidates.
2. Inspect components and documents by package.
3. Record different values, unsupported expressions, and source conflicts.
4. Prepare a baseline proposal with migration impact.
5. Request human decisions for conflicts and new shared rules.

Do not normalize the implementation during extraction. Count distinct component uses before inferring a pattern.

## Blank application

Request: “Start a design system that agents can extend.”

1. Inspect the scaffold and product documents.
2. Run `bootstrap` with the package scope.
3. Record missing brand, type, density, layout, and accessibility decisions as proposals.
4. Prepare a small baseline for the first user flow.
5. Request human approval before using the new rules.

The blank store contains no invented design values. A component-library selection also needs a design decision.

## Later feature and discussion

Request: “Add bulk actions and keep the current layout.”

1. Select approved table, selection, and layout contracts.
2. Read supplied discussion in its original context.
3. Preserve the exact scope of any established human decision.
4. Propose new shared behavior when the current contracts do not cover it.
5. Reconcile records and verify the changed states.

“Perhaps use a sticky toolbar” is a suggestion. Approval for one page does not establish a rule for every table.

## Figma and code conflict

Request: “Implement this screen from Figma.”

1. Read repository tokens, contracts, and bindings.
2. Retrieve available Figma context and source versions.
3. Record any conflict with the approved repository rule.
4. Request a decision for the affected choice.
5. Continue independent work within existing approvals.

If Figma access is unavailable, report that limit. Do not claim design verification.
