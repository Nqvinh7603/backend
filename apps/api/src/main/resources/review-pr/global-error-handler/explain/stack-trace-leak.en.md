# Stack trace and raw exception message sent to the client

The 500 body carries `e.getMessage()` and the full stack trace. For a `DataIntegrityViolationException` that is the SQL statement, table and constraint names; for a connection error, the database host and user; the trace adds package names and library versions. An attacker sends bad input on purpose and reads your internals from the response, which is exactly what OWASP lists under security misconfiguration. `trace` also becomes part of the public API contract.

Fix: return a generic message plus a correlation id (`traceId`) that support can search in the logs, and remove `trace` from `ApiError`. Keep detailed messages only for your own exceptions, whose text you control.
