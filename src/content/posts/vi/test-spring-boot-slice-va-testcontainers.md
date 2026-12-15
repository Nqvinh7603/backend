---
title: "Test Spring Boot: slice test, integration test và Testcontainers"
description: "@WebMvcTest, @DataJpaTest và các slice nạp gì, @SpringBootTest với MockMvc hay server thật, bẫy @Transactional trong test, context caching, Testcontainers với @ServiceConnection, test security bằng JWT thật, và các thay đổi test trong Spring Boot 4, qua lab chạy được."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot-test, webmvctest, datajpatest, testcontainers, integration-test, mockmvc]
---

> Cụm bài **Test trong Spring Boot**: [1. Unit test với JUnit và Mockito](/posts/unit-test-junit-5-va-mockito) · **2. Slice test và Testcontainers**

Phần lớn bug của REST service nằm ở chỗ nối: JSON map sai, validation không chạy, query sai trên DB thật, security trả 500 thay vì 403. Bài này test các chỗ nối đó bằng slice test, integration test và Testcontainers mà bộ test vẫn nhanh. Ví dụ lấy từ lab Spring Boot 4.0.3: `mvn test` chạy 29 test, 28 pass, 1 skip.

:::summary
```mermaid
flowchart TD
  A{"Cần trả lời câu gì?"} -->|"Logic"| U["Unit test, không Spring"]
  A -->|"Tầng HTTP"| C["@WebMvcTest"]
  A -->|"Repository và SQL"| D["@DataJpaTest + flush/clear"]
  A -->|"Cả luồng, phân quyền"| E["@SpringBootTest + Testcontainers"]
```

- **Slice test** nạp một lát: `@WebMvcTest` (tầng web), `@DataJpaTest` (JPA + DB, rollback sau mỗi test).
- `@SpringBootTest` nạp cả app; `MockMvc` chạy trên thread test, `RANDOM_PORT` là HTTP thật.
- Trong `@DataJpaTest`, gọi `flush()` + `clear()`, nếu không bạn chỉ test cache cấp 1.
- `@Transactional` trên integration test **che bug**; test quan trọng nên commit thật.
- **Testcontainers** + `@ServiceConnection`: DB thật trong Docker, Boot tự lấy URL, user, password.

**Đọc tiếp nếu:** bộ test của bạn chậm dần, hoặc xanh trên H2 mà đỏ trên production.
:::

::::sheet
### Chọn loại test theo câu hỏi
Mỗi loại test trả lời một câu hỏi. **Slice test** nạp một lát của ứng dụng nên nhanh; **@SpringBootTest** nạp cả ứng dụng.

| Annotation | Trả lời câu hỏi |
| --- | --- |
| `@WebMvcTest` | URL, status, JSON, validation |
| `@DataJpaTest` | Mapping, query, constraint |
| `@SpringBootTest` | Cả luồng, security thật |
| Testcontainers | Hành vi của DB thật |

### Slice test tầng web
`@WebMvcTest` nạp controller, advice, Jackson, validation; service thay bằng **@MockitoBean**. Slice dùng security chain **mặc định**, không phải chain của bạn.

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
  @Autowired MockMvc mvc;
  @MockitoBean UserService userService;
  // test thêm @WithMockUser
  // và .with(csrf())
}
```

### Repository: flush và clear
`@DataJpaTest` rollback sau mỗi test. Gọi **flush()** để SQL thật chạy, **clear()** để lần đọc sau xuống DB, không lấy object trong bộ nhớ.

```mermaid
flowchart TD
  A["save(role)"] --> B["flush(): INSERT xuống DB"]
  B --> C["clear(): xoá cache cấp 1"]
  C --> D["findById: đọc lại từ DB"]
  D --> E["assert trên dữ liệu thật"]
