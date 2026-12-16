# Emoji shortcode completion

## Reusable TUI editor

The TUI `Editor` supports opt-in emoji completion:

```typescript
const editor = new Editor(tui, theme, { emojiShortcodes: true });
editor.setEmojiShortcodes(false);
```

Reusable editors default to disabled. This first PAPI-35 slice does not yet wire
persisted `emojiShortcodes` or the prompt host's settings selector.

Type a colon followed by at least two shortcode characters, such as `:he`.
The menu lists matching GitHub shortcodes, shortest first. The installed
completion provider has priority; emoji suggestions appear only when it returns
no items, or when no provider is installed. Existing provider interfaces are
unchanged. Explicit Tab retains the installed provider's force-completion and
trigger rules before fallback. A single emoji fallback still requires menu
acceptance.

Accept with `tui.input.tab` or `tui.select.confirm` (Tab and Enter by default).
Acceptance inserts one emoji without submitting, preserves text after the
cursor, and can be undone in one step. `tui.select.cancel` dismisses the menu.
Typing a closing colon or space keeps the entire text literal and dismisses
pending emoji suggestions. Paste and ordinary submission do not convert text.
Disabling the option leaves text unchanged, clears visible emoji suggestions and
suppresses pending emoji fallback without cancelling an extension lookup.

Code spans, backtick/tilde fences, embedded word colons, times and URL-path
colons do not offer emoji suggestions. Only the same marker with at least the
opening fence's length and only spaces or tabs after the marker closes an open
fence. Shorter runs and marker lines with non-whitespace suffixes leave code
literal; opening fences may still carry info strings. Eligibility includes the
expanded content of collapsed pastes before the stored token. Acceptance still
replaces only the stored shortcode, preserving paste markers and suffix text;
shortcodes inside a collapsed paste are not replacement targets. Acceptance finds
the token again at the current cursor; a stale menu without a valid token does not
edit or submit text.

## Catalog provenance

`packages/tui/src/emoji-catalog.ts` contains all 1,913 GitHub shortcode aliases
from `emojis` 0.9.1, in source order. The source archive is
<https://static.crates.io/crates/emojis/emojis-0.9.1.crate> with SHA-256
`589871e639330783bc20ad89d32ac1b049e02c273d96c907ca27478c8bc674a2`.
Each entry comes from `src/gen/mod.rs`'s emoji string and `shortcodes` array;
the resulting map was compared to `src/gen/shortcode.rs` in full. The source
project is <https://github.com/rossmacarthur/emojis> (Ross MacArthur).
The catalog retains the MIT and Unicode-3.0 notices in its source header and
requires no runtime network or Rust dependency.

The behavior reference is released upstream commit
[`aa13637d7d684a241d9c4e46d7c533661a0d74dd`](https://github.com/PrimeIntellect-ai/prime-agent/commit/aa13637d7d684a241d9c4e46d7c533661a0d74dd),
including its final explicit-acceptance behavior. This slice does not establish
complete prompt integration or full upstream release parity.

## Validation

From `packages/tui`, run:

```sh
node --test --import tsx test/editor.test.ts
```

The module's existing suite covers completion behavior through editor input,
menu state, final text, cursor position, undo and submission callbacks. PAPI-35
cases include delayed provider results released by deferred promises, remapped
keys, extension precedence, literal contexts and Unicode suffix preservation.
Run `npm run check` and `npm run check:test-policy` from the repository root.
