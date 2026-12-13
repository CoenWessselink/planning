# Advanced Planboard revisions

Migration 0028 adds publications of saved board versions and recipient deliveries. The board document (including its stored cells, order and layout) already lives in immutable version history. Publication pins that exact version. The default sender flow shares the visible selection. The server intersects the requested row and column positions with saved visibility and, where requested, an inclusive calendar interval. The legacy full-board option is separately confirmed and disallows a new date interval. Existing full-board publications keep their original meaning. Revoke old links and issue a new selection to narrow existing access.

## Selection format 1

Use `presentation.scope="visible"` or `"period"` with sorted, unique zero-based arrays `rows` and `columns` referencing the version you publish. The client omits filtered and collapsed rows. The server removes stored hidden rows and columns, comments, cell links and source metadata. A cell covered by a merge does not contribute its underlying contents. Calculations with excluded inputs are blank. Visible formulas are returned as text. The reader receives a compact result with local row and column keys. The original source indices, formulas and checksum remain private.

For `"period"`, supply `period.start` and `period.end` as YYYY-MM-DD. A chosen `dateColumn` uses that saved column. Empty date-column selection uses the stored assignment day or row date. Linked assignment dates are captured on create/save. Re-save a legacy linked board to pin those dates, or choose its date column. The date must include the year. YYYY-MM-DD and local day-month-year values separated by a period, slash or hyphen are accepted. Missing and impossible dates do not match. Empty selections fail before sending. The optional plain-text `note` and board title are visible to recipients.

The selection is reconstructed from immutable data and checked against the digest saved at publication. The server renders a PDF from that exact selection for the selected language (nl, en, de). It writes the file, quota-accounted chunks, revision and original links in one D1 batch. Failure rolls back the batch. Simultaneous publications must acquire distinct sequence numbers. Reuse the same request ID and payload to retry. Restricted publications reject caller-supplied PDF files. Generated documents follow the existing company Planning file audience, while the named guest URL grants access to the pinned revision only. Original full-board publications may still include a publisher-supplied company PDF. The sender checks that optional attachment.

Use `/api/planboard-revisions` with the usual verified identity. A company admin or planner can manage publications for an active company with the planbord entitlement. Manager writes use the active company header and same-origin proof. Personal links require the named recipient's signed-in account. Sharing an individual revision creates no company membership or paid seat.

| Method | Input | Result |
| --- | --- | --- |
| POST | `{action:"publish", boardId, version, requestId, presentation, originalRecipients, pdfFileId, sendEmail}` | Assigns the next revision number for this board and creates one seven-day personal link per distinct original recipient in one transaction. Presentation and recipients default to an empty object and list. |
| POST | `{action:"share", boardId, sequence, requestId, recipient, sendEmail}` | Creates a separate seven-day link to an existing publication. The original list and revision number stay frozen. |
| GET | `?boardId=…` | Lists up to 100 publications in descending sequence. |
| GET | `?boardId=…&sequence=…` | Returns the frozen presentation, original recipient list and a page of delivery history for managers. |
| GET | `?mine=1` | Lists currently available personal deliveries across companies, including their IDs and board names. |
| GET | `?id=…` | Returns the saved board document, name, revision number and presentation to the named recipient. The response omits other recipients and delivery history. |
| GET | `?id=…&format=pdf` | Downloads the original PDF bytes after checking the recipient and SHA-256, if `revision.hasPdf` is true. |
| POST | `{action:"acknowledge", id}` | Records explicit receipt once. Simply opening a link does not acknowledge it. |
| POST | `{action:"retry-mail", id, mailAttempts}` | The original sender may requeue a known rejection using the attempt count from the most recent history. |
| POST | `{action:"revoke", id}` | Records revocation once. Other deliveries remain independent. |

Use the returned `before` cursor to fetch the next history or inbox page. Publish and share accept stable action request IDs. Use the same ID when retrying, including after a lost response. Reusing an ID with different data returns a conflict. An expired or revoked personal link, a link opened by another account, or an inaccessible company returns HTTP 404 to the reader. Links recheck the sending planner's current authority, product entitlement, company access and recipient status. Removing a local member, or reducing company membership to project scope, permanently invalidates that member's previous links.

The API returns an authenticated JSON URL. In Advanced Planboard choose **Revisies en delen**, select the dates and columns, inspect the row count, enter the recipients and choose **Delen en revisie maken**. The personal URL opens the signed-in, read-only presentation under `/revisie/?kind=planboard&id=…`. To publish all stored data including hidden cells and comments, clear the dates, select the entire board and confirm that wider access. A manager can reopen the history, add recipients with exactly the same scope, inspect acknowledgement and revoke each link separately. The default is manual link distribution. Selecting the email option explicitly requests a personal message for each chosen recipient. The sender can inspect the delivery status and retry a known failed attempt. Recipient acknowledgement remains a separate action.

The optional boolean `sendEmail` defaults to false. On publication it applies to all deduplicated original recipients. On later shares it applies to that single delivery. The choice is part of request replay validation. With email enabled, the transaction creates each personal link and its queued notification together. The returned delivery and manager history contain `mailStatus`, `mailAttempts`, and `nextMailAttemptAt`.

After migration 0032 the private mail Worker processes up to ten due planboard deliveries on each five-minute cycle. It rechecks current link and account access before contacting the transport. The English message links to `/revisie/?kind=planboard&id=…`. Known rejections and missing configuration are eligible for bounded backoff or an explicit retry. Provider acceptance and actual receipt acknowledgement are separate fields. A transport interruption with an unknown outcome is held and cannot be automatically or manually retried. Older delivery records do not become due.

### Exact cell selections

A new client uses action `publish-selection` for all limited revisions. For individual cells set `scope` to `cells-v1` and add a `mask` with the selected column indices for each row, for example `{"scope":"cells-v1","rows":[0,3],"columns":[0,1,2],"mask":["0,2","1"]}` for A1, C1 and B4. Other cells remain blank in the personal view and generated PDF. Only a formula with all of its inputs selected on that row can contribute a value. A selection does not confer board or company access. Limit the selection size to fit the request and archived PDF limits.

Apply migration 0037 before delivery. The prefix `s~` keeps new restricted links unreadable to older full-document readers during rollback. The database refuses to issue ordinary links to restricted publications, including on subsequent shares. Keep the trigger on rollback. Before using a reader older than selection support, revoke any restricted links created with an earlier unprefixed test version. Restore a selection-aware reader to use restricted links again.

### Full-board link review

A company publisher can request `GET /api/planboard-revisions?boardId=…&review=full-board` for one board. The read-only response lists up to 100 still usable links across all revisions, including subsequent shares and old releases without a scope. Pass the returned `before` cursor until it is null. The response omits board contents, personal URLs and PDF file IDs. Selected cells, visible views and date-range projections are excluded.

Open the full-board review in the revision history and verify the recipient, revision, version and issue date. Confirm each withdrawal separately. The existing revoke action withdraws just that delivery, including access to its PDF. Issuing a narrower revision leaves earlier links unchanged.
