# Every client error becomes a 500

`@ExceptionHandler(Exception.class)` in a `@RestControllerAdvice` runs before Spring MVC's default resolver, so it also catches the framework exceptions that used to map to 4xx: `MethodArgumentNotValidException` and `HttpMessageNotReadableException` (400), `HttpRequestMethodNotSupportedException` (405), `NoResourceFoundException` (404), and `AuthorizationDeniedException` from `@PreAuthorize` (403). A form with an empty email now gets `500 INTERNAL_ERROR` and no field errors. Clients and gateways retry 500s, and the 5xx alert fires for user mistakes.

Fix: extend `ResponseEntityExceptionHandler` (it keeps the correct status for Spring MVC exceptions and returns `ProblemDetail`), map your own exceptions explicitly, and keep the catch-all only for what is really unexpected.
