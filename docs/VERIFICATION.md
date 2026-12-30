# Verification

Executed on 2026-09-23 UTC using Node.js v24.12.0.

- `npm run check`: syntax checks plus the full suite of **16 passing tests**
  (covering CLI exit codes, timeout and 64 KiB response-limit handling, and
  report secret redaction).
- `npm run demo`: four real loopback HTTP fixture endpoints inspected; healthy
  returned `partial`, overpriced / unguarded / drifting returned `fail`.
- CLI integration verified timestamped JSON and Markdown output, exit 0 for
  successful preflight, exit 1 for failed checks and exit 2 for invalid config.
- Timeout and 64 KiB response-limit behavior tested.
- Query secrets and raw response content are excluded from report
  serialization (verified by inspecting the serialized JSON and Markdown).
- Zero third-party runtime or development dependencies.

The official `open-meteo-weather` catalog example was inspected and was marked
`draft`, with no public service base URL and a placeholder recipient. It was
not treated as a live target or used to claim production evaluation results.

No live candidate service, valid payment signature, chain transaction or actual
settlement was tested. The optional Actions template has not been enabled or
executed on GitHub. See the sample fixture report for reproducible local
evidence.
