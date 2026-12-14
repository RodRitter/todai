---
name: implement
description: Implement a feature or repair with test-driven development, regular typechecking, focused tests, a final code review, and a commit to the current branch. Use when the user requests implementation work.
---

# Implement with tests

Complete the requested change through test-driven development (TDD).
Use the local [code-review skill](../code-review/SKILL.md) after implementation.
Commit the completed work to the current branch after verification and review.
An explicit instruction to leave work uncommitted overrides this commit step.
Do not push or publish changes unless the user requests that action.

## Establish the scope

Read applicable `AGENTS.md` instructions, the task requirements, and relevant project documentation.
Read `CONTEXT.md` and relevant architecture decision records when available.
For UI work, read the design guidelines before making changes.
For agent output work, read the output policy and formatting documentation.

Record the current branch, revision, and existing staged, unstaged, and untracked changes.
Keep the current branch. Preserve unrelated changes and existing staged work.
Identify the project commands for typechecking, single test files, and the full test suite.
Identify the public interfaces and observable behavior that the change must support.
Use established interfaces and test conventions when they satisfy the requirements.
Ask about missing requirements only when they prevent useful implementation work.

## Test-driven development

Implement one behavior at a time:

1. Write one focused test through a public interface for the next required behavior.
2. Run that test file before changing production code.
3. Confirm that the test fails because the required behavior is missing or incorrect.
4. Write the smallest implementation that makes the test pass.
5. Run the test file again and confirm that the test passes.
6. Continue with the next behavior.

A setup error or unrelated failure does not establish the expected test failure.
Use expected values from requirements or independently worked examples.
Test behavior rather than private methods, internal call sequences, or copies of the implementation.
Use mocks at external boundaries when needed to make tests reliable.
Do not write all tests before implementing the first behavior.
Keep design cleanup separate from the failing-test cycle and preserve verified behavior.

For a repair, first add a regression test that reproduces the reported defect.
If automated verification is unavailable, state the blocker and use the strongest practical check.
Do not claim that a manual check or an unexecuted test completed a TDD cycle.

## Verification cadence

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Run the relevant test file during each TDD cycle and after changes to its behavior.
Run typechecking after meaningful implementation steps, especially changes to types, interfaces, or imports.
Resolve failures caused by the change before continuing dependent work.
Distinguish pre-existing failures from failures introduced by the implementation.
Run other checks required by the project for the affected code.

## Final code review

After implementation and focused checks pass, read and apply the local [code-review skill](../code-review/SKILL.md).
Review the complete task change, including new files and tests, against the initial scope and requirements.
Keep unrelated existing work outside the review scope.

Report findings before making repairs. The implementation request authorizes repairs within the agreed task scope.
For each behavioral defect, return to the TDD cycle with a failing regression test.
Verify each repair and review the affected changes again.
Do not expand the task to repair unrelated defects or make optional design changes.
Report unresolved findings and blockers without claiming completion.

After review and repairs are complete, run the full test suite once as the final verification step.
If that run fails, investigate the failures and repair defects within scope.
Repeat the affected checks and the full suite when a repair invalidates the final result.
Do not repeat a successful full suite without a subsequent change or unresolved concern.

## Commit and handover

Before committing, confirm that required checks passed and no actionable review findings remain within scope.
Check the final diff for accidental changes and sensitive data.
Confirm that the current branch is still the branch recorded at the start.
If the branch changed unexpectedly or HEAD is detached, ask where to commit before proceeding.

Stage only the task changes. Preserve unrelated staged work and exclude it from the commit.
Use selective staging or a separate Git index when changes share files with existing work.
If task changes cannot be separated safely, ask the user how to include the existing work.
Create a new commit with a message that states the resulting behavior.
Do not amend an existing commit unless requested.
If there are no task changes, report that no commit was needed.

Verify the commit and inspect Git status after committing.
Report the implemented behavior, verification results, review outcome, commit ID, and any remaining work.
Do not claim that the working tree is clean unless Git status confirms it.
