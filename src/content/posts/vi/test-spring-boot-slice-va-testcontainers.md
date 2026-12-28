---
title: "Test Spring Boot: slice test, integration test và Testcontainers"
description: "Slice test xanh hết, vậy mà user thường vẫn gọi được API xoá user. Xem mỗi loại test của Spring Boot nạp những gì, chỗ nào test xanh mà không kiểm được gì, và cách chạy PostgreSQL thật bằng Testcontainers mà bộ test không chậm đi."
date: 2026-11-18
area: spring
level: senior
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot-test, webmvctest, datajpatest, testcontainers, integration-test, mockmvc]
---

> Cụm bài **Test trong Spring Boot**: [1. Unit test với JUnit và Mockito](/posts/unit-test-junit-5-va-mockito) · **2. Slice test và Testcontainers**

:::summary
`@WebMvcTest` kiểm được URL, status và JSON, nhưng không nạp cấu hình security của bạn, nên quyền phải test bằng `@SpringBootTest`. Trong `@DataJpaTest`, gọi `flush()` rồi `clear()` trước khi đọc lại, và chạy trên đúng loại database của production. Các class test dùng chung một cấu hình thì Spring chỉ phải khởi động một lần.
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
- Pin image: `postgres:19`, không `latest`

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

API xoá user có `@PreAuthorize("hasRole('ADMIN')")`, kèm một slice test xanh. Lên production, một user thường gọi vào, nhận 200, và user kia bị xoá thật. Admin thử xoá chính mình thì nhận 500, đáng lẽ phải là 400. Cả hai lỗi lọt qua vì chưa có test nào cho request đi trọn đường, qua security thật, controller thật và chỗ xử lý lỗi thật.

Mỗi loại test của Spring Boot chỉ dựng một phần của app, nên chỉ trả lời được một loại câu hỏi:

```mermaid
flowchart TD
  A{"Cần trả lời câu gì?"} -->|"Logic"| U["Unit test, không Spring"]
  A -->|"Tầng HTTP"| C["@WebMvcTest"]
  A -->|"Repository và SQL"| D["@DataJpaTest + flush/clear"]
  A -->|"Cả luồng, phân quyền"| E["@SpringBootTest + Testcontainers"]
```

## @WebMvcTest không đọc SecurityConfig

`@WebMvcTest(UserController.class)` dựng riêng tầng web: controller, `@ControllerAdvice`, phần đổi JSON và validation. Service không có mặt, bạn đưa bản giả vào bằng `@MockitoBean`. Nó chạy nhanh và rất hợp với câu hỏi kiểu "gửi email sai định dạng thì có ra 400 không".

Để nhanh được như vậy, nó bỏ qua các class `@Configuration`, trong đó có `SecurityConfig` của bạn. Test chạy với security mặc định của Spring Boot. Không ai bật `@EnableMethodSecurity` thì `@PreAuthorize` nằm đó mà không có tác dụng. Test của API xoá user xanh là vì nó chưa hề hỏi tới quyền.

## Hỏi về quyền thì dựng cả app

`@SpringBootTest` dựng toàn bộ app. Thêm `@AutoConfigureMockMvc` thì request đi qua đúng chuỗi filter security của bạn mà không cần mở cổng. Ký token bằng chính `JwtEncoder` của app, tạo user với đúng quyền cần kiểm, rồi gọi: không có token ra 401, thiếu quyền ra 403, admin ra 204, admin tự xoá mình ra 400.

Ca 403 hay lòi ra lỗi nhất. `@PreAuthorize` ném `AccessDeniedException` khi request đã vào tới tầng controller, nên một `@ExceptionHandler(Exception.class)` bắt tất cả sẽ vớ luôn nó và trả 500.

Cần kiểm cookie hay filter của Tomcat thì đặt `webEnvironment = RANDOM_PORT` để có server thật. Loại này chậm hơn, vài test là đủ.

## Repository xanh vì đọc lại từ bộ nhớ

