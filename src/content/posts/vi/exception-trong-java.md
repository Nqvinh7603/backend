---
title: "Exception trong Java và xử lý lỗi tập trung trong Spring Boot"
description: "Từ checked/unchecked, try-catch-finally, call stack đến @RestControllerAdvice, ProblemDetail, validation và cách thiết kế error response cho API."
date: 2026-11-17
area: java-core
level: mid
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-with-resources, restcontrolleradvice, problem-detail, bean-validation]
---

Chương trình nào rồi cũng gặp lỗi: file không tồn tại, mạng chập chờn, người dùng gửi dữ liệu sai, chia cho 0. Nếu không xử lý, lỗi sẽ làm thread hiện tại dừng lại (với một app console thì cả chương trình chết). **Exception** là cơ chế của Java để tách phần *phát hiện lỗi* ra khỏi phần *xử lý lỗi*: chỗ phát hiện chỉ việc "ném" ra, còn chỗ nào có đủ ngữ cảnh để xử lý thì "bắt" lại.

Bài này đi qua hai tầng:

1. **Java core**: cây kế thừa `Throwable`, checked vs unchecked, `throw`/`throws`, `try-catch-finally`, exception lan truyền qua call stack.
2. **Spring Boot**: tại sao không nên try-catch ở mọi controller, cách gom xử lý lỗi về một chỗ với `@RestControllerAdvice`, trả lỗi theo chuẩn `ProblemDetail`, validate DTO và thiết kế error response.

## 1. Exception là gì

Exception là một **object** mô tả một sự cố xảy ra lúc chạy. Vì là object nên nó được định nghĩa bởi class, có field (message, cause, stack trace) và có thể kế thừa. Ta hoàn toàn có thể tự định nghĩa exception riêng.

Luồng cơ bản:

- Một method (callee) phát hiện lỗi, tạo một instance exception và ném ra bằng `throw`.
- Method gọi nó (caller) có thể bắt (`catch`) và xử lý, hoặc để exception tiếp tục bay lên trên.
- Nếu không ai bắt, exception lên tới đỉnh stack của thread, JVM in stack trace và thread đó kết thúc.

Lợi ích lớn nhất: code nghiệp vụ không bị trộn lẫn với hàng loạt `if (errorCode != 0)` như kiểu C. Chỗ phát hiện lỗi thường không biết nên làm gì (retry? báo người dùng? rollback?), còn chỗ xử lý thì biết.

## 2. Cây kế thừa Throwable

```mermaid
flowchart LR
  Object --> Throwable
  Throwable --> Exception
  Throwable --> Error
  Exception --> IOException
  Exception --> SQLException
  Exception --> ClassNotFoundException
  Exception --> RuntimeException
  RuntimeException --> NullPointerException
  RuntimeException --> IllegalArgumentException
  RuntimeException --> ArithmeticException
  RuntimeException --> IndexOutOfBoundsException
  IllegalArgumentException --> NumberFormatException
  Error --> OutOfMemoryError
  Error --> StackOverflowError
  Error --> LinkageError
```

