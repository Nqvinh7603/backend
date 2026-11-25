---
title: "Lỗi thường gặp trong Spring Boot và cách debug: từ trùng port tới 403 thành 500"
description: "Sổ tay xử lý lỗi theo triệu chứng: trùng port, ClassNotFound và xung đột dependency, đọc khối APPLICATION FAILED TO START, LazyInitializationException, 401 và 403 trong API JWT, @PreAuthorize bị biến thành 500, CORS, vòng lặp JSON, lỗi khi save với IDENTITY, data.sql chạy trước bảng, và kỹ năng dùng debugger."
date: 2026-11-18
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

Phần lớn thời gian "fix bug" nằm ở tìm đúng nguyên nhân, không phải sửa code. Bài này gom lỗi Spring Boot hay gặp theo triệu chứng, kèm cách đọc log và cách sửa; bốn lỗi là lỗi thật khi chạy lab Spring Boot 4.0.3 trên JDK 21. Đọc xong, bạn có một quy trình chẩn đoán thay vì đoán mò hay dán log cho AI.

:::summary
- Đọc stack trace từ **`Caused by` cuối cùng** và **dòng đầu tiên thuộc package của bạn**.
- Khối `APPLICATION FAILED TO START` đã nói nguyên nhân và gợi ý ("Action:"); đọc nó trước.
- `LazyInitializationException`: chạm quan hệ lazy sau khi transaction đóng; lấy đủ trong service, trả DTO.
- 401 là "không biết bạn là ai", 403 là "biết nhưng không cho"; xem `WWW-Authenticate`, bật `org.springframework.security=TRACE`.
- Bẫy số 1: `@ExceptionHandler(Exception.class)` nuốt `AccessDeniedException` của `@PreAuthorize`, 403 thành 500.
- Dừng app bằng `kill` (SIGTERM) trước, `kill -9` là phương án cuối.

**Hình dung:** debug như bác sĩ khám: hỏi triệu chứng (log, status code), khoanh vùng (tầng nào), xét nghiệm (breakpoint, test tái hiện), rồi mới kê thuốc.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  S[Triệu chứng] --> Q{Loại lỗi?}
  Q -->|stack trace| ST["Caused by cuối + dòng code mình"]
  Q -->|không khởi động| AF["Đọc APPLICATION FAILED TO START"]
  Q -->|LazyInitializationException| LZ["Lấy đủ trong service, trả DTO"]
  Q -->|401| A1["Token thiếu/sai/hết hạn"]
  Q -->|403| A3[Biết bạn nhưng không cho]
  A3 -.->|"bẫy: handler Exception.class"| E5["403 thành 500"]
  K["Dừng: SIGTERM trước, kill -9 cuối"]
```

::::sheet
### Đọc stack trace
Exception thật bị framework bọc nhiều lớp. Lỗi gốc nằm ở **`Caused by` cuối cùng**; chỗ cần sửa thường là **dòng đầu tiên thuộc package của bạn**.

```mermaid
flowchart TD
  A["Stack trace dài"] --> B["Kéo xuống Caused by cuối"]
  B --> C["Tìm dòng package của mình"]
  C --> D["Đọc đủ thông điệp: bảng, constraint, id"]
