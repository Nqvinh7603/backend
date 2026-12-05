---
title: "Custom exception và xử lý lỗi tập trung trong Spring Boot: @RestControllerAdvice, ProblemDetail, validation"
description: "Thiết kế custom exception với mã lỗi, vì sao không try-catch ở mọi controller, @RestControllerAdvice và @ExceptionHandler, ProblemDetail (RFC 9457), thiết kế error response và validate DTO với Bean Validation."
date: 2026-11-17
area: java-core
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [custom-exception, restcontrolleradvice, problem-detail, bean-validation, error-response]
---

> Cụm bài **Exception và xử lý lỗi**: [1. Exception trong Java](/posts/exception-trong-java) · **2. Custom exception và xử lý lỗi trong Spring Boot**

[Phần 1](/posts/exception-trong-java) đi qua exception ở mức Java core. Bài này trả lời: lỗi nghiệp vụ là exception nào, bắt **ở đâu**, trả gì cho client; tức custom exception có mã lỗi, `@RestControllerAdvice`, `ProblemDetail` và Bean Validation.

:::summary
```mermaid
flowchart LR
  C["Client"] --> DS["DispatcherServlet"]
  DS --> Ctrl["Controller: không try-catch"]
  Ctrl --> Svc["Service: ném BusinessException"]
  Svc -.->|"exception"| ADV["@RestControllerAdvice"]
  ADV --> PD["ProblemDetail + code + traceId"]
  F["Filter / Spring Security"] -.->|"không qua advice"| EP["EntryPoint, AccessDeniedHandler"]
```

- Lỗi nghiệp vụ là exception **unchecked** mang **mã lỗi** ổn định (enum gồm HTTP status + message).
- Controller không try-catch; một **`@RestControllerAdvice`** map exception sang status, body và mức log.
- Trả **`ProblemDetail`** (RFC 9457); không trả stack trace hay SQL, client nhận `traceId`.
- Hầu hết constraint Bean Validation **coi null là hợp lệ**; thêm `@NotNull`/`@NotBlank`.
- `@Transactional` **vẫn commit** khi ném checked exception; check-then-insert có race, UNIQUE constraint mới chặn thật.

**Đọc tiếp nếu:** API của bạn trả lỗi mỗi chỗ một kiểu, hoặc bạn sắp duyệt global handler do AI viết.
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

## 1. Vấn đề

50 endpoint, mỗi cái tự try-catch: chỗ trả `{"error": "..."}`, chỗ trả chuỗi trơn, một chỗ trả nguyên `e.getMessage()` có câu SQL và tên bảng. Mobile phải so chuỗi message để biết "email đã dùng", rồi vỡ khi backend sửa chính tả.

## 2. Ý chính

Controller như nhân viên quầy chỉ chuyển khiếu nại lên; `@RestControllerAdvice` là một phòng chăm sóc khách hàng duy nhất trả lời theo cùng một mẫu. Mã lỗi phải **ổn định**: client rẽ nhánh theo nó, còn message có thể đổi hoặc được dịch.

| Loại | Ai ném | Ví dụ | Log |
| --- | --- | --- | --- |
| Business exception | logic của mình, có chủ đích | email đã dùng, số dư không đủ | WARN/INFO |
| System exception | framework, thư viện, hạ tầng | DB timeout, NPE | ERROR + stack trace + alert |

| Status | Khi nào |
| --- | --- |
| 400 | dữ liệu sai |
| 401 / 403 | chưa xác thực / không có quyền |
| 404 / 409 | không có tài nguyên / xung đột trạng thái |
| 422 | đúng cú pháp nhưng sai nghiệp vụ (tuỳ team) |
| 500 / 503 | lỗi server / phụ thuộc bên ngoài đang chết |

### 2.1 Bẫy hay gặp

| Bẫy | Hệ quả | Sửa |
| --- | --- | --- |
| Custom exception checked | `@Transactional` **commit** khi lỗi | unchecked, hoặc `rollbackFor = Exception.class` |
| Khai `private String message` trong exception | che field của `Throwable`, `getMessage()` ra `null` | gọi `super(message)` |
| Lưới `@ExceptionHandler(Exception.class)` | nuốt `AccessDeniedException` của `@PreAuthorize`, 403 thành 500 | handler ném lại lỗi security |
| `@Size(min = 10)` không kèm `@NotBlank` | `null` vẫn qua | thêm `@NotNull`/`@NotBlank` |
| `existsByUsername` rồi insert | hai request cùng qua | UNIQUE constraint, map `DataIntegrityViolationException` sang 409 |

401/403 sinh trong filter chain (thiếu token, rule URL) không bao giờ tới `@ControllerAdvice`: viết `AuthenticationEntryPoint` và `AccessDeniedHandler` trả cùng format.

## 3. Trong Java

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found");
    final HttpStatus status; final String message;
    ErrorCode(HttpStatus s, String m) { status = s; message = m; }
}

public class BusinessException extends RuntimeException {    // unchecked: rollback mặc định
    final ErrorCode code;
    public BusinessException(ErrorCode code) { super(code.message); this.code = code; }
}