```

### MockMvc hay server thật
`MockMvc` chạy request trên **thread của test**, không có server. `RANDOM_PORT` chạy Tomcat thật, gửi HTTP thật; chậm hơn nhưng giống production hơn.

| | MockMvc | RANDOM_PORT |
| --- | --- | --- |
| Server | Không có | Tomcat thật |
| Thread | Cùng thread test | Thread server |
| `@Transactional` rollback | Được | Không |

### Bẫy @Transactional trên test
Transaction của test mở suốt, nên **che bug** mà production gặp. Test quan trọng nên commit thật và tự dọn dữ liệu trong `@BeforeEach`.

- Che `LazyInitializationException` khi đọc quan hệ lazy
- Che lỗi constraint lúc commit
- Listener `AFTER_COMMIT` không bao giờ chạy
- Không tác dụng với `RANDOM_PORT`

### Testcontainers và giữ test nhanh
**Testcontainers** chạy PostgreSQL thật trong Docker; `@ServiceConnection` cho Boot tự lấy URL, user, password. Mỗi cấu hình khác nhau tạo một **context** mới.

- Dùng một container chung cho cả bộ test
- Giữ tổ hợp `@MockitoBean` giống nhau giữa các class
- Tránh `@DirtiesContext`, nó buộc khởi động lại context
- Pin image: `postgres:17-alpine`, không `latest`

### Ghi nhớ
- Chọn test theo câu hỏi cần trả lời, không theo thói quen.
- Slice test không chứng minh quy tắc phân quyền đúng.
- Với `IDENTITY`, lỗi constraint ném ngay ở `save()`.
- Boot 4 xoá `@MockBean`; dùng `@MockitoBean` từ Boot 3.4.
### Điểm phỏng vấn
- `@WebMvcTest` khác `@SpringBootTest`? → Chỉ tầng web, mock phần còn lại.
- Có nên `@Transactional` trên integration test? → Che bug; commit thật, tự dọn dữ liệu.
- Bộ test chạy 15 phút? → Đếm số context được tạo trước tiên.
### Lỗi thường gặp
- Quên `clear()`, test xanh dù mapping join table sai.
- Dùng H2 thay DB thật, bỏ sót khác biệt collation và khoá.
- Catch-all `@ExceptionHandler(Exception.class)` biến 403 thành 500.
::::

## 1. Vấn đề

API xoá user có `@PreAuthorize("hasRole('ADMIN')")`. Slice test xanh. Trên production, user thường gọi và nhận **200**, còn admin xoá chính mình nhận **500** thay vì 400. Slice không nạp `SecurityConfig`, nên không test nào thấy cả hai lỗi.

## 2. Ý chính

Chọn loại test theo **câu hỏi cần trả lời**, không theo thói quen. Slice nhanh vì bỏ qua bean không liên quan: `@Service` không được nạp vào `@WebMvcTest`, bạn cấp bằng `@MockitoBean`.

| Annotation | Nạp gì | Trả lời |
| --- | --- | --- |
| (chỉ Mockito) | không Spring | logic nghiệp vụ |
| `@WebMvcTest(X.class)` | controller, advice, Jackson, validation, security mặc định | URL, status, JSON, validation |
| `@DataJpaTest` | entity, repository, DataSource | mapping, query, constraint |
| `@SpringBootTest` + MockMvc | cả context, không server | luồng đầy đủ qua security chain thật |
| `@SpringBootTest(RANDOM_PORT)` | cả context + Tomcat thật | cookie, filter của container, chuyển thread |

### 2.1 Bẫy hay gặp

| Bẫy | Hệ quả | Sửa |
| --- | --- | --- |
| Không `flush()` + `clear()` trong `@DataJpaTest` | đọc lại object trong bộ nhớ, mapping sai vẫn xanh | luôn `flush()`, `clear()` trước khi đọc lại |
| `IDENTITY` id | `save()` đã chạy INSERT, lỗi unique ném ở `save` | `assertThatThrownBy(() -> repo.saveAndFlush(dup))` |
| `@Transactional` trên integration test | không rollback với `RANDOM_PORT`; che `LazyInitializationException`; `AFTER_COMMIT` không chạy | commit thật, tự dọn dữ liệu |
| Slice test để kiểm phân quyền | slice dùng chain mặc định, không phải của bạn | `@SpringBootTest` với JWT thật |
| Mỗi class một tổ hợp `@MockitoBean` | mỗi tổ hợp một Spring context mới | gom vào base class, tránh `@DirtiesContext` |

### 2.2 Spring Boot 4 đổi gì?

- Starter test theo module: `spring-boot-starter-webmvc-test`, `-data-jpa-test`; package slice đổi theo.
- `@MockBean` bị xoá; dùng `@MockitoBean` (có từ Boot 3.4).
- JUnit 6 (API Jupiter giữ nguyên); thêm `RestTestClient`.

## 3. Trong Java

```java
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE) // giữ datasource, không thay bằng H2
@Testcontainers(disabledWithoutDocker = true)
class UserRepositoryPostgresTest {
    @Container @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine"); // pin version

    @Autowired UserRepository users;
    @Autowired TestEntityManager em;

