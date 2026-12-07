# Google and Vertex thinking controls

Both adapters use the same reasoning selection. Provider selection and authentication are unchanged.

- Gemini 1.x and 2.x use `thinkingBudget`. Existing per-family defaults and `thinkingBudgets` overrides remain available, including zero. Explicit off sends a zero budget.
- Newer Gemini generations and latest aliases use `thinkingLevel`, never a budget in the same generated request. The model's `thinkingLevelMap` selects the wire level for the requested supported effort. Recognized values are `MINIMAL`, `LOW`, `MEDIUM`, and `HIGH`, case-insensitively.
- Off on level-based models resolves the lowest supported effort through the same level selection as enabled reasoning, without requesting thought output. For example, Gemini 3 Flash metadata `{off:null}` selects minimal effort and sends `MINIMAL`, while `{off:null,minimal:null}` selects low effort and sends `LOW`. Recognized metadata wire mappings take precedence. If no enabled effort is supported, Gemini 3 Flash (including Flash-Lite) and Gemma 4 fall back to `MINIMAL`; other level-based Gemini models fall back to `LOW`.
- Without a mapped value, Gemini 3 Pro uses `LOW` for minimal/low and `HIGH` for higher effort. Gemini 3 Flash uses `MINIMAL` for minimal effort and `LOW`, `MEDIUM`, or `HIGH` for the corresponding higher efforts. Gemma 4 uses `MINIMAL` and `HIGH`. Other level-based Gemini models use `LOW` for minimal/low, `MEDIUM` for medium, and `HIGH` for higher effort.

The public low-level provider thinking options remain available. These rules describe the simple-stream reasoning controls, not a live catalog or provider capability probe.

Offline regression coverage captures SDK-serialized request JSON for both adapters in `packages/ai/test/google-vertex-gemma4-thinking.test.ts`. The Gemini 4 and latest-alias fixtures exercise the behavior adapted from upstream commit `0a0b4c6de01742d598e49e87774424c8e313a148`; they do not claim live-provider validation.
