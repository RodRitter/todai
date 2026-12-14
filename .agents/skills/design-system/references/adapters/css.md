# Plain CSS adapter 0.1

## Supported input

The adapter reads UTF-8 CSS files. It records custom property declarations within one style rule, including surrounding at-rule conditions.

The scanner respects strings, comments, escapes, brackets, and function parentheses. It does not run CSS or repository configuration.

The adapter projects these values:

- Literal `px` and `rem` dimensions.
- Literal numbers.
- Hexadecimal sRGB colors with three, four, six, or eight digits.
- Direct `var(--name)` aliases with one unambiguous authored target.

An alias target must share the file, selector, and conditions, or have one unconditional `:root` declaration.

The projection preserves aliases. Each authored declaration retains a separate identifier and evidence record.

## Limits

This adapter does not resolve the CSS cascade, inheritance, import order, specificity, active themes, or computed values.

An alias identifies an authored candidate mapping. It does not prove the effective rendered value.

Fallback aliases, `!important`, percentages, viewport units, `clamp()`, named colors, color functions, composites, and dynamic expressions remain unresolved observations.

Ambiguous targets and alias cycles remain unresolved observations. No guessed token value replaces them.

Imports and nested styles require manual inspection. The extraction report lists warnings.

The scanner is not a complete CSS grammar parser. Inspect unusual escapes, custom property block values, and preprocessing separately.

The adapter does not rewrite source CSS. It does not choose a winning value when source declarations conflict.

## Adapter extension contract

Return source locators, content revisions, facts, scope, unresolved values, errors, and coverage.

Keep credentials and service setup outside design records. Pin adapter versions and test supported conversions before use.

Add framework, Figma, or component-catalog adapters from a real target repository. No remote adapter ships in this version.