@RestControllerAdvice
class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    ProblemDetail business(BusinessException e) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(e.code.status, e.getMessage());
        p.setProperty("code", e.code.name());                  // client rẽ nhánh theo code
        p.setProperty("traceId", Span.current().getSpanContext().getTraceId());
        return p;                                              // application/problem+json
    }
}
// 409 {"title":"Conflict","detail":"The email is already registered","code":"USER_EMAIL_TAKEN",...}
```

Lỗi validate: override `handleMethodArgumentNotValid` (khai thêm `@ExceptionHandler` cho nó gây lỗi Ambiguous khi khởi động). Từ Spring 6.1, constraint trên `@PathVariable`/`@RequestParam` chạy sẵn và ném `HandlerMethodValidationException` (400). Ngôn ngữ khác: NestJS có exception filter; ASP.NET Core có `ProblemDetails` sẵn.

::::deep[Validate ở đâu]
| Lớp | Kiểm gì |
| --- | --- |
| DTO (Bean Validation) | hình thức: `@NotBlank`, `@Size`, `@Email`, `@Pattern`, `@Valid` cho object lồng |
| Service | nghiệp vụ: username đã tồn tại chưa |
| Database | NOT NULL, UNIQUE, FK, CHECK: chốt chặn cuối |

`spring-boot-starter-validation` không còn nằm sẵn trong `starter-web` từ Boot 2.3. `@Valid` trên method của service cần `@Validated` ở class để có proxy; gọi nội bộ (`this.create(...)`) bỏ qua validation. `BindingResult` trong controller tuỳ biến được từng endpoint nhưng lặp như try-catch; mặc định để lỗi bay ra global handler.
::::

## 4. Làm việc với AI

**Giao cho AI:** enum mã lỗi từ danh sách nghiệp vụ, global handler, test `@WebMvcTest` cho từng mã lỗi.

**Tự kiểm trong code AI viết:**

- [ ] Không try-catch trong controller để tự dựng response lỗi.
- [ ] Response lỗi không có stack trace, SQL, tên class; có `code` và `traceId`.
- [ ] Custom exception là unchecked, constructor gọi `super(message)` (và `super(message, cause)`).
- [ ] Lưới `Exception.class` không nuốt `AccessDeniedException`/`AuthenticationException`.
- [ ] Mọi "chưa có thì tạo" có UNIQUE constraint phía DB.

## 5. Bài tập

### Bài 1: Tài khoản ngân hàng

Viết `BankAccount` (username, password, balance) với hai exception tự định nghĩa: một **checked** khi rút quá số dư, một **unchecked** khi mật khẩu ngắn hơn 6 ký tự. `main` bắt cả hai và luôn in "Giao dịch kết thúc." Đề gọi exception checked là `NegativeBalanceException`; tên đó có ổn không?

::::deep[Lời giải Bài 1]
- `InvalidPasswordException extends RuntimeException`: ném trong constructor, lỗi do người gọi truyền sai.
- `InsufficientBalanceException extends Exception`: ném trong `withdraw(amount)` khi `amount > balance`; người gọi buộc phải xử lý (ví dụ hỏi số tiền khác).
- `main`: `try { ... } catch (InsufficientBalanceException e) { ... } catch (InvalidPasswordException e) { ... } finally { System.out.println("Giao dịch kết thúc."); }`.
- Tên: số dư không hề âm, thứ bị thiếu là tiền, nên `InsufficientBalanceException` nói đúng hơn. Thêm kiểm `amount <= 0` (`IllegalArgumentException`) và dùng `BigDecimal` cho tiền.
- Trong Spring, cả hai sẽ là unchecked `BusinessException` với mã lỗi, để `@Transactional` rollback và global handler trả 409/400.
::::

### Bài 2: Handler AI viết

AI thêm vào advice: `@ExceptionHandler(Exception.class) ProblemDetail all(Exception e) { return ProblemDetail.forStatusAndDetail(INTERNAL_SERVER_ERROR, e.getMessage()); }` kèm mô tả "bắt mọi lỗi, client luôn nhận JSON". Sau đó endpoint có `@PreAuthorize` trả 500 khi user thiếu quyền, và một lỗi DB trả về câu SQL. Sửa thế nào?

::::deep[Lời giải Bài 2]
- **403 thành 500**: `@PreAuthorize` ném `AccessDeniedException` bên trong lời gọi controller, lưới bắt `Exception` nuốt nó. Thêm handler cho `AccessDeniedException` và `AuthenticationException` ném lại (`throw e`) để Spring Security trả 403/401.
- **Lộ SQL**: `e.getMessage()` của lỗi hệ thống chứa chi tiết nội bộ. Lưới chỉ trả message chung ("Internal error") kèm `traceId`; chi tiết và stack trace vào log ở mức ERROR.
- Test: `@WebMvcTest` cho user thiếu quyền mong 403; giả lập `DataAccessException` mong body không chứa `select`.
::::

## Tóm tắt

- Lỗi nghiệp vụ unchecked, mang mã lỗi ổn định.
- Một `@RestControllerAdvice` trả `ProblemDetail`; controller không try-catch.
- Không trả stack trace hay SQL; client nhận `code` và `traceId`.
- Lỗi filter và Spring Security cần entry point riêng.
- Constraint coi null là hợp lệ; UNIQUE constraint chặn race thật.

Đọc thêm: [DTO, response và validation cho REST API](/posts/dto-response-va-validation-rest-spring).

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
