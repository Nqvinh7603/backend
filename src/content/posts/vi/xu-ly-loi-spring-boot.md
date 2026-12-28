---
title: "Custom exception và xử lý lỗi tập trung trong Spring Boot: @RestControllerAdvice, ProblemDetail, validation"
description: "Backend sửa lại một câu báo lỗi cho đúng chính tả và nút Đăng nhập trên app biến mất. Cách để chuyện đó không xảy ra: mỗi lỗi có một mã riêng, một chỗ duy nhất trả lỗi cho cả 50 endpoint, và dữ liệu sai bị chặn từ cửa vào."
date: 2026-11-17
area: spring
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [custom-exception, restcontrolleradvice, problem-detail, bean-validation, error-response]
---

> Cụm bài **Exception và xử lý lỗi**: [1. Exception trong Java](/posts/exception-trong-java) · **2. Custom exception và xử lý lỗi trong Spring Boot**

:::summary
Service ném exception mang một mã lỗi cố định, controller không bắt gì cả, và một class `@RestControllerAdvice` đổi mọi exception thành response cùng một dạng. App phía khách dựa vào mã đó, còn câu chữ thì bạn sửa lúc nào cũng được. Lỗi không lường trước chỉ trả một câu chung kèm mã để tra log.
:::

::::sheet
### Custom exception có mã lỗi
Tách lỗi **nghiệp vụ** (mình ném có chủ đích) khỏi lỗi hệ thống. Exception gốc là **unchecked** mang **mã lỗi** ổn định từ enum.

```java
public enum ErrorCode {
  USER_EMAIL_TAKEN(HttpStatus.CONFLICT,
      "The email is already registered"), ...
}
public class BusinessException
    extends RuntimeException {
  // gọi super(message), đừng tự khai field message
}
```

### Transactional và checked exception
Mặc định Spring chỉ **rollback** với `RuntimeException` và `Error`. Method `@Transactional` ném checked exception thì transaction vẫn **commit**.

- Dùng unchecked cho lỗi nghiệp vụ
- Hoặc `@Transactional(rollbackFor = Exception.class)`
- Checked buộc mọi tầng khai `throws`, gây nhiễu
- Rollback chỉ hoàn tác những gì nằm trong database

### Xử lý lỗi ở một chỗ
Controller và service chỉ ném; một **@RestControllerAdvice** map exception sang status, body và mức log. Kiểu exception **khớp gần nhất** thắng.

```mermaid
flowchart TD
  S["Service ném BusinessException"] --> C["Controller không try-catch"]
  C --> D["DispatcherServlet"]
  D --> R["ExceptionHandlerExceptionResolver"]
  R --> A["@RestControllerAdvice chọn handler"]
  A --> P["ProblemDetail JSON"]
```

### ProblemDetail và an toàn
**ProblemDetail** (RFC 9457) là format lỗi chuẩn: `type`, `title`, `status`, `detail`, thêm `code`, `traceId`, `errors`. Không bao giờ trả stack trace hay SQL.

| Lỗi | Status | Mức log |
| --- | --- | --- |
| Dữ liệu sai | 400 | WARN/INFO |
| Chưa xác thực / không quyền | 401 / 403 | WARN/INFO |
| Xung đột trạng thái | 409 | WARN/INFO |
| Lỗi không lường trước | 500 | ERROR + stack trace |

### Validate DTO ba lớp
DTO kiểm hình thức bằng **Bean Validation**, service kiểm nghiệp vụ, DB là chốt chặn cuối. Hầu hết constraint coi **null là hợp lệ**.

- `@Size(min = 10)` vẫn cho qua `null`: thêm `@NotBlank`
- Kế thừa `ResponseEntityExceptionHandler`: override `handleMethodArgumentNotValid`
- Spring 6.1+: tham số đơn sai trả 400, không cần `@Validated`
- `existsByUsername` rồi insert có race; UNIQUE constraint chặn thật

