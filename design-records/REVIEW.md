# Initial design-system proposal for Rod

This is a source-only proposal for Todai. No record is approved. No feature implementation is included.

The review covers shared foundations and one flow: Settings → Global → Identity → Your name.
The proposal preserves existing token ownership. It does not establish a new accessibility standard.

## Decision needed

Review `proposal.initial-baseline` in [system.json](system.json).
The proposal includes shared ownership, Button, settings fields, the Identity layout, Card, Dialog, and native bindings.
[review-digests.json](review-digests.json) identifies the exact content of all 75 candidate records.

Recommended decision: accept the source inventory as a baseline for further review.
Keep both documentation conflicts open until Rod selects the intended behavior.
Require interface evidence before approving new visual or accessibility rules.
The alternative is to defer acceptance until the interface checks are complete.

Existing workspace instructions remain in effect. Candidate records do not replace them.
No `DESIGN.md` was generated because no records have approved human decisions.

## Evidence and ownership

Repository evidence includes file digests and source locations in [system.json](system.json).
The manifest records the application Git revision. No external design file or discussion approval was supplied.

| Foundation | Observed source and ownership | Proposal |
| --- | --- | --- |
| Semantic colors | [globals.css](../src/app/globals.css) defines light and dark OKLCH values and the Tailwind `@theme inline` map. | Keep CSS as the editable owner. Preserve distinct roles even when values match. |
| Radius | CSS defines `--radius: 0.5rem` and calculated small through extra-large aliases. | Retain native expressions. Do not flatten them into new editable tokens. |
| Framework defaults | Installed Tailwind `theme.css` supplies spacing, system fonts, breakpoints, and larger radii. | Keep defaults under the dependency owner. Do not copy them into application configuration. |
| Typography | [RootLayout](../src/app/layout.tsx) uses `font-sans`. Button uses `text-sm`; Input uses `text-base md:text-sm`. | Preserve responsive input text. Do not infer one font size for all controls. |
| Controls | [Button](../src/components/ui/button.tsx) uses typed appearance axes and 36px, 32px, and 28px control utilities. | Reuse typed props. Pixel values assume a 16px root and the inspected Tailwind spacing default. |
| Surfaces | [Card](../src/components/ui/card.tsx) owns radius and shadow. [Dialog](../src/components/ui/dialog.tsx) owns modal layout and motion. | Preserve component ownership. Resolve the documentation conflicts before publishing contracts. |
| Feedback | [toast.tsx](../src/components/ui/toast.tsx) owns themed notifications and operation feedback. | Retain `notifyOperation` for saves and `toast.error` for load failures. |
| Layout | [SettingsSections](../src/components/tasks/settings-sections.tsx) and [ColumnSettings](../src/components/tasks/column-settings.tsx) own the selected layout. | Keep the existing responsive composition. Do not infer that all forms require the same width. |

The root package declares Next.js 16.2.10, Tailwind CSS 4.3.5, React 19.2.4, and Storybook 10.6.3.
[PostCSS](../postcss.config.mjs) uses `@tailwindcss/postcss`.
[components.json](../components.json) points to `globals.css` and declares no Tailwind configuration file.
No separate application Tailwind configuration was found in the inventory.

The CSS adapter produced 61 initial records: one token and 60 unresolved observations.
The token projection contains only the base radius. It is a read-only Design Tokens Community Group (DTCG) projection.
OKLCH colors remain raw observations. The adapter does not follow imports or resolve the CSS cascade.
It also reports `@theme inline` declarations as unsupported. The manual CSS evidence preserves this gap explicitly.
The projection is not a complete representation of the theme.

The retained inventory excludes generated Storybook files, nested workspace applications, skill files, and TypeScript build metadata.
These files appeared in the raw scan but do not establish Todai design rules.
Specialized palettes remain with their existing CSS or component owners. They were not promoted into new global tokens.

## Representative flow

1. Open `/settings`. `PersistentWorkspace` loads workspace data before it mounts the settings content.
2. Select Global and Identity. `ColumnSettings` passes `GeneralSettings` into the Identity section.
3. Load the saved name. The edit control stays disabled until loading succeeds.
4. Activate the saved-value button. `EditableSetting` shows a named input with a 100-character limit.
5. Change the name. Enter or blur starts the save; Escape cancels the edit.
6. During save, the control is disabled. `notifyOperation` shows pending feedback.
7. After success, the saved-value button returns. Enter restores focus to that button.
8. After failure, the draft remains editable. Enter or blur retries the save.
9. After load failure, a toast reports the error and a button permits another load attempt.

