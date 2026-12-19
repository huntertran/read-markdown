# Changelog

## 0.8.0

- Choose a preview language from the globe tab in reading settings. Thanks to
  [@zhu-siyuan](https://github.com/zhu-siyuan) for the Simplified Chinese translation and the
  language picker in [PR #1](https://github.com/huntertran/read-markdown/pull/1).
- Added Canadian French, German, Japanese, Spanish, and Vietnamese. By default, the preview follows
  the VS Code display language. If you switch languages while editing a block, the preview waits
  until you save or cancel.
- Tab titles, dialogs, and the clipboard notification follow the VS Code display language even
  when you choose a different preview language.
- Updated DOMPurify, cross-spawn, and minimatch. The preview and Mermaid diagrams now use the
  same version of DOMPurify.

## 0.7.0

- Go to Line in the preview: `Ctrl+G` while a preview is the active editor asks for a line, scrolls the
  preview to it (expanding its section) and flashes the block. Opening a preview automatically now starts
  at the editor's line.
- Line numbers in code blocks (`readMarkdown.code.lineNumbers`, on by default). Copying a block, search
  and the find widget never include them.
- Source line numbers (`readMarkdown.preview.lineNumbers`, off by default): the Markdown line of each block
  and list item in the preview's left gutter. Click a number to reveal that line in the editor. Both
  settings are also in the quick settings panel (Layout & navigation).
- Images and media in raw HTML (`<img src>`, `srcset`, `<video poster>`, `<source>`, `<audio>`, `<track>`)
  with relative paths now load, like Markdown images. An author `height` on an image is respected.
- When VS Code rejects a quick settings change (for example after an update, before the window is
  reloaded), the panel goes back to the setting in effect and offers to reload the window.

## 0.6.1

- Security: updated build and test tools to versions without known vulnerabilities (`serialize-javascript`,
  `minimatch`, `glob`, `diff`). These are development dependencies only; the extension itself is unchanged.

## 0.6.0

- Faster on long documents: smoother scrolling, an edit re-renders only the blocks that changed, and a
  long document shows the part in view first and adds the rest right after. Hidden previews no longer
  re-render on every change, and code highlighting is cached.
- Security: links to local files outside the workspace folders and the document's folder now ask for confirmation before opening, and nothing is read from the target until you confirm (this matters for network paths like `\\host\share`). Malformed link fragments no longer fail.
- Security: the preview no longer loads remote stylesheets or fonts. A document's `<style>` or `style`
  attribute, and your own custom CSS (`readMarkdown.customCss.*`), can no longer `@import url(https://…)`
  or use a remote `@font-face`; such CSS requested the file from the network, which revealed your IP
  address and that the document was opened. Inline styles and fonts installed on your system still work.
  If your custom CSS imports a web font, install the font or embed it as a `data:` URI instead.
- New setting `readMarkdown.security.allowRemoteContent` (default `true`). Turn it off to also block remote
  images and media in the preview, including ones requested from CSS; images from your workspace and
  `data:` URIs still show. It applies to open previews immediately (each reloads once) and, like custom
  CSS, a workspace cannot change it until the workspace is trusted.
- The quick settings panel is split into icon tabs (Appearance, Layout & navigation, Tables, Diagrams,
  Editing & changes, Task lists), so it is shorter and related settings are together. The preview remembers
  the last tab; arrow keys switch tabs.
- Content width can fill the whole preview: “Fill screen width” in the quick settings panel
  (`readMarkdown.body.fullWidth`). The width slider is disabled while it is on.
- Resizable table columns: drag a column border in any row of a rendered table; double-click a border
  to reset the table. Widths are kept per preview (across edits and reloads), not written to the file.
- Mermaid diagrams now match the preview: by default they take the preview's background, text, accent and
  border colors (theme preset, custom colors and VS Code theme) and font, without the gradient borders of
  Mermaid's dark theme. `readMarkdown.mermaid.theme` picks one of Mermaid's own themes instead (`default`,
  `neo`, `redux` and `redux-color` switch to their dark variant in a dark preview; `base`, `forest` and
  `neutral` are light only), and `readMarkdown.mermaid.look` switches the shapes to `neo` or `handDrawn`.
  Both are in the quick settings panel.
- Zoom and pan Mermaid diagrams: hover a diagram for − / + / reset buttons, or Ctrl/Cmd+wheel (trackpad pinch)
  to zoom around the pointer; drag to pan while zoomed. With the diagram focused, `+` / `-` zoom, arrow keys
  pan and `0` resets. The zoom is kept while the document re-renders.
- Full-screen diagram view: ⛶ in the diagram toolbar (or `F` on a focused diagram) shows the diagram over
  the whole preview, fitted to the window; the wheel zooms, dragging pans, `0` fits again and `Esc` closes.
  It follows edits to the diagram while open.
- Fixed: track changes now marks raw HTML blocks (a top-level `<div>`, `<img>`, `<svg>`, …) that were
  added, changed or removed; before, they showed no change mark. Raw HTML blocks still cannot be edited
  in the preview.
- Fixed: in gutter mode, a nested list removed from a list item now shows a removal mark; adding or
  removing a nested list no longer flags the parent item's text as changed.
- Fixed: if the Mermaid script failed to load once, diagrams stayed broken until the preview was
  reloaded; the next render now tries again.
- Fixed: Find (Ctrl/Cmd+F) in the preview now also finds text in collapsed sections and expands the
  section of the match; before, collapsed sections were skipped.
- Fixed: task progress followed steps by their position instead of their text, so when an agent
  inserted, reordered or reworded steps the "just done" flash and the follow-scroll could pick the wrong
  step. The follow button no longer scrolls to a removed step shown by track changes.
- Fixed: in-preview editing: Esc or Cancel while a save is in progress no longer closes the editor (a
  failed save then had nowhere to show its message and the typed text was gone), and an editor no longer
  opens after editing was turned off.
- Fixed: a link to a heading in another Markdown file decoded the `#fragment` twice, so a heading whose
  name contains a percent escape (`other.md#a%2520b`) was not found.

## 0.5.0

- Follow an AI agent through a plan: task items marked in progress with `- [/]` (also `[~]`, `[-]`) are
  highlighted with a dashed checkbox and an animated “working” label, so you can see which steps an agent is
  working on, several at once for parallel work. The preview scrolls to each step as it starts (toolbar toggle), a step that was in
  progress flashes when it is checked, a thin bar at the top shows done / in-progress / open, and outline
  headings show `done/total` with a pulsing dot while one of their steps is in progress
  (`readMarkdown.tasks.progress`). `readMarkdown.tasks.agentProgress` turns the whole feature off. In edit mode, clicking an in-progress checkbox marks it done.

## 0.4.1

- Fixed: moving a list item in the preview could make the preview jump to the line at the top of the
  source editor. VS Code reports a multi-line edit as a change of the editor's visible range even when it
  did not scroll, and the preview followed it; it now only follows when the editor's top line changes.
- Fixed: with a fixed theme preset (light, dark, sepia, high contrast) the outline filter box, quick
  settings panel, block menu, edit box and buttons kept the VS Code theme's colors; they now use the preset.
- README: animated demos of the outline, sync, editing, changes and quick settings.

## 0.4.0

- Track changes against git: a git-tracked file opened in the preview shows how it differs from its staged
  version, Word style. Removed words are struck through on red, added ones highlighted green, removed blocks
  stay visible in place, and moved paragraphs / list items are double-struck in red where they were and
  double-underlined in green where they are now, joined by a yellow arrow in the margin (hover pairs
  them, ↑/↓ jumps). Code blocks compare line by line, tables cell by cell, change bars sit beside the
  text, and the scrollbar marks where the changes are. The ± toolbar button switches a preview to bars
  only; `readMarkdown.changes.mode` (`inline` / `gutter` / `off`) sets the default. Clicking a file in the
  Source Control view still opens VS Code's text diff.
- Reorder list items in the preview (edit mode): drag the ⠿ grip left of a bullet or checkbox, or press
  `Alt+↑`/`Alt+↓` on it. Siblings slide aside while you drag (a drop line instead when reduced motion is on).
  Nested items move along, numbered lists keep their numbers, and the move is a single undo step.
- Block actions now share one toolbar in the left margin (⠿ menu, then ✎), so the edit button no longer
  covers a heading's collapse arrow. The ⠿ menu adds **Show source** for any block. Edit mode reserves a
  slightly wider left margin to fit it.
- Double-clicking a heading no longer jumps to the source; it selects text like anywhere else (or opens the
  heading for editing when `readMarkdown.edit.doubleClick` is on). Use right-click → **Show Source**,
  ⠿ → **Show source** or `Read Markdown: Show Source` instead.
- The preview's right-click menu has **Edit Block** (edit mode) and **Show Source** for the block under the
  pointer, next to Cut/Copy/Paste.

## 0.3.0

- Edit in the preview (opt-in, `readMarkdown.edit.enabled`): click ✎ next to a block
  to edit its Markdown source in place. `Ctrl+Enter` saves the block, `Esc` cancels. Task list checkboxes
  can be clicked to check or uncheck items in the source directly. Edits are undoable
  and are refused if the file changed in the meantime. Sub-options: `readMarkdown.edit.doubleClick`
  opens a block by double-clicking it, `readMarkdown.edit.saveOnCommit` saves the file after each edit.

## 0.2.0

- Resizable navigation outline: drag its edge to resize it; the width is remembered
  (`readMarkdown.nav.width`). Double-click the edge to reset it.
- Fix: a closed find widget no longer reappears when you switch back to the preview.

## 0.1.0

Initial release.

### Reading
- Reading-focused Markdown preview that refreshes as you type and when the file changes on disk.
- Quick navigation outline (left or right) with a heading filter and active-section tracking.
- Collapsible sections, with one button that collapses all sections or expands them again.
- Code highlighting with a copy button, Mermaid diagrams, task lists, footnotes and front matter.
- GitHub alerts (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`, `CAUTION`), each with a faint type icon in the background.
- Clearer checkboxes in task lists: done items are filled and dimmed.
- Table headers stand out from the body rows.

### Sync
- Selection-based search highlighting: select text or use Find in the source to highlight every
  match in the preview and scroll to the current one.
- Two-way scroll sync between the source and the preview, which stays aligned when the editor
  or preview is resized.

### Customization
- Theme presets: follow VS Code, light, dark, sepia and high contrast.
- Body font, size, line height, content width and colors.
- Heading font, sizes, colors and highlight style.
- Table header background and text colors.
- Custom CSS, inline or from watched files.
- Quick settings panel (⚙) in the preview for the most common options, including table header colors.

### Integration
- Option to replace the built-in preview (`Ctrl+Shift+V` / `Ctrl+K V`).
- Option to open the preview automatically when you open a Markdown file.
- Custom editor, so `.md` files can open directly in the preview.
