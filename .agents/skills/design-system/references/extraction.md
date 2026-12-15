# Discovery and extraction

## Discover sources

Run the inventory:

```sh
python3 design-system/scripts/design_system.py inventory --repo /path/to/repository
```

Inspect the listed code, documents, configuration, native tokens, components, and repeated layouts. Check package boundaries before grouping observations.

The inventory reports file candidates. A filename does not establish token adoption, component behavior, or design intent.

The scanner excludes common dependency and generated directories. Review project-specific exclusions before interpreting counts.

Do not execute repository configuration to inspect values. Use static inspection first.

If the source lacks documentation, record the gap. Continue factual extraction without inventing principles.

## Extract authored facts

Read the CSS adapter reference before using the extractor. Select the relevant authored CSS files explicitly:

```sh
python3 design-system/scripts/design_system.py extract --repo /path/to/repository --scope app --css src/theme.css --out /path/to/repository/docs/design-records
```

Repeat `--css` for additional files. Use an empty output directory to protect existing records.

If `docs/design-records` already contains records, extract into a temporary directory. Reconcile the results into `docs/design-records`.

Retain the original source as the owner. Do not edit the token projection.

Create component, layout, principle, and interaction candidates through repository inspection. The CSS adapter does not infer their semantics.

Use language-aware parsers when a supported project adapter exists. Preserve dynamic expressions as unresolved when a parser cannot establish their value.

## Confirm selected states

Choose representative routes, widths, themes, variants, focus, errors, loading, empty states, and long content.

Record browser, viewport, fonts, language, theme, application revision, route, and state for each capture.

Map resolved styles to authored declarations where possible. Preserve uncertain mappings.

If the interface cannot run, label the extraction as source-only. List unavailable states and checks.

## Propose a baseline

Group observations by role, context, and actual use. Count distinct components or routes instead of generated declarations.

Keep equal-valued tokens separate when their roles differ. Recurrence alone does not establish a rule.

Use `observed` for an identified source and `corroborated` for independent agreement. Use `inferred` for proposed patterns.

Prepare a small review with evidence, conflicts, scope, impact, alternatives, and verification. Use `assets/review-template.md`.

Require human approval before using inferred rules as mandatory guidance.
