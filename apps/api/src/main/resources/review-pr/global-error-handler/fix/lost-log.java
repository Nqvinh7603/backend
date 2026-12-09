@ExceptionHandler(Exception.class)
public ResponseEntity<ApiError> handleUnexpected(Exception e, HttpServletRequest request) {
    String traceId = UUID.randomUUID().toString();
    // ERROR level, exception as the last argument: SLF4J prints the full stack trace.
    log.error("Unexpected error {} on {} {}", traceId, request.getMethod(), request.getRequestURI(), e);
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(new ApiError("INTERNAL_ERROR", "Something went wrong. Reference: " + traceId, traceId));
}
