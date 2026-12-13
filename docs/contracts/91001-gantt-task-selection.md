# Gantt task selection for personal revision links

Choose tasks in the Gantt table, open the revision dialog and enable **Alleen geselecteerde taken delen**. Verify the listed tasks before saving. Summary headings are excluded. Each task must be included by the period and current filters. A task spanning a period boundary retains its actual start and end dates.

The internal revision remains a complete snapshot. The personal link and its archived PDF contain the chosen work only. Existing project permissions, previous links and recipient eligibility remain unchanged. A recipient must still be entitled to read the project. Withdraw each personal link from the dispatch history.

## API

For a task selection, set `presentation.shareScope` to `selected-tasks-v1`, set `periodSelected` to true, provide a valid `period` and include the exact task IDs in `presentation.selection`. The same IDs must occur once each in `snapshot.printRows` with valid start and end dates. The order of these entries determines the link and PDF order. The API rejects missing projections, duplicate IDs, mismatched tasks, unrecognized sharing scopes, separate PDF attachments and periods excluding a task.

The server creates a task table with names and dates and archives it in the same transaction as the revision. The PDF uses the assigned revision number. The personal reader checks recipient, sender, company, entitlement and link validity on both document and PDF requests. Saving again with the same revision ID and identical input returns the existing revision.