```

### Lỗi lúc khởi động
Khối **`APPLICATION FAILED TO START`** đã nói nguyên nhân và gợi ý ở dòng `Action:`. Đọc nó trước khi làm gì khác.

| Thông điệp | Nguyên nhân hay gặp |
| --- | --- |
| Port already in use | bản cũ chưa tắt |
| required a bean... not found | class ngoài package scan, quên annotation |
| beans form a cycle | A cần B, B cần A |
| Failed to configure a DataSource | thiếu `spring.datasource.url` |

### Build cũ và xung đột thư viện
`ClassNotFoundException`, `NoSuchMethodError` lúc chạy gần như luôn do **build cũ** hoặc **hai version một thư viện** trên classpath.

- Đổi package xong: `./mvnw clean compile`
- Xem xung đột: `./mvnw dependency:tree`
- Bỏ version ghi tay, để BOM Spring Boot quản lý
- Đừng trộn starter Boot 3 và Boot 4

### LazyInitializationException
Chạm quan hệ **lazy** sau khi transaction đã đóng. Sửa: lấy đủ dữ liệu trong service và trả **DTO**, không bật open-in-view.

```java
@Transactional
public Rotated rotate(String raw) {
    User u = current.getUser();
    var roles = u.getRoles().stream()
        .map(r -> r.getName()).toList();
    return new Rotated(u.getEmail(), roles, next);
}
```

### 401, 403 và debugger
**401**: chưa biết bạn là ai (token thiếu, sai, hết hạn). **403**: biết nhưng không cho. Bật `org.springframework.security=TRACE` để thấy filter nào từ chối.

- Handler `Exception.class` biến 403 của `@PreAuthorize` thành 500
- 403 vì thiếu tiền tố `ROLE_` trong authority
- Breakpoint có điều kiện, exception breakpoint
- Remote debug port 5005, không mở ở môi trường thật

### Ghi nhớ
- Tái hiện bằng test trước, rồi mới sửa.
- Một giả thuyết, một thay đổi, chạy lại.
- Dừng app: `kill` (SIGTERM) trước, `kill -9` cuối.
- IDENTITY làm `save()` chạy INSERT ngay.
### Điểm phỏng vấn
- "Port 8080 already in use" làm gì? → Tìm process bằng `lsof`, tắt bằng SIGTERM.
- 401 khác 403? → 401 chưa xác thực, 403 thiếu quyền.
- Sửa LazyInitializationException thế nào? → Lấy đủ trong transaction, trả DTO.
### Lỗi thường gặp
- Đọc stack trace từ dòng trên cùng thay vì `Caused by` cuối.
- Bật open-in-view cho hết lỗi, giữ connection suốt request.
- Trả entity ra API, gây vòng lặp JSON và lộ password.
::::

## 1. Cách đọc log và stack trace

**Ý chính:** lỗi gốc nằm ở `Caused by` cuối cùng; chỗ cần sửa thường là dòng đầu tiên thuộc package của bạn.

1. Kéo xuống **`Caused by` cuối cùng**; lớp trên chỉ là framework bọc lại.
2. Tìm **dòng đầu tiên có package của bạn** (ví dụ `dev.lab.hr`).
3. Đọc đủ **thông điệp**, kể cả phần trong ngoặc vuông (bảng, constraint, id entity).

App không khởi động được thì Spring Boot in khối riêng (do `FailureAnalyzer` tạo) có `Description:` và `Action:`. Ví dụ thật khi chạy hai bản lab cùng port:

```text
***************************
APPLICATION FAILED TO START
***************************

Description:

Web server failed to start. Port 18081 was already in use.
```

::::deep[Kết quả chạy lab]
`mvn test` của lab: 29 test, 28 pass, 1 skip vì máy không chạy được Docker. Dòng package của bạn là chỗ code của bạn gọi vào chỗ lỗi.
::::

## 2. Lỗi lúc khởi động

**Ý chính:** ba nhóm hay gặp là trùng port, thiếu bean và cấu hình DataSource; cả ba có thông điệp rõ trong `APPLICATION FAILED TO START`.

**Trùng port** ("Port 8080 was already in use"): thường là bản cũ của bạn chưa tắt.

```bash
# macOS / Linux
lsof -i :8080              # xem PID và tên process
kill <PID>                 # SIGTERM: cho ứng dụng tắt êm
kill -9 <PID>              # chỉ khi process không chịu tắt

