# Python cell previews

A completed Python tool card previews the first shell command it actually launched
when the executed nonblank shell lines are at least half the nonblank cell lines.
The `+N more` indicator counts additional `bash()` launches, not lines. Calls
through Python helpers count; skipped branches and launches from earlier cells do
not. Expanding the card still shows the original cell and its output.

When shell launch details are absent (including in older sessions), or Python
dominates the cell, the card uses its existing source preview.
