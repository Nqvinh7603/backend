---
title: "Lỗi thường gặp trong Spring Boot và cách debug: từ trùng port tới 403 thành 500"
description: "Sổ tay xử lý lỗi theo triệu chứng: trùng port, ClassNotFound và xung đột dependency, đọc khối APPLICATION FAILED TO START, LazyInitializationException, 401 và 403 trong API JWT, @PreAuthorize bị biến thành 500, CORS, vòng lặp JSON, lỗi khi save với IDENTITY, data.sql chạy trước bảng, và kỹ năng dùng debugger."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

:::summary
```mermaid
flowchart TD
  S["Triệu chứng"] --> Q{"Loại lỗi?"}
  Q -->|"stack trace"| ST["Caused by cuối + dòng code mình"]
  Q -->|"không khởi động"| AF["Đọc APPLICATION FAILED TO START"]
  Q -->|"401 / 403"| A["Header WWW-Authenticate + log security"]
  Q -->|"LazyInitializationException"| LZ["Lấy đủ trong service, trả DTO"]
```

- Đọc stack trace từ **`Caused by` cuối cùng** và **dòng đầu tiên thuộc package của bạn**.
- Khối `APPLICATION FAILED TO START` đã nói nguyên nhân và gợi ý ("Action:"); đọc nó trước.
- `LazyInitializationException`: chạm quan hệ lazy sau khi transaction đóng; lấy đủ trong service, trả DTO.
- 401 là "không biết bạn là ai", 403 là "biết nhưng không cho"; `@ExceptionHandler(Exception.class)` có thể biến 403 thành 500.
- Dừng app bằng `kill` (SIGTERM) trước, `kill -9` là phương án cuối.

**Đọc tiếp nếu:** bạn hay dán cả trăm dòng log cho AI rồi chờ nó đoán.
:::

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

## 1. Vấn đề

Test refresh token trả 500. Log có 80 dòng stack trace, dòng đầu là `DispatcherServlet`. Bạn sửa ba chỗ cùng lúc, test xanh, nhưng không biết chỗ nào có tác dụng. Tuần sau lỗi quay lại.

## 2. Ý chính

Phần lớn thời gian fix bug là **tìm đúng nguyên nhân**. Debug như bác sĩ khám: hỏi triệu chứng (log, status code), khoanh vùng tầng, xét nghiệm (test tái hiện, breakpoint), rồi mới kê thuốc.

Đọc stack trace theo ba bước: kéo xuống **`Caused by` cuối cùng** (lớp trên chỉ là framework bọc lại); tìm **dòng đầu tiên thuộc package của bạn**; đọc đủ thông điệp, kể cả phần trong ngoặc vuông (bảng, constraint, id entity).

### 2.1 Triệu chứng nào, nguyên nhân gì?

| Triệu chứng | Nguyên nhân hay gặp | Sửa |
| --- | --- | --- |
| "Port 8080 was already in use" | bản cũ chưa tắt | `lsof -i :8080`, `kill <PID>`; test dùng `server.port=0` |
| "required a bean of type 'Y' that could not be found" | `Y` ngoài package của `@SpringBootApplication`, quên `@Service` | đưa vào package con |
| "form a cycle" | A cần B, B cần A | tách bean thứ ba hoặc dùng event |
| `NoSuchMethodError`, `ClassNotFoundException` | build cũ, hai version một thư viện | `./mvnw clean`, `dependency:tree`, để BOM quản version |
| `LazyInitializationException ... no session` | chạm quan hệ lazy sau khi transaction đóng | lấy đủ trong service, trả DTO |
| `Infinite recursion` khi trả JSON | trả entity có quan hệ hai chiều | trả DTO, không trả entity |
| 401 | thiếu token, sai chữ ký, hết hạn | xem `WWW-Authenticate`, `exp`, `iss` |
| 403 | đã xác thực, thiếu quyền | authority thực tế có `ROLE_` không |

Bật `logging.level.org.springframework.security=TRACE` để thấy filter nào từ chối. Spring Boot 4 đổi tên một số starter (`spring-boot-starter-web` thành `spring-boot-starter-webmvc`); trộn pom Boot 3 và 4 hay gây `NoSuchMethodError`.

### 2.2 Có nên bật open-in-view?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `spring.jpa.open-in-view=true` | trang render server đơn giản | REST API: giữ connection cả request, N+1 ngầm |
| `JOIN FETCH`, `@EntityGraph`, DTO | REST API, mặc định nên chọn | cần trả cả cây quan hệ lớn: dùng query riêng |

## 3. Trong Java