- `Throwable`: gốc của mọi thứ có thể `throw`. Chỉ object là `Throwable` (hoặc con của nó) mới ném được.
- `Error`: sự cố nghiêm trọng ở mức JVM/môi trường (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`). App thường **không nên** bắt và cố "chữa".
- `Exception`: lỗi mà app có thể dự liệu và xử lý.
- `RuntimeException`: nhánh con của `Exception`, thường là lỗi lập trình hoặc vi phạm điều kiện đầu vào.

### Checked vs unchecked

:::tradeoff[Checked vs unchecked exception]{level=junior}
Java chia exception thành hai nhóm, và lựa chọn nhóm nào quyết định caller phải làm gì:

| | Checked | Unchecked |
| --- | --- | --- |
| Thuộc nhóm | `Exception` trừ nhánh `RuntimeException` | `RuntimeException`, `Error` và các lớp con |
| Compiler kiểm tra? | Có: phải **catch hoặc khai báo `throws`** | Không bắt buộc |
| Ý nghĩa thường gặp | Sự cố bên ngoài, có thể phục hồi: I/O, mạng, file | Bug, vi phạm contract: null, index sai, tham số sai |
| Ví dụ | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `IllegalStateException` |
:::

:::pitfall[Checked exception không bắt buộc phải nằm trong try-catch]{level=junior}
Quy tắc của compiler với checked exception là "catch or declare": hoặc bắt nó, hoặc khai báo `throws` để đẩy trách nhiệm cho caller. Ngoài ra, nói "unchecked = lỗi logic" chỉ đúng với `RuntimeException`; `Error` cũng là unchecked nhưng không phải lỗi logic của bạn.
:::

:::til[Checked/unchecked chỉ tồn tại ở compiler]{level=mid}
Ở bytecode, JVM không phân biệt checked và unchecked exception; đó chỉ là luật của compiler Java. Đó là lý do Kotlin, Scala và Lombok `@SneakyThrows` có thể ném checked exception mà không khai báo.
:::

## 3. Ném exception: `throw` và `throws`

- `throw` là **câu lệnh**: ném một instance cụ thể ra ngay lúc này.
- `throws` là **một phần chữ ký method**: liệt kê các checked exception method có thể ném ra để caller biết mà xử lý.

```java
public class AccountService {

    // Checked: caller bắt buộc phải xử lý hoặc khai báo tiếp
    public String readStatement(Path file) throws IOException {
        return Files.readString(file);
    }

    // Unchecked: không cần khai báo, nhưng nên ghi vào Javadoc
    public void withdraw(Account account, long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("amount must be positive, got " + amount);
        }
        if (account.balance() < amount) {
            throw new InsufficientBalanceException(account.id(), amount);
        }
        // ...
    }
}
```

Override có ràng buộc: method ghi đè **không được ném thêm checked exception rộng hơn** method cha. Nếu interface khai báo `void run()` không có `throws`, implementation không thể ném `IOException`.

## 4. Bắt exception: `try-catch`

```java
try {
    String content = Files.readString(path);
    int value = Integer.parseInt(content.trim());
    process(value);
} catch (NoSuchFileException e) {          // cụ thể nhất trước
    log.warn("Config file missing: {}", path);
} catch (NumberFormatException | IllegalStateException e) {  // multi-catch
    log.warn("Bad config content", e);
} catch (IOException e) {                   // tổng quát hơn sau
    throw new UncheckedIOException(e);
}
```

Các quy tắc cần nhớ:

- Các `catch` được xét **từ trên xuống**, và **chỉ một** handler đầu tiên khớp được chạy.
- Thứ tự quan trọng: **lớp con đặt trước, lớp cha đặt sau**. Đặt `catch (IOException)` trước `catch (NoSuchFileException)` thì compiler báo lỗi "exception has already been caught", vì block sau không bao giờ tới được.
- Multi-catch `catch (A | B e)`: `A` và `B` **không được** có quan hệ cha con (compile error), và biến `e` là effectively final.
- Nếu không muốn xử lý ở đây, cứ để nó bay lên (với checked thì khai báo `throws`).

### Exception lan truyền qua call stack

Giả sử `main` gọi `method1`, `method1` gọi `method2`, `method2` gọi `method3`, và mỗi tầng có `try-catch` riêng cho một loại exception khác nhau (`Ex1`, `Ex2`, `Ex3`). `method3` ném exception:

```mermaid
sequenceDiagram
  participant M as main (catch Ex1)
  participant A as method1 (catch Ex2)
  participant B as method2 (catch Ex3)
  participant C as method3
  M->>A: gọi
  A->>B: gọi
  B->>C: gọi
  C--)B: ném exception
  Note over B: Có phải Ex3? Có thì xử lý, chạy tiếp code sau try-catch của method2
  B--)A: Không khớp: frame method2 bị pop, ném tiếp lên
  Note over A: Có phải Ex2? Có thì xử lý, phần còn lại của method2 bị bỏ qua
  A--)M: Không khớp: frame method1 bị pop
  Note over M: Có phải Ex1? Không khớp thì thread kết thúc, in stack trace