Sources: [route](../src/app/settings/page.tsx), [workspace composition](../src/components/tasks/persistent-workspace.tsx),
[name settings](../src/components/tasks/general-settings.tsx), [editable field](../src/components/ui/editable-setting.tsx),
and [API route](../src/app/api/general-settings/route.ts).
This is an inspected code path. No stored name was changed during this task.

The layout uses `p-4 md:p-8`, `max-w-7xl`, and `space-y-8`.
Category navigation stacks above content below `md`. At `md`, it occupies a 14rem column beside flexible content.
The saved-value row wraps long words. Actual overflow and focus behavior remain unverified.

## Storybook coverage

[coverage.json](coverage.json) lists 68 story files, exported examples, interaction definitions, and explicit dark-theme declarations.
It also lists production files that import selected primitives. Counts describe files, not component instances or successful tests.
Button has 66 importing production files; Input has 21; Card has seven; Dialog has 19.
EditableSetting has seven; SettingField has six; toast has 40.

| Selected area | Authored coverage | Missing evidence |
| --- | --- | --- |
| Foundations gallery | Light, dark, narrow, production component composition | Rendered comparison, complete variant combinations, contrast measurements |
| General settings | Saved name, Enter save, save failure, narrow, dark, narrow dark | Load failure and retry, slow load, full route composition, empty name, long name |
| EditableSetting | Enter, blur, Escape, invalid number, failure, pending, dark | Empty text validation, 100-character boundary, focus assertions, screen-reader announcements |
| Button | Main variants, sizes, disabled, loading, icon labels, link composition, split actions | Full coverage of specialized variants and every interaction in both themes |
| Settings navigation | Global and Workspace examples in ColumnSettings stories | The story substitutes text for GeneralSettings; it does not verify the complete name-edit flow |

[Storybook configuration](../.storybook/main.ts) includes docs and accessibility addons.
[Preview configuration](../.storybook/preview.ts) uses application CSS, ThemeProvider, and Toaster.
The toolbar can select both themes. Toolbar support does not prove that each state was inspected.
Twenty-six UI TSX files lack adjacent story files. Some appear in composite stories; adjacency is not a complete coverage measure.
The exact file list is in `coverage.json`.

## Open conflicts

| Record | Conflicting evidence | Recommended next decision |
| --- | --- | --- |
| `component.card` / `conflict.card-spacing` | [Storybook guide](../src/components/ui/style-guide.mdx) specifies 20px task padding and gap. Card uses `py-4`, `gap-3`, and `px-4`. | Confirm whether current code is intended. If confirmed, authorize a separate documentation correction. |
| `component.dialog` / `conflict.dialog-header` | The guide specifies a left close button, right title, and divider. Code and [design guidelines](../docs/design-guidelines.md) specify the opposite positions without a divider. | Confirm current code and guidelines before updating the guide. |

Both conflicts remain open in the records. This task changes neither source.
The settings research document supports the selected behavior, but it is not an original human approval for these records.

## Verification and limits

| Check | Result |
| --- | --- |
| Record validation | Passed; no errors. |
| Repository evidence drift | Passed; no changed or missing evidence files. |
| Design-system tool tests | Passed; 31 tests. |
| `npm run test:theme` | Passed; four tests. Node reported an existing package module-type warning. |
| Host skill validator | Unavailable: `quick_validate.py` failed because Python lacks `yaml`. No dependency was installed. |
| Application lint and typecheck | Not run. This task changed only design records. |
| Storybook build and interaction execution | Not run. Authored stories were inspected directly; existing generated output was not treated as current proof. |
| Browser and visual checks | Not collected. No running interface or screenshot was used as evidence. |
| Accessibility | Keyboard, focus, zoom, reflow, contrast, and assistive-technology checks remain unverified. Addon configuration is not a pass result. |

All runtime states remain unvisited in this extraction.
The pending matrix includes light and dark themes at 390px and 1280px widths.
It includes saved, editing, pending, success, failure, retry, invalid, empty, and long-content states.
It also includes keyboard-only use, focus restoration, 200% zoom, and notification announcements.

For later captures, record browser, operating system, viewport, fonts, language, theme, route, state, and application revision.
No runtime metadata is invented here. No visual baseline was created or replaced.

## Human decision

Rod's review remains pending. The store contains no decision or approval entry.
Preserve the original review message, author, date, source locator, exact decision text, scope, and selected record digests.
A recommendation or successful validation does not approve a rule.

Application code, configuration, dependencies, and visual baselines remain unchanged.
