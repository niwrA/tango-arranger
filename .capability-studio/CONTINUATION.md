# Capability Studio continuation checkpoint

Updated 2026-12-21. Branch: `cast-design-system-workspace` (PR #139). See [full reconciliation](RECONCILIATION.md) for exact sources, PR/CI observations, task crosswalk and cloud board state.

## Authoritative artifacts
- `workspace.json`: reconciled draft functional contract, 40 capabilities, 28 portable user stories, 18 features, five applications, 81 terms, three candidate profiles and five pending proposals. Existing IDs and both main-branch changes are preserved. Expanded identity, band membership, score exchange, arrangement and practice coverage; still not comprehensive.
- `conformance.json`: explicit levels for all 40 capabilities. Partial observations are not full contract execution or hosted acceptance.
- `design-standard.json`: ten candidate browser presentation/interaction requirements with independent verification methods.
- `design-draft.json`: editable visual workbench draft, 18 tokens, three materials, ten component contracts, five patterns. Preview is representative, not product conformance.
- `realizations/*.json`: five candidate browser realizations, version 0.2.1, pinned to exact functional source `fd0a0e2cd0970902b8511c54b0e07ca5f9559adb`. Standard remains candidate 0.1.0; review exact scope and pin if publishing or squash merging. No adoption or release is implied.
- `work.json`: 41 stable tasks, including 33 actionable follow-ups and eight implementation-verification records. Work board version 4 is required for Verification status. No status is inferred merely from a PR. Feature associations use project planning `designReferences`; accepted-scope `links` remain empty on project cards. [Application associations](work-application-references.json) preserve the exact intended task-to-application links separately, pending direct application planning references in Studio. The Work importer does not read that companion file.

## Cloud
33 product/reconciliation To do cards were created additively by the authorized CaSt Work service under their stable IDs, including priorities and in-cloud prerequisites. The two pre-existing infrastructure test cards remain unchanged. The live service rejected a functional field write, and no whole functional model publication or historical evidence/status/feature-link import is claimed. Preserve other cloud edits and history; after validation and review, publish the reviewed snapshot explicitly from Project tools → Cloud backing. Do not replace the board blindly.

## Next increment
1. Run the actual Studio semantic validator, design parser, realization resolver and board import tests; JSON Schema/link checks are not equivalent.
2. Review exact design draft with actual screenshots of the Library, setlist editor and score-focused Practice/Perform on phones and tablets; confirm scope/adoption separately.
3. Verify current hosted authentication and canonical publication with two authorized test accounts, then physical installed-device offline/scoreless programme acceptance.
4. Continue remaining functional coverage, task links and delivery traceability using the [reconciliation](RECONCILIATION.md).

## Continuation practice
Start with this file, AGENTS.md and current GitHub branch/PR state, not the chat history. Read large model files in targeted slices or summarize programmatically; commit coherent increments, record actual checks and retain unresolved issues. Do not copy delivery state into the functional specification or infer verification from a commit. No production UI or backend behavior changed here.