```

Ba trường hợp:

- **Exception là `Ex3`**: `method2` bắt được. Phần còn lại trong `try` của `method2` (sau lời gọi `method3`) bị bỏ qua, nhưng code **sau** khối try-catch của `method2` chạy bình thường. `method1` và `main` không hề biết có lỗi.
- **Exception là `Ex2`**: `method2` không bắt được nên frame của nó bị bỏ, exception đi lên `method1` và được xử lý ở đó. Code sau try-catch của `method1` chạy tiếp.
- **Exception là `Ex1`**: đi tới tận `main`.
- Không khớp ở đâu cả: thread chết, `UncaughtExceptionHandler` mặc định in stack trace.

Về cơ chế, mỗi method có một **exception table** trong bytecode (khoảng lệnh `from..to`, `target`, `type`). Khi có exception, JVM tra bảng của frame hiện tại; không thấy entry nào khớp thì pop frame và tra tiếp frame của caller (stack unwinding).

## 5. `finally`

`finally` chạy dù `try` kết thúc bình thường, ném exception, hay `return` giữa chừng. Dùng để dọn tài nguyên.

```java
try {
    step1();
    step2();        // có thể ném exception
    step3();
} catch (BusinessException e) {
    recover();
} finally {
    cleanup();      // (*)
}
afterAll();         // (**)
```

| Tình huống | `step3` | `recover` | `cleanup` (*) | `afterAll` (**) |
| --- | --- | --- | --- | --- |
| Không có exception | chạy | không | chạy | chạy |
| `step2` ném `BusinessException` | bỏ qua | chạy | chạy | chạy |
| `step2` ném loại khác (không khớp catch) | bỏ qua | không | **chạy** | **không**: exception bay lên caller |
| `recover()` lại ném exception | | | chạy | không |

"`finally` luôn chạy" có ngoại lệ: `System.exit()`, JVM crash/bị `kill -9`, thread bị treo vô hạn trong `try`, hoặc daemon thread khi JVM tắt.

### Bẫy với `finally`

:::pitfall[`return` trong `finally` nuốt mất exception của `try`]{level=mid}
```java
static int trap() {
    try {
        throw new IllegalStateException("boom");
    } finally {
        return 42;   // nuốt luôn exception, method trả 42
    }
}
```

`return` (hoặc `throw`) trong `finally` sẽ **ghi đè** kết quả hoặc exception của `try`. Exception gốc biến mất không dấu vết. Đừng bao giờ `return` trong `finally`.
:::

### try-with-resources (Java 7+)

:::tradeoff[try-with-resources vs tự đóng resource trong `finally`]{level=mid}
Thay vì tự đóng resource trong `finally`, dùng try-with-resources với mọi thứ implement `AutoCloseable`:

```java
try (var conn = dataSource.getConnection();
     var ps = conn.prepareStatement("SELECT name FROM users WHERE id = ?")) {
    ps.setLong(1, id);
    try (var rs = ps.executeQuery()) {
        return rs.next() ? rs.getString(1) : null;
    }
}
```

- Resource được đóng theo **thứ tự ngược** lúc mở.
- Nếu cả thân `try` lẫn `close()` cùng ném exception, exception của thân `try` là exception chính, exception của `close()` được gắn vào qua `getSuppressed()`. Viết tay bằng `finally` thì thường exception của `close()` đè mất exception gốc.
:::

## 6. Khi nào nên dùng exception

- Method nên ném exception khi nó **không thể hoàn thành đúng contract** và caller là nơi có đủ ngữ cảnh để quyết định.
- Handler không xử lý nổi thì **ném lại** (rethrow) hoặc bọc vào exception có ngữ nghĩa cao hơn, nhưng **luôn giữ cause**:

```java
try {
    paymentGateway.charge(order);
} catch (IOException e) {
    throw new PaymentUnavailableException("Gateway unreachable for order " + order.id(), e); // giữ cause
}
```

- **Không** dùng exception cho luồng điều khiển bình thường (ví dụ dùng `NumberFormatException` để kiểm tra chuỗi có phải số không trong vòng lặp nóng). Tạo exception tốn chi phí vì `fillInStackTrace()` phải đi qua toàn bộ stack.
- **Không** nuốt exception: `catch (Exception e) {}` là nguồn của những bug mất cả ngày để tìm. Tối thiểu phải log kèm stack trace, hoặc ném lại.
- **Không** bắt `Throwable`/`Error` trừ ở biên ngoài cùng (top-level handler, framework).
- `InterruptedException`: nếu bắt mà không ném lại, phải gọi `Thread.currentThread().interrupt()` để khôi phục cờ interrupt.

### Đi sâu hơn: chi phí và hiệu năng

- Chi phí lớn nhất của exception nằm ở việc **chụp stack trace** khi khởi tạo, không phải ở `throw`/`catch`. Stack càng sâu (Spring + Hibernate dễ có 100+ frame) càng tốn.
- Với exception dùng cho nghiệp vụ, tần suất cao, không cần stack trace, có thể dùng constructor `Throwable(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace)` với `writableStackTrace = false`.
:::pitfall[`OmitStackTraceInFastThrow` làm NPE trên production mất stack trace]{level=senior}
HotSpot có tối ưu `-XX:+OmitStackTraceInFastThrow` (bật mặc định): khi một `NullPointerException`/`ArithmeticException` ném lặp lại nhiều lần ở cùng chỗ trong code đã JIT, JVM dùng lại một instance **không có stack trace**. Nếu log production chỉ thấy `java.lang.NullPointerException` trơn, không có dòng nào, đây là thủ phạm; tìm log đầu tiên của lỗi đó hoặc tắt cờ để debug.
:::
:::til[Helpful NullPointerException (Java 14+)]{level=junior}
Java 14+ có **helpful NullPointerException** (bật mặc định từ 15): message cho biết chính xác biến nào null, ví dụ `Cannot invoke "String.length()" because "user.name" is null`.
:::

### Checked exception và lambda

`Function`, `Supplier`... không khai báo `throws`, nên lambda không ném checked exception được. Cách thường dùng: bọc vào unchecked (`UncheckedIOException`) ngay trong lambda, hoặc tự định nghĩa functional interface có `throws`. Đây cũng là một lý do nhiều framework hiện đại (Spring, Hibernate) chuyển hẳn sang unchecked exception.

## 7. Custom exception

Tạo exception riêng giúp phân biệt:

- **System exception**: do hệ thống, framework, thư viện ném (DB timeout, NPE, lỗi I/O).
- **Business/custom exception**: do logic của mình ném có chủ đích (email đã được dùng, số dư không đủ, đơn hàng đã huỷ).

Một thiết kế gọn: một exception gốc mang **mã lỗi** ổn định, các lỗi cụ thể dùng enum.

```java
public enum ErrorCode {
    USER_EMAIL_TAKEN(HttpStatus.CONFLICT, "The email is already registered"),
    USERNAME_TAKEN(HttpStatus.CONFLICT, "The username is already taken"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "User not found"),
    ORDER_ALREADY_PAID(HttpStatus.CONFLICT, "Order has already been paid"),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Request is invalid"),
    INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }
    public HttpStatus status() { return status; }
    public String defaultMessage() { return defaultMessage; }
}

public class BusinessException extends RuntimeException {
    private final ErrorCode code;

