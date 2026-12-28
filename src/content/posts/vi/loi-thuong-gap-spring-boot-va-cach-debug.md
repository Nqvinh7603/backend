---
title: "Lỗi thường gặp trong Spring Boot và cách debug: từ trùng port tới 403 thành 500"
description: "Log có 80 dòng, bạn sửa ba chỗ một lúc, test xanh mà không biết chỗ nào có tác dụng. Cách đọc stack trace từ dưới lên, tra nhanh lỗi khởi động, và gỡ hai ca hay mất cả buổi: LazyInitializationException và cái 403 biến thành 500."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, troubleshooting, debugging, lazy-initialization, spring-security]
---

:::summary
Đọc stack trace từ `Caused by` cuối cùng rồi tìm dòng đầu tiên thuộc package của bạn. App không khởi động thì đọc khối `APPLICATION FAILED TO START` trước, nó thường nói luôn cách sửa. Với lỗi đã tìm ra, viết một test tái hiện, sửa một chỗ, rồi thử bỏ bản sửa đi để chắc đó đúng là nguyên nhân.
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
Chạm quan hệ **lazy** sau khi transaction đã đóng. Sửa: lấy đủ dữ liệu trong service và trả **DTO**, đừng dựa vào open-in-view (Boot bật sẵn, nên tắt ở REST API).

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
- Để open-in-view bật cho hết lỗi, giữ connection suốt request.
- Trả entity ra API, gây vòng lặp JSON và lộ password.
::::

Test refresh token trả 500. Log có 80 dòng stack trace, dòng trên cùng là `DispatcherServlet`. Bạn đoán ba nguyên nhân, sửa cả ba, test xanh, đẩy code. Tuần sau lỗi quay lại, và bạn không nhớ nổi trong ba chỗ kia chỗ nào từng có tác dụng.

Người gỡ lỗi nhanh thường gõ ít hơn bạn nghĩ. Phần lớn thời gian họ đọc.

## Kéo xuống đáy trước đã

Framework bọc exception nhiều lớp, và mỗi lớp in ra một đoạn. Lớp trên cùng là lớp ngoài cùng, ít thông tin nhất. Kéo xuống `Caused by` cuối cùng, đó là lỗi gốc. Từ đấy tìm dòng đầu tiên có package của bạn, thường đó là dòng phải mở ra xem. Rồi đọc cho hết thông điệp, kể cả phần trong ngoặc vuông, vì tên bảng, tên constraint và id nằm ở đó.

Nếu nhờ AI đọc giúp, đưa nó đoạn từ `Caused by` cuối, đoạn code liên quan, và một câu nói bạn mong điều gì. Dán cả 80 dòng thì bạn nhận về một danh sách phỏng đoán.

## App không lên nổi

Khối `APPLICATION FAILED TO START` có hai phần, `Description` nói chuyện gì xảy ra và `Action` gợi ý cách sửa. Nhiều người lướt qua nó để đi tìm stack trace. Bảng này gom các lỗi khởi động và build hay gặp nhất:

| Thấy gì | Thường vì | Làm gì |
| --- | --- | --- |
| `Port 8080 was already in use` | bản cũ chưa tắt | `lsof -i :8080` rồi `kill <PID>` |
| `required a bean of type 'Y' that could not be found` | `Y` nằm ngoài package của class `@SpringBootApplication`, hoặc quên `@Service` | chuyển vào package con |
| `form a cycle` | A cần B, B cần A | tách phần chung ra bean thứ ba |
| `NoSuchMethodError`, `ClassNotFoundException` | build cũ còn sót, hoặc hai bản của một thư viện | `./mvnw clean`, rồi xem `dependency:tree` |

Dòng cuối hay gặp lúc lên Boot 4, khi pom còn lẫn starter của Boot 3. Bỏ hết số version ghi tay cho những thư viện Boot đã quản. Với lỗi vòng tròn, đừng bật `allow-circular-references`, nó chỉ làm app lên được còn hai class vẫn dính nhau. Dừng app thì `kill` thường trước để nó kịp đóng connection, `kill -9` để dành cho lúc không còn cách khác.

## Session đã đóng

