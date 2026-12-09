# Unexpected errors disappear from the server logs

Before this PR an unhandled exception reached the servlet container, which logged it at ERROR with the stack trace. Now the advice handles it, so Spring and Tomcat log nothing, and the only line is `log.debug(...)` with the message alone. Production runs at INFO, so a NullPointerException hitting 3% of checkouts leaves zero lines in the logs: on-call sees the 5xx graph rise and has nothing to read.

Fix: in the catch-all, `log.error("Unexpected error on {} {}", request.getMethod(), request.getRequestURI(), e)`, passing the exception as the last argument so SLF4J prints the stack trace. Put the same `traceId` in the log and in the response.