    public BusinessException(ErrorCode code) {
        super(code.defaultMessage());     // truyền message lên Throwable
        this.code = code;
    }
    public BusinessException(ErrorCode code, String detail) {
        super(detail);
        this.code = code;
    }
    public ErrorCode code() { return code; }
}
```

:::pitfall[Field `message` tự khai báo trong custom exception làm `getMessage()` trả null]{level=mid}
Mẫu hay gặp trong tài liệu: khai báo `private String message;` bên trong class exception rồi gán vào đó. Field này **che** (shadow) field `detailMessage` của `Throwable`, nên nếu không override `getMessage()` thì `getMessage()` trả `null` và log không có message. Hãy gọi `super(message)`.
:::

:::tradeoff[Custom exception nên là checked hay unchecked]{level=mid}
Nên là **unchecked**. Lỗi nghiệp vụ thường được xử lý tập trung ở một chỗ (global handler), các tầng ở giữa không làm gì với nó. Checked exception sẽ buộc mọi tầng phải khai báo `throws`, gây nhiễu mà không thêm giá trị.
:::

### Gotcha: `@Transactional` và checked exception

:::pitfall[`@Transactional` vẫn commit khi method ném checked exception]{level=mid}
Mặc định Spring chỉ **rollback** khi gặp `RuntimeException` hoặc `Error`. Nếu method `@Transactional` ném checked exception, transaction vẫn **commit**. Hoặc dùng unchecked, hoặc khai báo `@Transactional(rollbackFor = Exception.class)`. Đây là câu hỏi phỏng vấn rất hay gặp.
:::

## 8. Exception trong Spring Boot

### Vấn đề của try-catch ở mọi nơi

```java
@PostMapping("/users")
public ResponseEntity<?> create(@RequestBody CreateUserRequest req) {
    try {
        return ResponseEntity.ok(userService.create(req));
    } catch (BusinessException e) {
        return ResponseEntity.status(409).body(e.getMessage());
    } catch (Exception e) {
        log.error("create user failed", e);
        return ResponseEntity.status(500).body("error");
    }
}
```

Nhân đoạn này lên 50 endpoint: lặp code, mỗi người viết một format lỗi khác nhau, dễ quên log, dễ lộ thông tin. Giải pháp: để controller ném thoải mái, gom xử lý về **một chỗ**.

### `@ControllerAdvice` và `@ExceptionHandler`

- `@ExceptionHandler(X.class)`: method xử lý exception kiểu `X` (và lớp con).
- `@ControllerAdvice`: đánh dấu một class chứa các handler dùng chung cho **mọi** controller. `@RestControllerAdvice` = `@ControllerAdvice` + `@ResponseBody`.

```mermaid
flowchart LR
  C[Client] --> DS[DispatcherServlet]
  DS --> Ctrl[Controller]
  Ctrl --> Svc[Service]
  Svc -- throw BusinessException --> Ctrl
  Ctrl -- exception bay ra --> DS
  DS --> HER[ExceptionHandlerExceptionResolver]
  HER --> Adv["@RestControllerAdvice<br/>chọn @ExceptionHandler khớp nhất"]
  Adv -- ProblemDetail JSON --> C
```

Spring chọn handler **khớp gần nhất** theo cây kế thừa (không phụ thuộc thứ tự khai báo method). Handler đặt ngay trong controller được ưu tiên hơn handler trong advice. Nếu có nhiều advice, thứ tự được quyết định bởi `@Order`.

### ProblemDetail (RFC 9457)

Từ Spring 6 / Spring Boot 3, Spring hỗ trợ sẵn `ProblemDetail`: format lỗi chuẩn theo RFC 9457 (bản thay thế RFC 7807), content type `application/problem+json`:

```json
{
  "type": "https://api.example.com/errors/user-email-taken",
  "title": "Conflict",
  "status": 409,
  "detail": "The email is already registered",
  "instance": "/api/users",
  "code": "USER_EMAIL_TAKEN",
  "traceId": "6f1c2a9e8b7d4c10"
}
```

Các field chuẩn là `type`, `title`, `status`, `detail`, `instance`; được phép thêm field mở rộng như `code`, `traceId`, `errors`.

Bật `spring.mvc.problemdetails.enabled=true` để các exception có sẵn của Spring MVC (sai method, thiếu param, body sai JSON...) tự trả về `ProblemDetail`. Hoặc tự kế thừa `ResponseEntityExceptionHandler`.

```java
@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    // 1. Lỗi nghiệp vụ: lỗi "dự kiến", log mức WARN/INFO, không cần stack trace
    @ExceptionHandler(BusinessException.class)
    ProblemDetail handleBusiness(BusinessException ex, HttpServletRequest req) {
        ErrorCode code = ex.code();
        log.info("Business error {} on {}: {}", code, req.getRequestURI(), ex.getMessage());
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(code.status(), ex.getMessage());
        pd.setType(URI.create("https://api.example.com/errors/" + code.name().toLowerCase().replace('_', '-')));
        pd.setProperty("code", code.name());
        return pd;
    }

    // 2. Lỗi validate @RequestBody: ghi đè hook có sẵn của ResponseEntityExceptionHandler
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Request is invalid");
        pd.setProperty("code", ErrorCode.VALIDATION_FAILED.name());
        pd.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(fe -> Map.of("field", fe.getField(),
                                  "message", Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid")))
                .toList());
        return ResponseEntity.badRequest().body(pd);
    }

    // 3. Lưới an toàn cuối cùng: log ERROR kèm stack trace, KHÔNG trả chi tiết cho client
    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnknown(Exception ex, HttpServletRequest req) {
        log.error("Unhandled error on {} {}", req.getMethod(), req.getRequestURI(), ex);
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong, please try again later");
        pd.setProperty("code", ErrorCode.INTERNAL.name());
        return pd;
    }
}
```

### Thiết kế error response

- **Không trả chi tiết nội bộ cho client**: không stack trace, không câu SQL, không tên class, không message của exception hệ thống. Đó là thông tin cho attacker (lộ phiên bản thư viện, cấu trúc bảng). Chi tiết đi vào log; client chỉ nhận message an toàn kèm **traceId** để đối chiếu log.
- **Mã lỗi ổn định** (`code`) để frontend/mobile xử lý theo logic, đừng bắt họ so sánh chuỗi message (message có thể đổi, có thể dịch).
- **HTTP status đúng ngữ nghĩa**: 400 dữ liệu sai, 401 chưa xác thực, 403 không có quyền, 404 không có tài nguyên, 409 xung đột trạng thái, 422 đúng cú pháp nhưng sai nghiệp vụ (tuỳ team), 429 quá rate limit, 500 lỗi server, 503 phụ thuộc bên ngoài đang chết.
- **Một format duy nhất** cho toàn hệ thống, kể cả lỗi từ filter/Spring Security (những lỗi xảy ra trước `DispatcherServlet` không đi qua `@ControllerAdvice`; phải xử lý bằng `AuthenticationEntryPoint`, `AccessDeniedHandler` hoặc trang lỗi `/error`).
- **Log đúng mức**: lỗi 4xx thường là lỗi của client, log WARN/INFO là đủ; 5xx log ERROR có stack trace và nên có alert.
- Spring Boot mặc định `server.error.include-stacktrace=never` và `include-message=never`. Đừng bật chúng ở production.

## 9. Validate DTO

### Các tầng trong một project Spring Boot

| Tầng | Trách nhiệm |
| --- | --- |
| Controller | Nhận request, map endpoint, chuyển đổi DTO, gọi service |
| DTO | Chở dữ liệu giữa các tầng/qua API, tránh lộ field nhạy cảm của entity |
| Service | Logic nghiệp vụ, transaction, gọi repository |
| Repository | Truy vấn, thao tác dữ liệu |
| Entity | Ánh xạ bảng trong database |

Validation nên có ở **nhiều lớp**: kiểm tra hình thức ở biên (DTO), kiểm tra nghiệp vụ ở service, và constraint ở database (NOT NULL, UNIQUE, FK, CHECK) là chốt chặn cuối.

### Bean Validation với `spring-boot-starter-validation`

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```

