# Advanced Planboard revisions

Migration 0028 adds publications of saved board versions and recipient deliveries. The board document (including its stored cells, order and layout) already lives in immutable version history. Publication pins that exact version. Additional presentation fields such as the visible date range and filter selection are stored with the publication. Filters and hidden columns are presentation settings. Sharing a revision grants read access to its full saved board document, so use a separate board for a restricted dataset.

Use `/api/planboard-revisions` with the usual verified identity. A company admin or planner can manage publications for an active company with the planbord entitlement. Manager writes use the active company header and same-origin proof. Personal links require the named recipient's signed-in account. Sharing an individual revision creates no company membership or paid seat.

| Method | Input | Result |
| --- | --- | --- |
| POST | `{action:"publish", boardId, version, requestId, presentation, originalRecipients, pdfFileId}` | Assigns the next revision number for this board and creates one seven-day personal link per distinct original recipient in one transaction. Presentation and recipients default to an empty object and list. |
| POST | `{action:"share", boardId, sequence, requestId, recipient}` | Creates a separate seven-day link to an existing publication. The original list and revision number stay frozen. |
| GET | `?boardId=…` | Lists up to 100 publications in descending sequence. |
| GET | `?boardId=…&sequence=…` | Returns the frozen presentation, original recipient list and a page of delivery history for managers. |
| GET | `?mine=1` | Lists currently available personal deliveries across companies, including their IDs and board names. |
| GET | `?id=…` | Returns the saved board document, name, revision number and presentation to the named recipient. The response omits other recipients and delivery history. |
| GET | `?id=…&format=pdf` | Downloads the original PDF bytes after checking the recipient and SHA-256, if `revision.hasPdf` is true. |
| POST | `{action:"acknowledge", id}` | Records explicit receipt once. Simply opening a link does not acknowledge it. |
| POST | `{action:"revoke", id}` | Records revocation once. Other deliveries remain independent. |

Use the returned `before` cursor to fetch the next history or inbox page. Publish and share accept stable action request IDs. Use the same ID when retrying, including after a lost response. Reusing an ID with different data returns a conflict. An expired or revoked personal link, a link opened by another account, or an inaccessible company returns HTTP 404 to the reader. Links recheck the sending planner's current authority, product entitlement, company access and recipient status. Removing a local member, or reducing company membership to project scope, permanently invalidates that member's previous links.

The returned links open the authenticated JSON reader. To retain an exact PDF, upload the finished file through the normal file API as the publisher, with company audience, category `planning` and no project. Include its file ID when publishing. The PDF counts against the normal file quota. Mail delivery, portal presentation and generation of the PDF by the UI remain separate integration work.
