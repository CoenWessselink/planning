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