Starter này kéo Hibernate Validator (implementation của Jakarta Bean Validation). Từ Spring Boot 2.3, nó **không còn** nằm sẵn trong `spring-boot-starter-web`, phải thêm riêng.

| Annotation | Kiểm tra |
| --- | --- |
| `@NotNull` | khác null |
| `@NotEmpty` | khác null và không rỗng (String, Collection, Map, mảng) |
| `@NotBlank` | String khác null và có ít nhất một ký tự không phải khoảng trắng |
| `@Null` | phải là null (ví dụ `id` khi tạo mới) |
| `@Size(min, max)` | độ dài String/Collection/Map/mảng |
| `@Min`, `@Max` | số nguyên trong khoảng |
| `@Positive`, `@PositiveOrZero`, `@Negative`, `@NegativeOrZero` | dấu của số |
| `@Digits(integer, fraction)` | số chữ số phần nguyên/phần thập phân |
| `@Pattern(regexp)` | khớp regex |
| `@Email` | định dạng email |
| `@Past`, `@PastOrPresent`, `@Future`, `@FutureOrPresent` | ngày giờ so với hiện tại |
| `@AssertTrue`, `@AssertFalse` | boolean |
| `@Valid` | validate tiếp **object lồng bên trong** (cascade) |

:::pitfall[Hầu hết constraint Bean Validation coi null là hợp lệ]{level=junior}
Chi tiết hay bị bỏ qua: hầu hết constraint (`@Size`, `@Email`, `@Min`, `@Pattern`...) coi **null là hợp lệ**. `@Size(min = 10) String password` vẫn cho qua `null`. Muốn bắt buộc thì kết hợp với `@NotNull`/`@NotBlank`.
:::

```java
public record CreateUserRequest(
        @NotBlank @Size(max = 50) String username,
        @NotBlank @Size(min = 10, max = 72) String password,   // bcrypt chỉ dùng 72 byte đầu
        @NotBlank @Email String email,
        @NotNull @Past LocalDate birthDate,
        @Valid @NotNull AddressDto address,
        @Size(max = 5) List<@NotBlank String> tags                // validate từng phần tử
) {}
```

### Hai cách xử lý khi validate thất bại

**Cách 1: tham số `BindingResult` trong controller.** Đặt ngay sau tham số được validate. Khi có `BindingResult`, Spring **không ném exception** mà để controller tự xử lý.

```java
@PostMapping("/users")
public ResponseEntity<?> create(@Valid @RequestBody CreateUserRequest req, BindingResult result) {
    if (result.hasErrors()) {
        Map<String, String> errors = result.getFieldErrors().stream()
                .collect(Collectors.toMap(FieldError::getField,
                        fe -> Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid"),
                        (first, second) -> first));
        return ResponseEntity.badRequest().body(errors);
    }
    return ResponseEntity.status(HttpStatus.CREATED).body(userService.create(req));
}
```

:::tradeoff[`BindingResult` trong controller vs global exception handler cho lỗi validate]{level=mid}
**Cách 1: tham số `BindingResult` ngay sau tham số `@Valid`.** Spring không ném exception, controller tự xử lý lỗi. Ưu điểm: tuỳ biến từng endpoint. Nhược điểm: lặp lại ở mọi endpoint, giống y vấn đề try-catch.

**Cách 2: để exception bay ra và bắt ở global handler** (`@RestControllerAdvice`, override `handleMethodArgumentNotValid`). Đây là cách nên dùng mặc định.
:::

