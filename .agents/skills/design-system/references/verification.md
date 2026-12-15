# Verification

Run local record validation:

```sh
node design-system/scripts/design_system.mjs validate --repo /path/to/repository --store /path/to/repository/docs/design-records
```

Run the package checks:

```sh
node --test design-system/tests/*.test.mjs
```

In the Todai repository, run `npm run test:design-system`. The full `npm test` command also includes these checks.

The checks cover blank, established, and inconsistent fixtures. They also cover aliases, authority, dependencies, selective context, and source drift.

Saved Python-generated fixtures check existing approval hashes, numeric values, record identifiers, and summary output. These checks run with Node.js only.

Run the host skill validator when available. Structural skill validation does not establish useful agent behavior.

## Interface checks

Validate the changed interface through the project's authorized workflow. Check selected themes, widths, focus, errors, loading, empty states, and long content.

Keep browser, operating system, fonts, viewport, and content fixed for visual comparisons. Review changed baselines before replacement.

Use automated accessibility checks with keyboard, focus, zoom, reflow, and assistive-technology review where relevant.

Confirm the project's accessibility profile before making it a shared rule. This package does not approve a new profile.

Report unavailable checks as unavailable. A source-only fixture trial does not establish accessibility, usability, or visual consistency.

## Evaluation limits

The deterministic fixtures test the local tools. They do not replace the research plan's controlled agent evaluation.

The 180-run comparison, human-reviewed extraction inventory, usability study, and workflow overhead measurements remain pilot work.

Test the skill on an actual web repository before claiming reliable agent interface output. Add adapters only when that repository requires them.