    @Test
    void savesRolesThroughJoinTable() {
        User u = users.save(new User("an@x.vn", Set.of(role("HR"))));
        em.flush(); em.clear();                    // SQL thật chạy, lần đọc sau xuống DB
        assertThat(users.findWithRolesById(u.getId()).orElseThrow().getRoles())
            .extracting(Role::getName).containsExactly("HR");
    }
}
```

Một container dùng chung: khai báo `@Bean @ServiceConnection` trong một `@TestConfiguration` rồi `@Import` ở mọi test. Ngôn ngữ khác: Testcontainers có bản Go, Node.js, .NET, Python.

::::deep[Test phân quyền bằng JWT thật]
Integration test ký token bằng đúng `JwtEncoder` của app, tạo user với **đúng** quyền test cần, rồi kiểm:

| Kịch bản | Mong đợi |
| --- | --- |
| sai mật khẩu, không token, token bị sửa chữ ký | 401, `WWW-Authenticate: Bearer`, `application/problem+json` |
| role thiếu permission | 403 |
| thiếu ADMIN ở method có `@PreAuthorize` | 403 |
| dùng lại refresh token cũ | 401 và thu hồi cả family |

`@PreAuthorize` ném `AccessDeniedException` **bên trong** controller, nên advice có `@ExceptionHandler(Exception.class)` nuốt nó và trả 500. Chỉ khi có advice thật, method security thật và chain thật cùng lúc mới thấy lỗi này.
::::

## 4. Làm việc với AI

**Giao cho AI:** khung `@WebMvcTest` cho mọi endpoint, ma trận test phân quyền, cấu hình Testcontainers dùng chung.

**Tự kiểm trong code AI viết:**

- [ ] `@DataJpaTest` có `flush()` + `clear()` trước khi đọc lại.
- [ ] Không có `@Transactional` trên test `RANDOM_PORT` hay test luồng quan trọng.
- [ ] Phân quyền được kiểm bằng `@SpringBootTest`, không bằng slice.
- [ ] Không có `@MockBean`, không `@DirtiesContext` không lý do.
- [ ] Image Testcontainers có version cố định, không `latest`.

## 5. Bài tập

### Bài 1: "Đã test phân quyền"

AI viết `@WebMvcTest(UserController.class)` với `@WithMockUser(roles = "USER")` gọi `DELETE /api/v1/users/2`, mong 403, và ghi "đã test phân quyền". Test đỏ: nhận 200. AI đề xuất thêm `@EnableMethodSecurity` vào test. Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
Slice không nạp `SecurityConfig` (nó cần một `@Component` slice bỏ qua), nên `@PreAuthorize` không có hiệu lực. Thêm `@EnableMethodSecurity` làm test xanh nhưng vẫn không kiểm chain thật của bạn (quy tắc URL, converter roles).

Giữ slice cho mapping lỗi và JSON. Chuyển test quyền sang `@SpringBootTest` + MockMvc với JWT ký bằng `JwtEncoder` của app: user thường 403, admin 204, admin xoá chính mình 400.
::::

### Bài 2: Bộ test từ 2 lên 9 phút

Log `org.springframework.test.context.cache=DEBUG` báo 14 context cho 40 test class. Mỗi class khai `@MockitoBean` riêng, ba class có `@DirtiesContext`. Sửa thế nào?

::::deep[Lời giải Bài 2]
Mỗi tổ hợp `@MockitoBean`, `@TestPropertySource`, profile, `@Import` khác nhau là một khoá cache khác, tức một lần khởi động app (và có thể một container). `@DirtiesContext` vứt context đi.

Sửa: một base class cho integration test với cùng `@MockitoBean` (chỉ mock hệ thống ngoài), cùng `@Import(PostgresConfig.class)`; thay `@DirtiesContext` bằng dọn dữ liệu trong `@BeforeEach`. Mục tiêu: một context cho `@SpringBootTest`, một cho `@DataJpaTest`. Tách integration sang `failsafe` (`*IT.java`) để chạy song song trên CI.
::::

## Tóm tắt

- Chọn loại test theo câu hỏi cần trả lời.
- Slice không chứng minh phân quyền; dùng `@SpringBootTest` với JWT thật.
- `flush()` + `clear()` trong `@DataJpaTest`.
- `@Transactional` trên integration test che bug.
- Giữ tổ hợp `@MockitoBean` giống nhau; một container dùng chung.

Đọc thêm: [Unit test với JUnit và Mockito](/posts/unit-test-junit-5-va-mockito).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| test slice | /test slaɪs/ | lát cắt ứng dụng để test | "A test slice loads only the web layer, so it starts in milliseconds." |
| integration test | /ˌɪn.təˈɡreɪ.ʃən test/ | test nhiều thành phần với nhau | "Authorization rules need an integration test with the real filter chain." |
| context caching | /ˈkɑːn.tekst ˈkæʃ.ɪŋ/ | cache Spring context giữa test | "Every distinct set of mocked beans breaks context caching." |
| persistence context | /pɚˈsɪs.təns ˈkɑːn.tekst/ | bộ nhớ đệm entity của JPA | "Clear the persistence context, or you'll read the object back from memory." |
| roll back | /roʊl bæk/ | huỷ thay đổi | "With a random port the test transaction can't roll back the server's work." |
| throwaway container | /ˈθroʊ.ə.weɪ kənˈteɪ.nɚ/ | container dùng một lần | "Testcontainers gives each run a throwaway Postgres." |
| service connection | /ˈsɝː.vɪs kəˈnek.ʃən/ | Boot tự lấy thông tin kết nối | "With a service connection Boot reads the JDBC URL straight from the container." |
| flaky | /ˈfleɪ.ki/ | lúc xanh lúc đỏ | "Shared mutable test data is the usual cause of flaky integration tests." |
| post-processor | /poʊst ˈprɑː.ses.ɚ/ | bước xử lý thêm cho request test | "The jwt() post-processor fakes an authenticated request." |
| test fixture | /test ˈfɪks.tʃɚ/ | dữ liệu dựng sẵn cho test | "Our test data factory builds a fixture with exactly the permissions a test needs." |