### Ghi nhớ
- Mã lỗi ổn định cho client; message có thể đổi.
- Lỗi từ filter, Spring Security không tới `@ControllerAdvice`.
- traceId trong response phải trùng với log và tracing.
- Starter validation phải thêm riêng từ Boot 2.3.
### Điểm phỏng vấn
- Checked exception có rollback không? → Không; chỉ `RuntimeException` và `Error`.
- Vì sao không trả stack trace? → Lộ thông tin nội bộ cho attacker.
- Lỗi Spring Security tới advice không? → Không; dùng `AuthenticationEntryPoint`, `AccessDeniedHandler`.
### Lỗi thường gặp
- Lưới `@ExceptionHandler(Exception.class)` nuốt `AccessDeniedException`, biến 403 thành 500.
- Khai `@ExceptionHandler(MethodArgumentNotValidException)` thêm: lỗi Ambiguous lúc khởi động.
- Try-catch trong 50 endpoint, mỗi chỗ một format lỗi.
::::

Màn hình đăng ký trên app điện thoại có một chi tiết nhỏ: email đã có người dùng thì hiện nút "Đăng nhập". Backend chỉ trả về `{"error": "Email da ton tai"}`, nên app đành so đúng từng chữ của câu đó. Một hôm có người bên backend thêm dấu cho tử tế, và cái nút biến mất.

Mở code backend ra thì có 50 endpoint (địa chỉ mà app gọi tới), cái nào cũng tự `try/catch`. Chỗ trả JSON, chỗ trả một chuỗi trơn. Có chỗ trả thẳng `e.getMessage()`, trong đó có cả câu SQL và tên bảng.

## Mỗi lỗi một mã

App cần một thứ không đổi để dựa vào. Vậy mỗi lỗi nghiệp vụ, tức lỗi do luật của chính bạn đặt ra như "email đã dùng" hay "không đủ số dư", được đặt một mã. Exception mang mã đó đi:

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found");
    final HttpStatus status; final String message;
    ErrorCode(HttpStatus s, String m) { status = s; message = m; }
}

public class BusinessException extends RuntimeException {
    final ErrorCode code;
    public BusinessException(ErrorCode code) { super(code.message); this.code = code; }
}
```

App so `USER_EMAIL_TAKEN`, còn câu chữ thì sửa hay dịch thoải mái. Mỗi mã đi kèm một HTTP status, con số cho biết kết quả của request: `CONFLICT` là 409, dữ liệu gửi lên đụng với thứ đang có. `NOT_FOUND` là 404, không tìm thấy. Khi thấy email trùng, service chỉ việc viết `throw new BusinessException(ErrorCode.USER_EMAIL_TAKEN)`.

Mình cho nó kế thừa `RuntimeException`, nhóm exception mà Java không bắt khai báo ([phần 1](https://steelreed.com/posts/exception-trong-java/) nói về hai nhóm này). Các hàm ở giữa đỡ phải ghi `throws`. Lý do nặng hơn nằm ở `@Transactional`: mặc định Spring chỉ rollback, tức huỷ những gì vừa ghi vào database, khi gặp `RuntimeException` hoặc `Error`. Kế thừa `Exception` thì báo lỗi xong, dữ liệu ghi dở vẫn được lưu. Câu lỗi thì đưa qua `super(...)`, quên là `getMessage()` trả về `null`.

## Một chỗ trả lời cho cả 50 endpoint

Giờ xoá hết `try/catch` trong controller. Exception bay ra khỏi controller thì Spring tìm tới class có gắn `@RestControllerAdvice` và gọi hàm nhận đúng loại exception đó:

```java
@RestControllerAdvice
class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    ProblemDetail business(BusinessException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(e.code.status, e.getMessage());
        p.setProperty("code", e.code.name());
        p.setProperty("traceId", Span.current().getSpanContext().getTraceId());
        return p;
    }
}
// 409 {"title":"Conflict","detail":"The email is already registered","code":"USER_EMAIL_TAKEN",...}
```

`ProblemDetail` là class có sẵn của Spring cho dạng response lỗi chuẩn RFC 9457. Mình dùng luôn, khỏi nghĩ ra dạng riêng. `traceId` là mã của từng request, khách đọc mã đó cho bạn thì bạn tìm ra đúng đoạn log. Dòng này cần app đã gắn OpenTelemetry, chưa có thì tạm bỏ.

```mermaid
flowchart LR
  C["Client"] --> DS["DispatcherServlet"]
  DS --> Ctrl["Controller: không try-catch"]
  Ctrl --> Svc["Service: ném BusinessException"]
  Svc -.->|"exception"| ADV["@RestControllerAdvice"]
  ADV --> PD["ProblemDetail + code + traceId"]
  F["Filter / Spring Security"] -.->|"không qua advice"| EP["EntryPoint, AccessDeniedHandler"]
