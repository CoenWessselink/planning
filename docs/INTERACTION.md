# Planning scroll and table selection

## Release scope (1 December 2026)

The interaction changes build on the D1 conflict and Settings-only department
authority introduced in PR #38. They do not replace the application shell or
introduce the separate visual design proposal into production.

### Gantt scrolling

- A normal vertical wheel stays vertical, including at the end of the task list.
- Native horizontal and Shift-wheel scrolling remain native. A diagonal gesture
  above the nested task table distributes horizontal movement to its columns and
  vertical movement to the shared task/diagram viewport.
- The real column header and calendar stay visible; table columns keep their own
  horizontal position. The viewport uses the actual toolbar position and window
  height, so the bottom scrollbar remains reachable.
- Actual task row height is remeasured after resize and late stylesheet changes.
  Diagram lanes, dependency paths and the today marker share those measurements.
- Desktop header and diagonal-wheel adaptations are excluded from the mobile
  task pane and print mode.
- Context-clicking an already-selected task or bar preserves the multi-selection.
  Existing context actions still target the clicked task. Ctrl-click in a task
  name is handled once, rather than twice by the input and row.

### Tables

`UI.attachTableSelection` is opt-in. It is connected to the main Projects table
and `UI.openTableManager`, including the sixteen Settings table schemas and
Project department-hour/source-management tables. Other custom renderers retain
their existing behavior; Gantt keeps its own selection controller.

- Explicit row checkboxes, selected-row styling, visible keyboard focus and a
  selection toolbar show the selection and how many selected rows are outside
  the current filter.
- Shift selects a visible range; Ctrl/Cmd toggles individual rows. The header
  checkbox acts only on visible rows. Ctrl/Cmd+A is scoped to selection controls.
- Selection is view-only, keyed by canonical record identity or stable temporary
  keys. Sorting, filters and record updates do not silently select another row.
- Right-click and the ellipsis button expose the same row actions; Shift+F10/Menu
  opens the menu from the keyboard. Existing editor/native text behavior remains
  available inside editable controls.
- Copy and CSV export use the explicit selected records, including selected rows
  outside the filter. Spreadsheet formula neutralization remains applied.
- Deletion is explicitly **only the target row** and uses the existing callback
  and confirmation. No bulk deletion or new department authority is introduced.
- Selection controls are excluded from printed project tables. The stylesheet
  inherits the version query of `ui.js` to avoid stale cached interaction styles.

## Verification

`tests/release/e2e/scroll.spec.js` exercises 11 real Chromium scenarios, including
both wheel axes, end-of-list behavior, nested table scrolling, fixed headers,
viewport resizing, render-position preservation, late row styling and Gantt
context/Ctrl selection.

`tests/release/e2e/table-interaction.spec.js` exercises 9 scenarios covering the
main Projects table, shared table management, filtered/hidden selection, editing,
keyboard/context actions, selected CSV/clipboard output, target-row deletion and
external record reorder before export.

Run the complete release gate with:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium npm run verify
```

The complete suite contains 34 unit, 16 integration, 13 static and 41 browser
tests (104 in total). Browser tests use isolated local data, not the live D1
planning. Final verification must be tied to the exact published source tree.