```java
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
class UserRepositoryPostgresTest {
    @Container @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19"); // ghim phiên bản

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

Bỏ dòng `flush` và `clear` đi thì test này vẫn xanh, kể cả khi mapping bảng nối bị sai. JPA nhớ object bạn vừa `save` và đưa lại đúng object đó, role vẫn nằm sẵn bên trong. `flush()` bắt SQL chạy, `clear()` bỏ object cũ đi, lần đọc sau phải dựng lại từ database.

PostgreSQL ở đây là thật, Testcontainers bật nó trong Docker rồi tắt khi test xong. H2 nhanh hơn nhưng khoá dòng và so sánh chuỗi theo cách khác, nên có câu xanh trên H2 mà hỏng trên production. `@ServiceConnection` để Boot tự lấy URL, user và mật khẩu từ container. Nhiều bài cũ còn thêm `@AutoConfigureTestDatabase(replace = NONE)`, từ Boot 3.4 thì không cần nữa.

Với `disabledWithoutDocker = true`, máy không có Docker sẽ bỏ qua test này thay vì báo đỏ. Tiện cho người mới clone code về, nhưng trên CI thì nhớ nhìn số test bị skip.

## Để test commit thật

`@DataJpaTest` tự rollback sau mỗi test. Thấy tiện, nhiều người đặt luôn `@Transactional` lên `@SpringBootTest`. Lúc đó cả test nằm trong một transaction mở suốt, và nó che đi đúng những thứ hay hỏng: đọc quan hệ lazy ở controller vẫn chạy trong khi production ném `LazyInitializationException`, còn listener `AFTER_COMMIT` thì không bao giờ được gọi vì có commit đâu. Dùng `RANDOM_PORT` thì server chạy ở thread khác, rollback của test cũng không với tới.

Với luồng quan trọng, mình để nó commit thật rồi xoá dữ liệu trong `@BeforeEach`.

## Đừng bắt Spring khởi động lại

Dựng xong một context thì Spring giữ lại cho class test sau, miễn là cấu hình giống hệt. Chỉ cần khác một `@MockitoBean` là nó khởi động lại cả app. Container cũng nên dùng chung: khai báo `@Bean @ServiceConnection` trong một `@TestConfiguration` rồi `@Import` vào các test cần tới.

Đang lên Spring Boot 4 thì có hai chỗ phải sửa tay. `@MockBean` đã bị xoá, thay bằng `@MockitoBean`, và mỗi công nghệ có starter test riêng, như `spring-boot-starter-webmvc-test`.

## Bài tập

### Bài 1: "Đã test phân quyền"

AI viết `@WebMvcTest(UserController.class)` với `@WithMockUser(roles = "USER")`, gọi `DELETE /api/v1/users/2`, mong 403 và ghi chú "đã test phân quyền". Test đỏ vì nhận 200. AI đề xuất thêm `@EnableMethodSecurity` vào test. Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
Thêm vào thì test xanh, nhưng bạn vừa bật security cho riêng cái test. App thật có bật hay không vẫn chưa ai biết, các luật theo URL và phần đổi role từ token cũng chưa được đụng tới.

Giữ slice test này cho JSON và mã lỗi. Phần quyền chuyển sang `@SpringBootTest` với MockMvc, token ký bằng `JwtEncoder` của app: user thường 403, admin 204, admin tự xoá mình 400.
::::

### Bài 2: Bộ test từ 2 lên 9 phút

Bật log `org.springframework.test.context.cache=DEBUG` thì thấy 14 context cho 40 class test. Mỗi class khai `@MockitoBean` riêng, ba class có `@DirtiesContext`. Bạn sửa thế nào?

::::deep[Lời giải Bài 2]
14 context là 14 lần khởi động app, có thể kèm 14 container. Cứ `@MockitoBean`, `@TestPropertySource`, profile hay `@Import` khác đi là Spring phải dựng context mới. `@DirtiesContext` thì bảo nó vứt cái đang có.

Gom các test tích hợp về một base class: cùng một bộ `@MockitoBean`, chỉ giả những hệ thống bên ngoài, cùng một `@Import(PostgresConfig.class)`. Bỏ `@DirtiesContext`, thay bằng dọn dữ liệu trong `@BeforeEach`. Mục tiêu là một context cho `@SpringBootTest` và một cho `@DataJpaTest`.

Vẫn còn chậm thì đổi tên các test này thành `*IT.java` để `failsafe` chạy riêng, song song trên CI.
::::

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
