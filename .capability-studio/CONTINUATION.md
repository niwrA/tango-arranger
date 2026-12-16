# Capability Studio continuation checkpoint

Updated 2026-12-16. Branch: `cast-design-system-workspace`.

## Authoritative artifacts
- `workspace.json`: functional contract, 23 capabilities, 11 journeys, 11 features, five applications; three draft experience profiles and five proposed functional coverage increments. Existing definition IDs and scenarios retained.
- `design-standard.json`: ten candidate browser presentation/interaction requirements with independent verification methods.
- `design-draft.json`: editable CaSt visual workbench draft, 18 tokens, three materials, ten component contracts, five patterns. Existing dark slate/gold CSS informs the dark palette; light palette and material refinements are proposed. Preview renderers are generic, not actual Tango notation or transport.
- `realizations/*.json`: five candidate browser realizations pinned to functional workspace commit `ed1a67f7622ef2247185fad4487e51970e619cec`. This is a functional snapshot, not release or adoption evidence. Review/re-pin for later accepted changes, especially after squash merges.
- `work.json`: seven proposed delivery tasks; exposed via manifest's workBoard property. Review independently before replacing any local board.

## Open in CaSt
Open the repository through its manifest (select this branch until merged), review the workspace, and open the GitHub Work board separately. Import the design draft into Realization → Design System → Visual workbench. Standard and realization candidates are separate artifacts; import through Project references where supported. No automatic visual draft discovery or adoption is assumed. The reference shelf may require a separately generated artifact index with an exact model fingerprint; this increment does not publish one.

## Next increment
1. Run the actual CaSt semantic validator, design parser, realization resolver and board import tests; lightweight reference checks are not equivalent.
2. Review the design draft with real screenshots of the Library, setlist editor and score-focused Practice/Perform on phones and tablets.
3. Map accepted design contracts to actual shared Vue components, preserving musical behavior, offline access and draft safety.
4. Refine the work-to-programme journey and band permissions from current client/backend source; do not mark proposals as implemented.

## Continuation practice
Start with this file, AGENTS.md and the current GitHub branch/PR state, not the full chat history. Read large model files in targeted slices or summarize fields programmatically; commit each coherent increment, report actual checks and retain unresolved issues here. Do not copy delivery state into the functional specification or infer verification from a commit. No production UI or backend behavior changed in this increment.
