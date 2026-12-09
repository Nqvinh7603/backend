public record ApiError(String code, String message, String traceId) {
}

@ExceptionHandler(Exception.class)
public ResponseEntity<ApiError> handleUnexpected(Exception e, HttpServletRequest request) {
    String traceId = UUID.randomUUID().toString();
    log.error("Unexpected error {} on {} {}", traceId, request.getMethod(), request.getRequestURI(), e);
    // Generic text only: no exception message, no stack trace, no SQL.
    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
            .body(new ApiError("INTERNAL_ERROR", "Something went wrong. Reference: " + traceId, traceId));
}