```

Trong hình, `DispatcherServlet` là cửa nhận mọi request của Spring MVC. Nhánh dưới cùng là chỗ hay bị quên. Request thiếu token bị Spring Security chặn từ filter, lớp đứng trước controller, nên không bao giờ tới được class vừa viết. Muốn lỗi 401 (chưa đăng nhập) và 403 (không có quyền) ở đó có cùng dạng thì viết thêm `AuthenticationEntryPoint` và `AccessDeniedHandler`.

Còn lại là những lỗi không ai định trước, như database mất kết nối hay `NullPointerException`. Với chúng, trả 500 kèm một câu chung chung và `traceId`, còn câu lỗi gốc cùng stack trace thì ghi vào log ở mức ERROR. Lỗi nghiệp vụ chỉ cần mức INFO hoặc WARN, vì khách gõ trùng email thì không ai phải dậy lúc nửa đêm. Hàm bắt mọi thứ này dễ viết sai, bài tập 2 là một bản như vậy.

## Chặn dữ liệu sai từ cửa vào

Email để trống hay mật khẩu ba ký tự thì không cần tới service. Thêm `spring-boot-starter-validation` vào dự án rồi ghi điều kiện ngay trên class nhận dữ liệu:

```java
record RegisterRequest(
    @NotBlank @Email String email,
    @NotBlank @Size(min = 10) String password) {}

