**Request changes.** The catch-all turns client errors into 500s, shows internals to callers and hides the real failures from our own logs; none is a merge blocker on its own, but together they make errors both wrong and invisible.

**Should fix**
- `GlobalExceptionHandler.java:31` catches `Exception`, so validation errors, 405s, missing routes and `@PreAuthorize` denials now return 500.
- `GlobalExceptionHandler.java:35` and `:37` send `e.getMessage()` and the full stack trace to the client (SQL, table names, hosts); `ApiError.java:6` makes `trace` part of the public contract.
- `GlobalExceptionHandler.java:33` logs only the message at DEBUG, so in production a 500 leaves no log line and no stack trace.

**What's good**
- The 409 `INSUFFICIENT_STOCK` mapping is the right status for a business conflict, and the error codes are stable strings the frontend can switch on.
- `@JsonInclude(NON_NULL)` keeps existing responses unchanged.

**Tests to add**
- A `@WebMvcTest` posting an invalid body expects 400 with field errors, and a GET to a POST-only route expects 405.
- A controller throwing `RuntimeException` returns a body without the exception text, and an ERROR log entry is captured with the stack trace.
