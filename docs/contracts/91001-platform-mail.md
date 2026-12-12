# Planning mail status for Super Admin

Apply `0034_platform_mail_indexes.sql` after the Planning mail migrations. It adds five indexes to existing tables. It creates no mail, grants, credentials or retry jobs. To revert the feature, roll back the reader and leave the indexes in place. They can be removed separately without changing queued records.

`GET /api/platform-mail?companyId=steel` reads one Planning company from the platform administrator's verified session. Use the Planning company ID in the customer dossier. The account must appear in `CWS_PLATFORM_ADMIN_EMAILS`. Company ownership, a support session and the bootstrap administrator role confer no platform access.

| Query | Returned streams |
| --- | --- |
| `?companyId=steel` | `welcome`, `invitation`, `workPackage`, `invoice`, `gantt`, `planboard`, `account` |
| `?companyId=steel&source=account` | The `kind` distinguishes `permissions`, `reminder`, `payment_failed`, `subscription` and `cancellation`. |
| `?companyId=steel&source=invoice` | Only invoices and credit notes, with their test or live mode |
| `?source=inbox` | Separate operator notifications for contact, demo, support and support replies. This query cannot include a company ID. |

A successful response contains `ok`, `companyId` (null for the operator inbox) and `streams`. Each stream has `items` and `before`. Each page holds up to 20 records, newest insertions first. To continue, send the same company and a single source with that stream's returned `before` value. Null ends a stream. Refresh from the first page after database maintenance or a restore. The cursor is a short-lived SQLite row position. No cursor authorizes a read.

## Account notices

Apply `0036_account_mail.sql` after 0034 and before publishing the new reader or relay. The migration is repeatable and independent of the UI migrations. It installs triggers for future changes only. A deployment rollback can run the earlier relay and reader while preserving the queue. Review outstanding events before restoring automatic processing. Never clear a pending provider claim to force a retry.

The welcome email includes the trial end date. A new self-service trial schedules a reminder three days before that date. An eligible owner must still be an active administrator of the same unpaid trial. The native payment email still includes its invoice. Account notifications use the original checkout administrator for a verified failure, subscription activation or cancellation. The worker checks that user's current company administrator role and rejects superseded events. Test-mode orders cannot schedule account messages.

Company and project permission notices are limited to the affected member with a previous sign-in, accepted invitation or verified registration. Withdrawal notices omit the project identity, company name and private data. A later change within the same scope supersedes a pending notification. Operator reads expose no recipient, message key, provider ID, raw response or personal link.

## Reading a status

- `createdAt`, `attemptedAt` and `nextAttemptAt` use UTC. Missing timestamps and untracked attempt counts are null. A revision's `attempts` counts claims recorded since its queue migration. A claim can precede a failure in message preparation.
- `status` is the recorded state. The Gantt worker uses `sending` for both an initial pending send with a due time and a claim without a known result. A missing due time does not authorize another send. Treat unresolved claims as requiring investigation.
- `nextAttemptAt` appears only for work eligible for scheduling. Revision reads recheck current access. Only live billing mail can be scheduled by the relay. The field does not promise a successful future send.
- `providerAccepted` covers sent and delivered statuses. `providerReportedDelivery` requires the delivered status. `acknowledgedAt` records an explicit acknowledgement of a revision. The application cannot determine whether anyone read an email from these signals.
- `errorCode` maps unrecognized error values to `OTHER`. An unrecognized status becomes `unknown`. Addresses, subjects, documents, provider identifiers, links, message bodies and raw errors remain private. Records without an email request are omitted for work packages and revisions.
- Reads never invoke a transport or alter a queue. The API covers Planning's native records. Identity service, Material and WeldInspectPro email histories are separate.

Run `node --test tests/release/integration/platform-mail.test.mjs` to check the platform and support guards, company isolation, real queue-state changes with a simulated transport, pagination and SQLite query plans.
