# tiny_http 0.12.0, one change

This is tiny_http 0.12.0 from crates.io (MIT OR Apache-2.0) with one change, in `src/util/task_pool.rs`, `TaskPool::spawn`.

The pool queued a connection whenever it saw an idle worker (`waiting_tasks != 0`), but a worker that has been handed a
task still counts as idle until it wakes up. A burst of connections (a browser opens six at once) was queued behind the
same few "idle" workers; the workers that woke each kept their connection open (keep-alive), so the connections left in the
queue were never read, and their requests never answered. `spawn` now compares the idle workers with the tasks already
waiting, and starts a thread when every idle worker is already spoken for.

Cargo.toml here only lists what the engine uses (no TLS features, no dev-dependencies, no benches). Drop this folder and the
`[patch.crates-io]` entry in the root Cargo.toml when a tiny_http release carries the same fix.