# Windows
netstat -ano | findstr :8080
taskkill /PID <PID> /F
```

Chạy song song nhiều bản (hay chạy test) thì dùng `server.port=0`.

:::pitfall[Mặc định dùng ngay lsof -ti:PORT | xargs kill -9]{level=junior}
SIGKILL bỏ qua graceful shutdown: request đang chạy bị cắt, transaction dở dang phải rollback. Gửi SIGTERM (`kill PID`) trước, đợi vài giây, chỉ dùng `-9` khi nó treo.
:::

| Thông điệp | Nguyên nhân | Sửa |
| --- | --- | --- |
| "required a bean of type 'Y' that could not be found" | `Y` **ngoài package** của `@SpringBootApplication`, quên `@Service`/`@Repository`, hoặc interface không có bean cài đặt | Đưa vào package con, thêm annotation |
| "form a cycle" | A cần B, B cần A; cấm mặc định từ Spring Boot 2.6 | Tách ra bean thứ ba hoặc dùng event |
| "Failed to configure a DataSource" | Có starter JPA, thiếu `spring.datasource.url` | Kiểm profile in ở log khởi động |

::::deep[Lệnh kill và vòng phụ thuộc]
- Thông điệp đầy đủ: "Parameter 0 of constructor in X required a bean of type 'Y' that could not be found"; "The dependencies of some of the beans in the application context form a cycle"; "Failed to configure a DataSource: 'url' attribute is not specified" (và không có DB nhúng).
- Bean còn có thể bị `@Profile`/`@ConditionalOn...` tắt. Đừng bật lại `spring.main.allow-circular-references`.
- Nhiều hướng dẫn đưa lệnh `kill -9` làm cách chính. SIGKILL giết process ngay; file và connection không được đóng gọn. Với ứng dụng của chính bạn, ưu tiên SIGTERM.
- Lời khuyên "khởi động lại máy" cũng giải quyết được, nhưng không dạy bạn process nào đang giữ port. Tìm ra nó (thường là một lần chạy cũ trong IDE) mới tránh lặp lại.
- `server.port=0` chọn port ngẫu nhiên còn trống.
- Lỗi DataSource còn xảy ra khi file cấu hình của profile đang bật thiếu URL.
- Chi tiết vòng phụ thuộc ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).
::::

## 3. ClassNotFound, NoSuchMethodError và build cũ

**Ý chính:** lớp/method "không tồn tại" lúc chạy gần như luôn do build cũ, hoặc hai version một thư viện trên classpath.

| Lỗi | Nguyên nhân | Sửa |
| --- | --- | --- |
| `ClassNotFoundException` sau khi đổi package | `target/classes` còn class cũ | `./mvnw clean compile`; VS Code "Java: Clean Java Language Server Workspace"; IntelliJ reload Maven project |
| `NoSuchMethodError` / `NoClassDefFoundError` | Biên dịch với version A, chạy với version B | Xem `dependency:tree`, bỏ version ghi tay để BOM quản lý, hoặc `<exclusion>` |

```bash
./mvnw dependency:tree -Dincludes=com.fasterxml.jackson.core
```

:::pitfall[Trộn starter Spring Boot 3 và 4 trong cùng một pom]{level=mid}
Spring Boot 4 đổi tên một số starter (`spring-boot-starter-web` thành `spring-boot-starter-webmvc`). Copy pom cũ hay để AI sinh version cứng dễ kéo hai thế hệ cùng lúc: `NoSuchMethodError` hoặc auto-config không bật. Để `spring-boot-starter-parent` quản lý version.
:::

::::deep[Xung đột dependency chi tiết]
- `NoSuchMethodError` xảy ra dù code biên dịch được. `<exclusion>` dùng cho bản lạ do thư viện khác kéo vào.
- Spring Boot 4 còn tách test starter theo công nghệ. Copy đoạn pom từ hướng dẫn cũ là cách hay gặp nhất để trộn hai thế hệ.
- Luôn kiểm `dependency:tree` khi có lỗi lạ.
::::

## 4. Lỗi JPA hay gặp

**Ý chính:** lỗi JPA hiện ra ở chỗ khác chỗ gây ra: chạm proxy sau khi session đóng, hoặc SQL chạy sớm/muộn hơn bạn nghĩ.

### 4.1. LazyInitializationException (lỗi thật trong lab)

Test refresh token trả 500:

```text
org.hibernate.LazyInitializationException: Could not initialize proxy [dev.lab.hr.user.User#3] - no session
    at dev.lab.hr.user.User$HibernateProxy.getRoles(Unknown Source)
```

Service `rotate()` có `@Transactional` trả entity `User` (proxy lazy); controller gọi `user.getRoles()` **sau khi** transaction đóng, mà lab đặt `spring.jpa.open-in-view=false`. Sửa: lấy đủ **bên trong** transaction và trả record, không trả entity:

```java
public record Rotated(String email, List<String> roles, String rawToken) {}

@Transactional(noRollbackFor = InvalidRefreshTokenException.class)
public Rotated rotate(String rawToken) {
    // ... kiểm token, revoke token cũ ...
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(r -> r.getName()).sorted().toList(); // còn trong transaction
    return new Rotated(user.getEmail(), roles, next);
}
```

:::tradeoff[Bật open-in-view để hết LazyInitializationException?]{level=mid}
- **Được**: `spring.jpa.open-in-view=true` giữ session tới khi render xong; code đơn giản.
- **Mất**: connection bị giữ suốt request; query lazy chạy ngầm từ controller gây N+1 khó thấy.

Với REST API, tắt nó và lấy rõ dữ liệu trong service (`JOIN FETCH`, `@EntityGraph`, DTO projection).
:::

### 4.2. Lỗi unique ném ra sớm hơn mong đợi (lỗi thật trong lab)

Test kỳ vọng vi phạm unique ở `flush()`, nhưng exception ném ngay ở `save()`. Với `GenerationType.IDENTITY`, id do DB sinh khi INSERT, nên Hibernate phải **chạy INSERT ngay** lúc `save()`.

```java
// IDENTITY: save() đã chạy INSERT, nên assertion phải bọc chính lời gọi save
assertThatThrownBy(() -> permissions.saveAndFlush(new Permission("A2", "/api/v1/a", "GET", "X")))
        .isInstanceOf(DataIntegrityViolationException.class);
```

::::deep[IDENTITY và batch, vòng lặp JSON, data.sql chạy trước bảng]
- open-in-view là mặc định của Boot, có in cảnh báo; connection bị giữ cả lúc serialize JSON hay gọi API ngoài. Xem bài [persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1).
- Với IDENTITY, Hibernate không gom INSERT đến lúc flush và không batch được INSERT. Cần insert hàng loạt thì cân nhắc `SEQUENCE` (PostgreSQL) với `allocationSize` lớn.

**Vòng lặp JSON vô hạn** (`StackOverflowError` hoặc `HttpMessageNotWritableException: Infinite recursion`): controller trả entity có quan hệ hai chiều, `User.company` trỏ `Company.users` trỏ ngược `User`. Jackson đi vòng mãi. Thường đi kèm `LazyInitializationException` hoặc lộ trường nhạy cảm như password.

Sửa đúng: **không trả entity** ra API, trả DTO record chỉ chứa trường cần (`UserResponse` của lab không có password, roles là list tên). `@JsonIgnore` hay `@JsonManagedReference` chỉ là băng dán, vẫn để lộ cấu trúc DB ra hợp đồng API.

**`data.sql` báo "Table not found"**: Spring Boot chạy script SQL **trước** khi Hibernate tạo bảng bằng `ddl-auto`. Bật `spring.jpa.defer-datasource-initialization=true` để script chạy sau. Với DB không nhúng (MySQL, PostgreSQL), script chỉ chạy khi có `spring.sql.init.mode=always`. Production nên dùng Flyway thay vì cả hai (xem bài [auto-configuration và vòng đời](/posts/spring-boot-auto-configuration-va-vong-doi)).
::::

## 5. Lỗi bảo mật: 401, 403 và 403 thành 500

**Ý chính:** trong API JWT, 401 là chưa xác thực (thiếu, sai chữ ký, hết hạn token), 403 là biết bạn nhưng không có quyền; đọc header và log security trước khi sửa code.

| Triệu chứng | Nghĩa | Kiểm gì |
| --- | --- | --- |
| 401, có `WWW-Authenticate: Bearer error="invalid_token"` | token hỏng, sai chữ ký, hết hạn, sai issuer | `exp`, `iss`, secret/khoá hai bên có giống nhau không, thuật toán |
| 401, chỉ `WWW-Authenticate: Bearer` | không gửi token | header `Authorization: Bearer ...` có tới server không (proxy, CORS) |
| 403 | đã xác thực, thiếu quyền | authority thực tế có `ROLE_` không, claim nào được đọc thành authority |
| 403 với POST dù đã đăng nhập | CSRF còn bật | chain cho API dùng Bearer header thì tắt CSRF cho `/api/**` |

Bật log để thấy filter nào từ chối và authority thực tế:

```properties
logging.level.org.springframework.security=TRACE
```

Lỗi 403 hay gặp nhất: token có `"roles": ["ADMIN"]` nhưng converter mặc định đọc claim `scope` và thêm tiền tố `SCOPE_`, nên `hasRole('ADMIN')` (tức `ROLE_ADMIN`) không bao giờ khớp.

:::pitfall[Catch-all exception handler biến 403 của @PreAuthorize thành 500]{level=mid}
Lab có `@ExceptionHandler(Exception.class)` trả 500 "Unexpected error". Thêm `@PreAuthorize("hasRole('ADMIN')")` vào endpoint xoá user thì user không phải admin nhận **500** thay vì 403.

`@PreAuthorize` ném `AccessDeniedException` **bên trong** controller (khác lỗi filter chain xảy ra **trước** `DispatcherServlet`), nên handler `Exception` bắt mất. Ném lại để Spring Security trả 403:

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) {
    throw ex;
}
```
:::

**CORS** (Postman gọi được, trình duyệt báo "blocked by CORS policy"): preflight bị chặn (401) hoặc thiếu `Access-Control-Allow-Origin`; cấu hình `http.cors(...)` với origin cụ thể.

::::deep[Converter, handler và CORS chi tiết]
- Hai dòng 401 đầu là hành vi của entry point mặc định của resource server; entry point tự viết (như của lab) chỉ ghi `Bearer`, nên khi đó dựa vào log.
- Cách đổi converter ở bài [phân quyền RBAC và OAuth2](/posts/phan-quyen-rbac-sso-va-oauth2); các bẫy của chính token ở bài [xác thực và JWT](/posts/xac-thuc-session-cookie-va-jwt).
- Handler catch-all trả 500 là đúng nguyên tắc không lộ stack trace. Lỗi filter chain là 401/403 theo URL, xảy ra trước nên `@RestControllerAdvice` không thấy. Đã kiểm: bỏ handler riêng thì test mong 403 nhận 500.
- Cách khác là trả thẳng `ProblemDetail` 403 trong handler. Xem thêm cách thiết kế handler ở bài [xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot).
- CORS: trình duyệt gửi request `OPTIONS` (preflight) trước; preflight hỏng thì request thật không bao giờ được gửi. Cấu hình CORS trong Spring Security, không dùng `*` khi có cookie. Giải thích đầy đủ ở bài [Web và HTTP](/posts/web-va-rest-api).
::::

## 6. Dùng debugger thay vì println

**Ý chính:** breakpoint cho xem trạng thái thật đúng lúc lỗi; đáng học nhất là breakpoint có điều kiện, evaluate expression và remote debug.

| Kỹ năng | Dùng khi |
| --- | --- |
| **Breakpoint dòng** | Chạy Debug trong IDE, xem biến, step over, step into |
| **Breakpoint có điều kiện** | Chỉ dừng khi `id == 42` hoặc `email.contains("test")` |
| **Exception breakpoint** | Dừng ngay khi `LazyInitializationException` được ném, kể cả khi framework bắt lại |
| **Evaluate expression** | Thử `user.getRoles().size()`, `auth.getAuthorities()` mà không sửa code |
| **Remote debug** | Gắn IDE vào app chạy ngoài IDE (container, máy dev khác) |

```bash
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005 -jar app.jar
```

Tạo cấu hình "Remote JVM Debug" trỏ tới port 5005. Không mở port này ở môi trường có dữ liệu thật: ai kết nối được là chạy được code tuỳ ý.

::::deep[Quy trình chẩn đoán khi chưa biết bắt đầu từ đâu]
Breakpoint có điều kiện giúp khỏi bấm Continue hàng trăm lần trong vòng lặp; evaluate expression dùng để kiểm giả thuyết.

1. **Tái hiện**: viết một test (hoặc một lệnh `curl`) cho ra lỗi mỗi lần chạy. Lỗi không tái hiện được thì chưa sửa được. Cả bốn lỗi của lab đều được bắt bởi test, không phải bởi bấm tay.
2. **Khoanh vùng tầng**: status code và log cho biết lỗi ở đâu. 401/403 trước controller là filter chain; 400 là binding/validation; 500 kèm stack trace JPA là tầng dữ liệu.
3. **Một giả thuyết, một thay đổi**: đổi một thứ, chạy lại test. Đổi ba thứ cùng lúc thì không biết thứ nào có tác dụng.
4. **Kiểm lại bằng cách làm hỏng**: như lab đã làm với handler `AccessDeniedException`: bỏ bản sửa đi, thấy test đỏ lại, mới chắc đó là nguyên nhân.
5. **Giữ lại test** để lỗi không quay lại (regression test).

Quy trình này dành cho lỗi tái hiện được trên máy mình; lỗi đang xảy ra trên production thì giảm thiệt hại trước (rollback, tắt feature flag) rồi mới tìm nguyên nhân, xem [bài xử lý sự cố và postmortem](/posts/xu-ly-su-co-va-postmortem).

Khi nhờ AI hỗ trợ, đưa cho nó đúng ba thứ: đoạn code liên quan, thông điệp lỗi đầy đủ (kể cả `Caused by`), và điều bạn mong đợi so với điều xảy ra. Dán cả trăm dòng log không có code thì nó chỉ đoán.
::::

## Ghi nhớ

- [ ] Đọc stack trace từ `Caused by` cuối cùng, tìm dòng thuộc code của mình.
- [ ] Đọc khối `APPLICATION FAILED TO START` trước khi làm gì khác.
- [ ] Ba nguyên nhân của "required a bean that could not be found".
- [ ] Vì sao `LazyInitializationException` xảy ra, sửa mà không bật open-in-view.
- [ ] 401 khác 403 trong API JWT; vì sao `@PreAuthorize` có thể trả 500.
- [ ] Breakpoint có điều kiện, exception breakpoint, remote debug.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| stack trace | /stæk treɪs/ | dấu vết ngăn xếp lời gọi | "I read the stack trace from the last Caused by." |
| root cause | /ruːt kɔːz/ | nguyên nhân gốc | "The root cause was a lazy proxy touched after the transaction closed." |
| reproduce | /ˌriː.prəˈduːs/ | tái hiện | "First I wrote a test that reproduces the bug every time." |
| stale build | /steɪl bɪld/ | bản build cũ còn sót | "A stale build left old classes in target, so a clean fixed it." |
| dependency conflict | /dɪˈpen.dən.si ˈkɑːn.flɪkt/ | xung đột version thư viện | "NoSuchMethodError usually points to a dependency conflict." |
| lazy loading | /ˈleɪ.zi ˈloʊ.dɪŋ/ | tải dữ liệu khi cần | "Lazy loading fails outside the session." |
| preflight request | /ˈpriː.flaɪt/ | request kiểm tra trước của CORS | "The browser sends an OPTIONS preflight before the real request." |
| breakpoint | /ˈbreɪk.pɔɪnt/ | điểm dừng | "A conditional breakpoint stops only for the failing id." |
| swallow an exception | /ˈswɑː.loʊ/ | nuốt exception | "The catch-all handler swallowed the AccessDeniedException." |
| regression test | /rɪˈɡreʃ.ən test/ | test chống lỗi quay lại | "I kept the failing test as a regression test." |