@PostMapping("/users")
UserResponse register(@Valid @RequestBody RegisterRequest request) {
    return userService.register(request);
}
```

`@Valid` là chữ bảo Spring kiểm, thiếu nó thì các điều kiện kia chỉ để ngắm. Chỗ vấp nhiều nhất là `null`: `@Size(min = 10)` đứng một mình vẫn cho `null` đi qua, vì phần lớn điều kiện chỉ xét khi có giá trị. Muốn bắt buộc phải có thì thêm `@NotBlank` hoặc `@NotNull`.

Dữ liệu sai thì khách nhận 400, do class ở mục trên kế thừa `ResponseEntityExceptionHandler`. Muốn trả thêm danh sách trường nào sai thì viết lại (override) hàm `handleMethodArgumentNotValid`. Viết thêm một `@ExceptionHandler` cho `MethodArgumentNotValidException` thì app không khởi động được, Spring báo Ambiguous vì có hai hàm cùng nhận một loại.

Riêng câu hỏi "email này có ai dùng chưa" thì phải hỏi database. Kiểm `existsByEmail` rồi mới lưu vẫn còn khe hở: hai request tới cùng lúc đều thấy chưa có ai, và cả hai cùng lưu. Chỉ ràng buộc UNIQUE trên cột email mới chặn được chắc chắn. Khi đó Spring ném `DataIntegrityViolationException`, bạn đổi nó thành `USER_EMAIL_TAKEN`, và cái nút trên app vẫn hiện đúng.

Phần DTO và cách đặt dạng response cho cả API thì có [bài riêng](https://steelreed.com/posts/dto-response-va-validation-rest-spring/).

## Bài tập

### Bài 1: Tài khoản ngân hàng

Viết class `BankAccount` có username, password và balance, cùng hai exception tự đặt: một cái checked (Java bắt phải xử lý) khi rút quá số dư, một cái unchecked khi mật khẩu ngắn hơn 6 ký tự. `main` bắt cả hai và lúc nào cũng in "Giao dịch kết thúc." Đề gọi exception đầu là `NegativeBalanceException`. Bạn có giữ tên đó không?

::::deep[Lời giải Bài 1]
`InvalidPasswordException extends RuntimeException`, ném trong constructor, vì người gọi đã đưa dữ liệu sai.

`InsufficientBalanceException extends Exception`, ném trong `withdraw(amount)` khi `amount > balance`. Người gọi buộc phải nghĩ tới trường hợp này, ví dụ hỏi lại số tiền khác. `withdraw` cũng nên từ chối số tiền từ 0 trở xuống bằng `IllegalArgumentException`, và tiền để trong `BigDecimal`.

`main` có một `try`, hai `catch`, và câu "Giao dịch kết thúc." nằm trong `finally` để lỗi hay không cũng in.

Tên `NegativeBalanceException` không đúng với chuyện xảy ra, vì số dư chưa bao giờ âm, chỉ là không đủ tiền. Đưa vào app Spring thì mình đổi cả hai thành `BusinessException` có mã, để `@Transactional` huỷ được phần đã ghi.
::::

### Bài 2: Hàm bắt mọi lỗi

AI thêm hàm này vào `GlobalExceptionHandler`, kèm câu "bắt mọi lỗi, client luôn nhận JSON":

```java
@ExceptionHandler(Exception.class)
ProblemDetail all(Exception e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, e.getMessage());
}
```

Từ đó, endpoint có `@PreAuthorize` (kiểm quyền trước khi chạy) trả 500 khi khách thiếu quyền, còn một lỗi database thì trả về nguyên câu SQL. Sửa thế nào?

::::deep[Lời giải Bài 2]
`@PreAuthorize` ném `AccessDeniedException` ngay trong lúc gọi controller, nên hàm này chộp được trước khi Spring Security kịp trả 403. Thêm một hàm riêng cho `AccessDeniedException` và `AuthenticationException`, trong đó chỉ `throw e`, để Spring Security xử lý tiếp.

Câu SQL lọt ra vì `e.getMessage()` của lỗi hệ thống chứa chi tiết bên trong. Trả một câu cố định như "Internal error" kèm `traceId`, còn exception thì ghi vào log ở mức ERROR.

Viết hai test bằng `@WebMvcTest`: khách thiếu quyền phải nhận 403, và khi service giả ném `DataAccessException` thì body không được chứa chữ `select`.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| global exception handler | /ˈɡloʊbəl/ | bộ xử lý lỗi tập trung | "We use a global exception handler so every endpoint returns the same error format." |
| error response | /ˈɛrər rɪˈspɒns/ | phản hồi lỗi | "Our error response includes a stable error code and a trace ID." |
| leak | /liːk/ | làm lộ | "Returning raw exception messages can leak internal details." |
| validation | /ˌvælɪˈdeɪʃən/ | kiểm tra hợp lệ | "Input validation happens at the boundary; business rules live in the service." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "The unique constraint is the real guarantee against duplicates." |
| race condition | /reɪs kənˈdɪʃən/ | tranh chấp đồng thời | "Check-then-insert has a race condition under concurrent requests." |
| rollback | /ˈroʊlbæk/ | hoàn tác giao dịch | "By default Spring only rolls back on unchecked exceptions." |
| fail fast | /feɪl fæst/ | báo lỗi sớm | "We validate early to fail fast before touching the database." |
| status code | /ˈsteɪtəs koʊd/ | mã trạng thái HTTP | "A duplicate email returns status code 409, not 500." |
| trace ID | /treɪs aɪ diː/ | mã truy vết của request | "The client gets a trace ID to send to support, and we look it up in the logs." |
