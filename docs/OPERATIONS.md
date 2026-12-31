# Recovery and account operations

## Snapshot drill

Use a trusted workstation, Node 22 and the backend dependencies. Restrict access to the operator. Pause writes, scheduled functions and imports for consistency. This small-database tool holds the dataset in memory. Generate a separate random 32-byte key in a password manager. Supply it as 64 hex characters in BACKUP_KEY, and supply a database-specific connection string in SNAPSHOT_URI. Never put either value in Git or logs.

1. From backend, run `node ops/snapshot.js backup /secure/path/daily.wfbackup`. The encrypted file is created exclusively. Use separate secure storage for the key and archive.
2. Set SNAPSHOT_URI to an isolated empty database with a name starting with restore_. Use `node ops/snapshot.js restore /secure/path/daily.wfbackup`. The command authenticates the archive before writing and verifies document counts. It refuses an occupied destination.
3. Review restored indexes, privately open a test résumé, and reconcile any removals since the backup. Rotate the session secret before switching traffic. Restores invalidate sessions, recovery codes and digest opt-ins. Feed state, transient counters and incident logs are excluded. Restore mail allowances deliberately before enabling mail. External Cloudinary assets require separate backup.
4. Test each release with npm test using TEST_MONGO_URI on disposable MongoDB. The test covers independent rate-limit counters, wrong keys, empty-target enforcement, binary fidelity and unique indexes. A drill does not establish scheduled production backups.

Atlas deployments use transactions for account deletion. Standalone development uses sequential removal. Users with legacy Cloudinary files need operator assistance. Do not use production credentials in tests.
