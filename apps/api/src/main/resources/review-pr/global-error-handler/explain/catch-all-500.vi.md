# Mọi lỗi phía client đều thành 500

`@ExceptionHandler(Exception.class)` trong `@RestControllerAdvice` chạy trước resolver mặc định của Spring MVC, nên nó bắt luôn các exception của framework vốn được trả 4xx: `MethodArgumentNotValidException` và `HttpMessageNotReadableException` (400), `HttpRequestMethodNotSupportedException` (405), `NoResourceFoundException` (404), `AuthorizationDeniedException` từ `@PreAuthorize` (403). Form để trống email giờ nhận `500 INTERNAL_ERROR`, không còn lỗi theo từng field. Client và gateway retry khi gặp 500, cảnh báo 5xx kêu vì lỗi của người dùng.

Sửa: kế thừa `ResponseEntityExceptionHandler` (giữ đúng status cho exception của Spring MVC và trả `ProblemDetail`), map exception nghiệp vụ một cách tường minh, chỉ để handler bắt-tất-cả cho lỗi thật sự bất ngờ.
