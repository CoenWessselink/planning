# R01 production database recovery drill, 9 December 2026

Cloudflare D1 production exports were restored into new local SQLite databases on the authorized workstation. The original SQL exports and first restores were retained. All schema migrations below were applied only to a second copy. No release was merged or deployed.

| Production source | SQL bytes | SHA-256 | Tables restored | Branch migration drill |
| --- | ---: | --- | ---: | --- |
| Planning, cws-planning-intern | 280411177 | 45f93eaf74e4f8dd062ff4860365913667c091d52d674a41812d10838fa5626a | 49 | 0021–0027 from 1fef7d4e |
| Material, cws-materiaal-production | 108274 | 2dca590e2cc4e0a9633fe9e29afdd64e38a6927d405f916bd8916f0d3da73d91 | 30 | 0009–0010 from 583a0472 |

Each original restore and migrated copy returned SQLite integrity_check = ok and zero foreign_key_check rows. Every exported table's row count matched a separate read-only query on production at 19:55 UTC. The only additional live table in each D1 catalog was Cloudflare's internal _cf_KV. Both Time Travel bookmarks, dumps, restoration scripts, checksums and detailed evidence are in the private workstation backup folder. Customer records and credentials were excluded from this report.

## Deployed versions and reachability

Cloudflare Pages identified Planning production at b5c6a1a on main. The R01 branch was a separate preview at 1fef7d4. Material production had deployment 8578f97f. Pages did not provide a source SHA for that deployment. WeldInspectPro /api/v1/ready reported healthy database connectivity, revision aeec37102e86aab3742482842dcf1b0200e2692a and required schema 0055_weld_template_references.

Planning's public login metadata listed email code, passkey, Google and CWS password. The protected app redirected to Cloudflare Access. Successful interactive sign-in, actual test-mailbox receipt and a new Mollie TEST transaction remain unverified. The Material Pages health endpoint responded with HTTP 200. On the workstation, the custom Material hostname resolved differently from Google and Cloudflare public DNS and failed Windows certificate validation. No DNS, TLS or device security settings were changed.

## Scope of the checkpoint

The restored data is the two application D1 databases. A new Azure PostgreSQL backup and restore, independent object storage and the separate identity database are outside this checkpoint. The WeldInspectPro readiness endpoint proves connectivity and deployed revision only.

## Follow-up drill through Planning migration 0031

A fresh 281,423,872-byte duplicate of the original restored Planning database was checked and migrated through 0021–0031 on the workstation. Foreign keys were enabled during migration. All 49 original table counts were preserved. The migrated database contained 57 tables. Before and after migration, integrity_check returned ok and foreign_key_check returned zero rows. No invalid revision sequence or legacy mail scheduled for delivery was found. The original restore's checksum was unchanged. Workstation evidence is in the private planning-r01-0031-c4ce0201a2c2 subdirectory.

| Migration | SHA-256 of executed SQL |
| --- | --- |
| 0028 | ffe28d9d01f2aae0b1a7bf5d9bea4c7b44aac7ed452545686d8bf6b6a25373dc |
| 0029 | db087803abd78874b709646fcac721112219c6ebe9824725338cff29741c796b |
| 0030 | 812e600871a132f51a427f87c2fd1913eba6fc4e487df691bff1d0a824360f1b |
| 0031 | 7ce43699a6fb7e9105e43c1de21a0626469b5c2d6f5053fdc3cc2676e0b9a0e0 |

## Combined migration rehearsal through 0032 and 9103

Two fresh workstation copies of the original restored Planning database were used for the combined backend and integration changes. Fourteen SQL files were applied on each copy. Both existing 0028 migrations were kept under their original full filenames. One copy applied guest views first and the other applied frozen revisions first. Both ended with 59 tables, matching row counts for all 49 original tables, integrity_check = ok and zero foreign_key_check rows. Neither migration order scheduled a Gantt or Planboard email. The original restore's checksum was unchanged.

| Input or result | SHA-256 |
| --- | --- |
| 0028_planboard_guest_views.sql | c71ae0fa3f405e4e0f5cbb5313f0df384bd493b857b3b3f02984cbec1990d105 |
| 0032_planboard_revision_mail.sql | 765183c8c789e9d53bfdc8ae8719c8755ef0b370a6c83afcd2891898faba92b2 |
| 9103_personal_work_records.sql | e7fded3f64d1a1eb96e9ba10af2af7eda27cf53a008d949ddb638c711f6b61b1 |
| Final normalized schema, both copies | f09cf2c74a77c8c9c6be1fa8200f0c25d6454015b19f406b3a653e1b37b0966e |

Full input hashes and outputs are in the private workstation backup subdirectory planning-r01-combined-6cd9967780f0. The SQL files for live guest board access and for personal work are owned by the shared integration branch. This rehearsal used both of them.