Quay lại cái test refresh token. `Caused by` cuối cùng là `LazyInitializationException`, dòng của mình là `user.getRoles()` trong controller. Quan hệ lazy chỉ được tải khi có người chạm vào, mà lúc controller chạm thì `rotate()` đã xong, transaction đóng rồi.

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
```

Lấy đủ dữ liệu khi còn trong transaction, rồi trả ra một record. Làm vậy cũng khỏi gặp lỗi JSON lặp vô tận khi `User` trỏ tới `Role` rồi `Role` trỏ ngược lại.

Lên mạng tìm bạn sẽ thấy lời khuyên bật `spring.jpa.open-in-view`. Thật ra Spring Boot bật sẵn nó, nên nếu lỗi này hiện ra trong controller thì project của bạn đã có người tắt đi, và họ làm đúng. Khi bật, mỗi request giữ một connection database tới tận lúc ghi xong response, còn các câu N+1 thì chạy ngầm mà không ai thấy.

## 401, 403, và cái 500 ở giữa

401 là server chưa biết bạn là ai: thiếu token, sai chữ ký, hết hạn. Header `WWW-Authenticate` thường ghi lý do. 403 là biết rồi nhưng không cho. Đặt `logging.level.org.springframework.security=TRACE` để thấy filter nào từ chối và người dùng đang có quyền gì.

Khó đoán hơn là một user thường gọi API của admin mà nhận 500. `@PreAuthorize` kiểm quyền ngay lúc gọi method của controller, nên exception của nó cũng rơi vào `@ExceptionHandler(Exception.class)` mà bạn viết để bắt mọi thứ. Handler đó trả 500, và Spring Security không còn cơ hội trả 403. Thêm một handler riêng để ném lại:

```java
@ExceptionHandler(AccessDeniedException.class)
void accessDenied(AccessDeniedException ex) { throw ex; }   // ném lại để Spring Security trả 403
```

## Bỏ bản sửa đi, xem nó đỏ lại

Trước khi sửa, viết một test hoặc một lệnh `curl` lần nào chạy cũng ra lỗi. Đổi một chỗ rồi chạy lại. Khi đã xanh, bỏ bản sửa ra: test đỏ lại thì bạn mới chắc mình tìm đúng, còn vẫn xanh thì thứ vừa sửa chẳng liên quan. Giữ test đó trong repo.

Cần nhìn vào lúc chạy thì exception breakpoint rất đáng dùng, vì nó dừng ngay chỗ exception được ném ra, kể cả khi framework bắt lại sau đó. Còn lỗi đang xảy ra trên production thì rollback trước, tìm nguyên nhân sau.

## Bài tập

### Bài 1: User thường xoá user, nhận 500

Bạn thêm `@PreAuthorize("hasRole('ADMIN')")` vào `DELETE /users/{id}`. User thường gọi thì nhận 500 "Unexpected error". Project có `@RestControllerAdvice` với `@ExceptionHandler(Exception.class)`. Viết test chứng minh nguyên nhân trước khi sửa.

::::deep[Lời giải Bài 1]
Test MockMvc: đăng nhập bằng user thường, gọi `DELETE /users/1`, mong 403. Chạy sẽ đỏ vì nhận 500.

Thêm handler cho `AccessDeniedException` ném lại, hoặc tự trả `ProblemDetail` 403. Test xanh. Xoá handler đi, test lại đỏ với 500, vậy là đúng nguyên nhân.

Nên có thêm một test không gửi token và mong 401. Lỗi đó do filter trả ra trước khi tới controller, nên `@RestControllerAdvice` không đụng tới được.
::::

### Bài 2: Duyệt bản sửa 403 của AI

Token có `"roles": ["ADMIN"]` mà `hasRole('ADMIN')` lúc nào cũng 403. AI đề xuất đổi các chỗ đó thành `permitAll()` "để test trước". Bạn làm gì?

::::deep[Lời giải Bài 2]
Không nhận. `permitAll()` làm lỗi biến mất cùng với cả lớp bảo vệ, và những dòng "để test trước" rất hay đi thẳng lên production.

Bật TRACE cho Spring Security rồi xem authority thật của người dùng. Bộ chuyển JWT mặc định đọc claim `scope` và thêm tiền tố `SCOPE_`, không đọc `roles`, nên không bao giờ có `ROLE_ADMIN`.

Cấu hình `JwtAuthenticationConverter` đọc claim `roles` với tiền tố `ROLE_`. Viết hai test: token có `ADMIN` thì vào được, token không có thì 403.
::::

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
