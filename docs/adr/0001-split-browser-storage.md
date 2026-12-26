# Split browser storage across IndexedDB v1 and localStorage

Learner progress for questions and lessons lives in the `nahw` IndexedDB database at schema version 1, while known warm-up words (`nahw-words`), seen interface hints (`nahw-hints`), and display settings (`nahw-settings`) live in `localStorage`. We keep this exact storage layout behind the browser storage adapter rather than migrating all stores into an IndexedDB version 2 schema, because bumping the IndexedDB version prevents earlier cached service-worker builds from opening the database on rollback or multi-tab upgrades.

## Consequences

- The browser adapter behind the **Storage** seam hides both IndexedDB v1 and `localStorage` so the **Learner Progress** and **Display Context** modules stay unaware of the split.
- JSON progress backups stay at format version 1, with `words` and `hints` carried as optional fields so older backup files continue to import cleanly.