:::pitfall[Khai báo `@ExceptionHandler(MethodArgumentNotValidException)` khi đã kế thừa `ResponseEntityExceptionHandler` gây lỗi Ambiguous]{level=mid}
Tài liệu gốc nói bắt `BindException`. Chính xác hơn, với `@Valid @RequestBody` Spring ném **`MethodArgumentNotValidException`**. Từ Spring 5.3 nó là lớp con của `BindException` nên handler cho `BindException` vẫn bắt được, nhưng nếu bạn kế thừa `ResponseEntityExceptionHandler` thì lớp cha đã có handler riêng cho `MethodArgumentNotValidException`; tự khai báo thêm `@ExceptionHandler` cho chính exception đó sẽ gây lỗi "Ambiguous @ExceptionHandler" lúc khởi động. Hãy override `handleMethodArgumentNotValid`.
:::

### Validate `@PathVariable` và `@RequestParam`

Đặt constraint thẳng lên tham số:

```java
@GetMapping("/users/{id}")
public UserResponse get(@PathVariable @Positive long id,
                        @RequestParam(defaultValue = "20") @Max(100) int size) { ... }
```

Cách nó hoạt động khác nhau theo phiên bản, và đây là chỗ tài liệu "làm tương tự DTO" chưa đủ:

| Phiên bản | Điều kiện | Exception khi sai | Mặc định trả |
| --- | --- | --- | --- |
| Spring 6.0 trở về trước | Phải có `@Validated` trên class controller (method validation qua AOP proxy) | `ConstraintViolationException` | **500** nếu không tự handle |
| Spring 6.1+ (Boot 3.2+) | Built-in method validation, không cần `@Validated` | `HandlerMethodValidationException` | 400 |

Nếu đang dùng kiểu cũ, nhớ thêm handler map `ConstraintViolationException` sang 400.

### Validate thủ công

Chỉ tự viết validate khi thư viện không làm được, ví dụ cần gọi hệ thống khác, hoặc cần tra database (username đã tồn tại):

```java
@Transactional
public UserResponse create(CreateUserRequest req) {
    if (userRepository.existsByUsername(req.username())) {
        throw new BusinessException(ErrorCode.USERNAME_TAKEN);
    }
    try {
        return UserResponse.from(userRepository.saveAndFlush(User.from(req)));
    } catch (DataIntegrityViolationException e) {
        // Hai request song song cùng qua được bước exists: UNIQUE constraint là chốt chặn thật
        throw new BusinessException(ErrorCode.USERNAME_TAKEN);
    }
}
```

Hai điểm senior cần thấy:


:::pitfall[Kiểm tra "đã tồn tại chưa" rồi mới insert có race condition]{level=senior}
**Check-then-act có race condition**: hai request cùng lúc đều thấy `existsByUsername = false` rồi cùng insert. Phải có **UNIQUE constraint** trong DB và map lỗi vi phạm (`DataIntegrityViolationException`) về 409. Bước `exists` chỉ để trả lỗi đẹp sớm.
:::

- Đặt `@Valid` lên tham số của **method trong service** không tự chạy. Service phải có `@Validated` ở class để Spring tạo proxy làm method validation; khi sai sẽ ném `ConstraintViolationException`. Và vì là proxy, gọi nội bộ (`this.create(...)`) sẽ bỏ qua validation.

Có thể tự viết constraint riêng (annotation gắn `@Constraint` + một class implement `ConstraintValidator`) cho các luật dùng lại nhiều lần, ví dụ `@StrongPassword`, `@PhoneVN`, hoặc constraint mức class kiểu "`endDate` phải sau `startDate`".

## Bài tập

### Bài 1: Sửa lỗi compile

Đề (diễn đạt lại): một method nhận số nguyên và ném `new Exception("...")` khi giá trị nhỏ hơn một ngưỡng, nhưng không khai báo gì. Hãy làm nó compile được.

Nguyên nhân: `Exception` là **checked**, method ném ra mà không catch cũng không khai báo `throws`.

```java
// Cách 1: khai báo throws, đẩy trách nhiệm cho caller
public void check(int value) throws Exception {
    if (value < 40) {
        throw new Exception("value is too small");
    }
}

// Cách 2 (nên dùng): đây là lỗi đầu vào, dùng unchecked đúng ngữ nghĩa
public void check(int value) {
    if (value < 40) {
        throw new IllegalArgumentException("value must be >= 40, got " + value);
    }
}
```

Cách 1 compile được nhưng `throws Exception` quá rộng, ép mọi caller xử lý một thứ chung chung. Cách 2 thể hiện đúng bản chất: caller truyền sai tham số.

### Bài 2: Trường hợp nào ném exception?

Đề (diễn đạt lại): sáu đoạn `main` ngắn; đoán đoạn nào ném exception lúc chạy và giải thích.

| Đoạn code | Kết quả | Giải thích |
| --- | --- | --- |
| In `1 / 0` | `ArithmeticException: / by zero` | Chia số nguyên cho 0 |
| Mảng 5 phần tử, đọc `list[5]` | `ArrayIndexOutOfBoundsException` | Index hợp lệ là 0..4 |
| `"abc".charAt(3)` | `StringIndexOutOfBoundsException` | Index hợp lệ là 0..2 |
| `(String) new Object()` | `ClassCastException` | Object thật không phải String; compiler cho qua vì là downcast hợp lệ về kiểu |
| `Object o = null; o.toString()` | `NullPointerException` | Gọi method trên null |
| In `1.0 / 0` | **Không** ném, in `Infinity` | Số thực theo IEEE 754: chia cho 0 ra `Infinity`/`NaN` |

