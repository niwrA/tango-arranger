# Tango Arranger agent instructions

## Functional contract first

Use the Capability Studio conventions in [niwrA/capability-studio](https://github.com/niwrA/capability-studio/blob/main/AGENTS.md). Read its workspace sharing, model schema, AI extraction and realization contracts when authorized. The primary portable functional specification lives in [.capability-studio/workspace.json](.capability-studio/workspace.json), discovered through its manifest. This is a shared product contract for the client and backend, not a duplicate model per technology. Keep stable namespace-qualified IDs and independent expected outcomes. It is intentionally partial: expand it by coherent user journeys.

Before changing behavior, identify or refine the relevant capabilities, typed semantic inputs/outputs, criteria, conditions and independent examples. Separate acquisition, decisions, transformations and effects. Model expected rejections explicitly; protect authorization, idempotency, immutable revisions and local edits. Distinguish musical credits, roster assignments, journey roles and permission grants. Do not copy component or API boundaries into the normative model simply because they exist.

Keep domain logic reusable and independent of Vue, C#, Azure, browser storage and concrete UI widgets. Functional application/journey selection is channel independent; responsive layout, device/input behavior, platform standards and operational configuration belong to separate realization or implementation artifacts. Do not introduce a mandatory Studio runtime. Keep evidence, delivery status and unresolved questions separate from normative expectations. Source inspection is not conformance.

## Development and verification

Follow the repository's existing tests and deployment gates. Commit coherent increments containing contract, code, independent tests and documentation. Use short-lived PRs for concurrent work, risky changes and CI validation; merge only after relevant checks pass and reconcile other agents' changes rather than overwrite them. Do not bypass main deployment checks.

CI is gated on pull requests being ready for review. Keep work-in-progress changes in draft while preparing the increment; once implementation and available local checks are ready, mark the PR ready for review to trigger CI. Do not wait for CI to pass while the PR is still a draft, and do not treat ready-for-review as approval or permission to bypass required checks.

Use `npm run test:capabilities` for the first real implementation adapters, then the relevant regression and browser suites. Validate the portable model in Capability Studio using `npm run validate -- /path/to/tango-arranger/.capability-studio/workspace.json` when the authorized checkout is available; local reference checks are not equivalent to Studio's semantic validator. Report checks actually run and outstanding device, live service or musical acceptance. Use synthetic examples only; never commit private source, user data or secrets to the functional model.

See [functional adoption notes](docs/capability-adoption.md) for boundaries and next slices. Preserve existing local-first music editing, recording and performance safeguards.
