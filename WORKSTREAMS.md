# Choosing a session for Diminishing Bridge

Start a fresh session for one deliverable. Share the commit, goal, constraints, acceptance test and one relevant screenshot or experiment report. Read README.md first. These are recommended roles, not measured pricing or capability differences.

| Workstream | Suggested model or tool | Deliverable |
| --- | --- | --- |
| AI and simulation research | Astra | Architecture, feature design, training objectives, search and hidden-card inference |
| Statistical validation | Astra | Calibration, confidence intervals, paired experiments and promotion decisions |
| Game engine | Astra | Rules, simultaneous actions, state privacy and multiplayer races |
| Interface and visual design | Terre | Mobile layouts, animation, accessibility and responsive checks |
| Game review | Terre | Charts, navigation, information hierarchy and drilldowns |
| Learning experience | Terre | Illustrations, worked examples and concise explanations verified against code |
| Routine maintenance | Terre or a lighter model | Focused tests, documentation and small fixes |
| Long experiments | Local Node processes | Train and evaluate outside chat. Save seeds, checkpoints and reports under experiments/ |

## Handoff

- Use a separate branch or worktree for concurrent work. Assign one owner per shared file.
- UI sessions should preserve game semantics, trained weights and analytics. Test actual gameplay and review on narrow and wide screens.
- Research sessions should read MODEL_HISTORY.md. Keep candidates offline until held-out comparisons justify promotion. Record baseline, sample, seed, metric, uncertainty, limitations and next test.
- End with the changed files, test commands and results, commit, outstanding risks and locations of ongoing jobs. Never include credentials or private room history.