```java
// LazyInitializationException: controller gọi user.getRoles() sau khi rotate() đã đóng transaction.
public record Rotated(String email, List<String> roles, String rawToken) {}

@Transactional
public Rotated rotate(String rawToken) {
    User user = current.getUser();
    String next = issueInFamily(user, current.getFamilyId());
    var roles = user.getRoles().stream().map(Role::getName).sorted().toList(); // còn trong transaction
    return new Rotated(user.getEmail(), roles, next);                         // trả record, không trả entity
}

// @PreAuthorize ném AccessDeniedException bên trong controller, nên handler Exception.class bắt mất: 403 thành 500.
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) { throw ex; }   // ném lại để Spring Security trả 403
```

`GenerationType.IDENTITY` chạy INSERT ngay lúc `save()` vì id do DB sinh, nên lỗi unique ném ở `save()`, không đợi `flush()`.

::::deep[Debugger và quy trình chẩn đoán]
| Kỹ năng | Dùng khi |
| --- | --- |
| Breakpoint có điều kiện | chỉ dừng khi `id == 42` |
| Exception breakpoint | dừng ngay khi `LazyInitializationException` được ném, kể cả khi framework bắt lại |
| Evaluate expression | thử `auth.getAuthorities()` mà không sửa code |
| Remote debug | `-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=*:5005`; không mở ở môi trường có dữ liệu thật |

Quy trình: (1) **tái hiện** bằng một test hoặc lệnh `curl`; (2) **khoanh vùng tầng** (401/403 trước controller là filter chain, 400 là binding, 500 kèm stack JPA là tầng dữ liệu); (3) **một giả thuyết, một thay đổi**; (4) **làm hỏng lại**: bỏ bản sửa, thấy test đỏ, mới chắc đó là nguyên nhân; (5) giữ test làm regression. Lỗi đang xảy ra trên production thì giảm thiệt hại trước (rollback, tắt flag).
::::

## 4. Làm việc với AI

**Giao cho AI:** giải thích một thông điệp lỗi lạ, viết test tái hiện, đọc `dependency:tree`.

**Đưa cho AI đúng ba thứ:** đoạn code liên quan, thông điệp lỗi đầy đủ (kể cả `Caused by`), điều mong đợi so với điều xảy ra.

**Tự kiểm bản sửa AI đưa:**

- [ ] Không bật `open-in-view` hay `allow-circular-references` để "hết lỗi".
- [ ] Không thêm `@JsonIgnore` thay cho trả DTO.
- [ ] Không ghi version tay cho dependency mà BOM đã quản.
- [ ] Có test đỏ trước bản sửa, xanh sau bản sửa.

## 5. Bài tập

### Bài 1: Đọc sự cố: user thường xoá user nhận 500

Thêm `@PreAuthorize("hasRole('ADMIN')")` vào `DELETE /users/{id}`. User thường gọi nhận **500 "Unexpected error"**, không phải 403. Project có `@RestControllerAdvice` với `@ExceptionHandler(Exception.class)`. Chẩn đoán và chứng minh.

::::deep[Lời giải Bài 1]
- `@PreAuthorize` ném `AccessDeniedException` **bên trong** controller (khác lỗi filter chain xảy ra trước `DispatcherServlet`), nên handler `Exception` bắt và trả 500.
- Sửa: thêm handler `AccessDeniedException` ném lại (hoặc trả `ProblemDetail` 403).
- Chứng minh: test MockMvc với user thường mong 403. Bỏ handler riêng thì test đỏ lại (nhận 500): đó là nguyên nhân.
::::

### Bài 2: Duyệt bản sửa 403 do AI đưa

Token có `"roles": ["ADMIN"]`, `hasRole('ADMIN')` luôn 403. AI đề xuất đổi mọi chỗ thành `permitAll()` "để test trước". Bạn làm gì thay?

::::deep[Lời giải Bài 2]
- Không chấp nhận `permitAll()`: nó che lỗi và dễ lọt lên production.
- Bật `org.springframework.security=TRACE`, xem authority thực tế: converter JWT mặc định đọc claim `scope` và thêm tiền tố `SCOPE_`, nên không bao giờ có `ROLE_ADMIN`.
- Sửa: cấu hình `JwtAuthenticationConverter` đọc claim `roles`, tiền tố `ROLE_`. Test: token có `roles: [ADMIN]` gọi được endpoint admin, token không có thì 403.
::::

## Tóm tắt

- Stack trace: `Caused by` cuối cùng, rồi dòng đầu của package mình.
- Không khởi động được: đọc `Description` và `Action` trước.
- Lazy lỗi: lấy đủ trong transaction, trả DTO; đừng bật open-in-view.
- 401 chưa xác thực, 403 thiếu quyền; handler catch-all có thể biến 403 thành 500.
- Tái hiện bằng test, một thay đổi mỗi lần, làm hỏng lại để chắc nguyên nhân.

Đọc thêm: [Xử lý lỗi trong Spring Boot](/posts/xu-ly-loi-spring-boot).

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