Cả năm exception đầu đều là unchecked (`RuntimeException`), nên compiler không bắt ta khai báo, và chúng chỉ lộ ra lúc chạy.

### Bài 3: Câu hỏi về `finally`

Với khối `try { s1; s2; s3; } catch (Ex1 e) { s4; } finally { s5; } s6;` và giả sử `s2` có thể ném:

- Không có exception: `s1, s2, s3, s5, s6`.
- Exception là `Ex1`: `s1, s2(ném), s4, s5, s6`.
- Exception không phải `Ex1`: `s1, s2(ném), s5`, rồi exception bay lên caller; `s6` **không** chạy.

### Bài 4: Validate trong pet project

Đề (diễn đạt lại): trong pet project, dùng annotation của `spring-boot-starter-validation` để validate input; minh hoạ cả hai cách xử lý lỗi: `BindingResult` cho khoảng 10 API, `@ExceptionHandler` cho phần còn lại.

Lời giải gợi ý:

1. Tạo request DTO dạng `record` cho từng endpoint, gắn constraint như ví dụ `CreateUserRequest` ở trên; dùng `@Valid` cho object lồng và phần tử list.
2. Với 10 API dùng `BindingResult`: viết một helper dùng chung để chuyển `BindingResult` thành cùng format lỗi với global handler, tránh mỗi API trả một kiểu.

```java
public final class ValidationErrors {
    private ValidationErrors() {}

    public static ResponseEntity<ProblemDetail> badRequest(BindingResult result) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Request is invalid");
        pd.setProperty("code", "VALIDATION_FAILED");
        pd.setProperty("errors", result.getFieldErrors().stream()
                .map(fe -> Map.of("field", fe.getField(),
                                  "message", Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid")))
                .toList());
        return ResponseEntity.badRequest().body(pd);
    }
}
```

3. Các API còn lại: chỉ cần `@Valid @RequestBody`, để `GlobalExceptionHandler.handleMethodArgumentNotValid` xử lý. Thêm constraint cho `@PathVariable`/`@RequestParam` và handler tương ứng (`HandlerMethodValidationException` hoặc `ConstraintViolationException` tuỳ phiên bản).
4. Viết test `@WebMvcTest` cho mỗi kiểu: gửi body thiếu field, kiểm tra status 400 và `errors[*].field`.

Sau khi làm xong, bạn sẽ tự thấy vì sao cách 2 thắng: code controller gọn, format lỗi thống nhất.

## Câu hỏi phỏng vấn

### Junior

:::interview[Checked và unchecked exception khác nhau thế nào?]{level=junior}
Checked (con của `Exception` nhưng không thuộc `RuntimeException`) bị compiler kiểm tra: phải catch hoặc khai báo `throws`. Unchecked (`RuntimeException`, `Error`) thì không. Checked thường dành cho sự cố bên ngoài có thể phục hồi (I/O), unchecked cho lỗi lập trình hoặc vi phạm contract.
:::

:::interview[`throw` khác `throws` ra sao?]{level=junior}
`throw` là câu lệnh ném một instance exception. `throws` nằm trong chữ ký method, khai báo các checked exception mà method có thể ném để caller xử lý.
:::

:::interview[`finally` có luôn chạy không?]{level=junior}
Gần như luôn: kể cả khi `try` có `return` hoặc ném exception. Ngoại lệ: `System.exit()`, JVM crash/bị kill, thread treo vô hạn, daemon thread khi JVM tắt.
:::

:::interview[Vì sao phải đặt catch lớp con trước lớp cha?]{level=junior}
Catch được xét từ trên xuống và chỉ chạy handler đầu tiên khớp. Nếu lớp cha đứng trước, handler lớp con không bao giờ tới được, compiler báo lỗi unreachable.
:::

### Mid

:::interview[try-with-resources giải quyết vấn đề gì, suppressed exception là gì?]{level=mid}
Tự động đóng `AutoCloseable` theo thứ tự ngược. Nếu thân `try` và `close()` cùng ném, exception của thân là chính, exception của `close()` được gắn vào `getSuppressed()` thay vì đè mất exception gốc như khi viết tay trong `finally`.
:::

:::interview[`@ControllerAdvice` hoạt động thế nào, Spring chọn handler nào khi có nhiều handler khớp?]{level=mid}
Exception bay ra khỏi controller tới `DispatcherServlet`, được `ExceptionHandlerExceptionResolver` xử lý: tìm `@ExceptionHandler` trong chính controller trước, rồi tới các advice (theo `@Order`). Trong một class, handler có kiểu exception gần nhất theo cây kế thừa được chọn.
:::

:::interview[Vì sao không nên trả stack trace hay message của exception hệ thống cho client?]{level=mid}
Lộ thông tin nội bộ (thư viện, phiên bản, cấu trúc DB, đường dẫn) cho attacker, và message kỹ thuật vô nghĩa với người dùng. Trả message an toàn + mã lỗi + traceId; chi tiết ghi vào log.
:::

:::interview[`@Valid` và `@Validated` khác nhau thế nào?]{level=mid}
`@Valid` là annotation chuẩn Jakarta, kích hoạt validate và cascade vào object lồng. `@Validated` của Spring hỗ trợ validation group và khi đặt ở class sẽ bật method validation qua AOP proxy (cần cho service, hoặc cho tham số đơn của controller trước Spring 6.1).
:::

:::interview[Một method `@Transactional` ném checked exception thì transaction có rollback không?]{level=mid}
Không. Mặc định chỉ rollback với `RuntimeException` và `Error`. Dùng `rollbackFor = Exception.class` hoặc chuyển sang unchecked.
:::

### Senior

:::interview[Exception có tốn chi phí không? Bạn tối ưu thế nào?]{level=senior}
Chi phí chính là chụp stack trace khi khởi tạo (`fillInStackTrace`), tỉ lệ với độ sâu stack. Không dùng exception cho luồng điều khiển thường xuyên; với exception nghiệp vụ tần suất cao có thể tắt stack trace bằng constructor `writableStackTrace=false`. Lưu ý `OmitStackTraceInFastThrow` khiến NPE lặp lại mất stack trace trong log.
:::

:::interview[Bạn thiết kế error response cho một hệ thống nhiều service như thế nào?]{level=senior}
Một format chung (ProblemDetail RFC 9457) với `type`, `title`, `status`, `detail` + `code` ổn định cho client, `traceId` để tra log phân tán, `errors` cho lỗi theo field. HTTP status đúng ngữ nghĩa. Lỗi từ filter/security cũng dùng format đó. Khi gọi service khác, map lỗi của downstream thành lỗi của mình chứ không chuyển tiếp nguyên văn.
:::

:::interview[Kiểm tra "username đã tồn tại" bằng `existsByUsername` rồi mới insert có vấn đề gì?]{level=senior}
Race condition check-then-act: hai request đồng thời đều qua bước kiểm tra. Phải có UNIQUE constraint ở DB và bắt `DataIntegrityViolationException` để trả 409. Bước kiểm tra trước chỉ để báo lỗi sớm, rõ ràng.
:::

:::interview[Exception ném trong `@Async` hoặc trong một thread của executor thì đi đâu?]{level=senior}
Không về tới caller hay `@ControllerAdvice`. Với `Future`/`CompletableFuture`, exception được gói lại và lộ ra khi `get()`/`join()` (dưới dạng `ExecutionException`/`CompletionException`). Với method `void` `@Async`, nó đi vào `AsyncUncaughtExceptionHandler` (mặc định chỉ log). Với thread thường, vào `UncaughtExceptionHandler`. Phải chủ động xử lý, nếu không lỗi bị mất.
:::

:::interview[Khi nào bạn chọn checked exception trong code hiện đại?]{level=senior}
Khi caller thực sự có thể và nên phục hồi, và việc quên xử lý là nguy hiểm, ví dụ trong thư viện cấp thấp (I/O). Trong ứng dụng Spring, lỗi nghiệp vụ thường để unchecked và xử lý tập trung, vì checked làm nhiễu mọi tầng, không đi được qua lambda/stream và không gây rollback mặc định.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| exception | /ɪkˈsɛpʃən/ | ngoại lệ | "An exception signals that a method couldn't fulfill its contract." |
| throw / rethrow | /θroʊ/ | ném / ném lại | "If the handler can't recover, it should rethrow with the original cause." |
| propagate | /ˈprɒpəɡeɪt/ | lan truyền | "Unchecked exceptions propagate up the call stack until something catches them." |
| call stack | /kɔːl stæk/ | ngăn xếp lời gọi | "The JVM unwinds the call stack frame by frame looking for a matching handler." |
| stack trace | /stæk treɪs/ | vết ngăn xếp | "Never return the stack trace to the client; log it instead." |
| checked exception | /tʃɛkt/ | ngoại lệ được compiler kiểm tra | "Checked exceptions must be either caught or declared." |
| swallow an exception | /ˈswɒloʊ/ | nuốt lỗi (bắt rồi bỏ qua) | "Swallowing exceptions hides bugs and makes incidents hard to debug." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "Wrap the exception but keep the root cause so the stack trace stays complete." |
| suppressed exception | /səˈprɛst/ | ngoại lệ bị nén | "try-with-resources attaches close failures as suppressed exceptions." |
| recover / recoverable | /rɪˈkʌvər/ | phục hồi / có thể phục hồi | "Use checked exceptions only for recoverable conditions." |
| global exception handler | /ˈɡloʊbəl/ | bộ xử lý lỗi tập trung | "We use a global exception handler so every endpoint returns the same error format." |
| error response | /ˈɛrər rɪˈspɒns/ | phản hồi lỗi | "Our error response includes a stable error code and a trace ID." |
| leak | /liːk/ | làm lộ | "Returning raw exception messages can leak internal details." |
| validation | /ˌvælɪˈdeɪʃən/ | kiểm tra hợp lệ | "Input validation happens at the boundary; business rules live in the service." |
| constraint | /kənˈstreɪnt/ | ràng buộc | "The unique constraint is the real guarantee against duplicates." |
| race condition | /reɪs kənˈdɪʃən/ | tranh chấp đồng thời | "Check-then-insert has a race condition under concurrent requests." |
| rollback | /ˈroʊlbæk/ | hoàn tác giao dịch | "By default Spring only rolls back on unchecked exceptions." |
| fail fast | /feɪl fæst/ | báo lỗi sớm | "We validate early to fail fast before touching the database." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
