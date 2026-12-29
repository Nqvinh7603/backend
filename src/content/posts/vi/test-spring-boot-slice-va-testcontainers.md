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
### So sánh @WebMvcTest, @DataJpaTest và @SpringBootTest
**Slice test** chỉ nạp một phần của ứng dụng nên chạy nhanh. `@SpringBootTest` nạp cả ứng dụng nên chậm hơn nhưng kiểm được trọn luồng.

| Loại test | Kiểm được |
| --- | --- |
| `@WebMvcTest` | URL, status, JSON, validation |
| `@DataJpaTest` | Mapping, query, constraint |
| `@SpringBootTest` | Cả luồng, security của app |
| Testcontainers | Hành vi của database thật |

### Test controller với @WebMvcTest và @MockitoBean
`@WebMvcTest` nạp controller, advice, Jackson và validation, còn service được thay bằng `@MockitoBean`. Nó dùng security mặc định của Spring Boot và bỏ qua `SecurityConfig` của bạn.

```java
@WebMvcTest(UserController.class)
class UserControllerWebMvcTest {
  @Autowired MockMvc mvc;
  @MockitoBean UserService userService;
  // test thêm @WithMockUser
  // và .with(csrf())
}
```

### Test repository với @DataJpaTest, flush() và clear()
Gọi `flush()` để câu SQL chạy thật, rồi gọi `clear()` để xoá **persistence context**. Nhờ vậy lần đọc sau lấy dữ liệu từ database.

```mermaid
flowchart TD
  A["save(role)"] --> B["flush(): INSERT xuống DB"]
  B --> C["clear(): xoá cache cấp 1"]
  C --> D["findById: đọc lại từ DB"]
  D --> E["assert trên dữ liệu thật"]
```

### So sánh MockMvc và RANDOM_PORT
`MockMvc` chạy request ngay trên thread của test và không mở server. `RANDOM_PORT` chạy Tomcat thật nên chậm hơn nhưng giống production hơn.

| | MockMvc | RANDOM_PORT |
| --- | --- | --- |
| Server | Không có | Tomcat thật |
| Thread chạy request | Thread của test | Thread của server |
| `@Transactional` của test có rollback | Có | Không |

### @Transactional trên integration test che mất lỗi
Transaction của test mở từ đầu tới cuối nên che những lỗi production sẽ gặp. Luồng quan trọng nên commit thật và xoá dữ liệu trong `@BeforeEach`.

- Đọc quan hệ lazy không ném `LazyInitializationException`
- Lỗi constraint lúc commit không xuất hiện
- Listener `AFTER_COMMIT` không bao giờ chạy
- Với `RANDOM_PORT`, dữ liệu server ghi không được rollback

### Testcontainers và context cache của Spring
**Testcontainers** chạy PostgreSQL thật trong Docker, `@ServiceConnection` giúp Boot tự lấy thông tin kết nối. Spring giữ context trong **context cache** để dùng lại khi cấu hình giống hệt.

- Cả bộ test dùng chung một container
- Các class khai cùng một bộ `@MockitoBean`
- Tránh `@DirtiesContext` vì nó buộc Spring dựng lại context
- Ghim phiên bản image `postgres:19`, tránh `latest`

### Ghi nhớ
- Xác định cần kiểm điều gì rồi mới chọn loại test.
- `@WebMvcTest` không chứng minh được phân quyền đúng.
- Với id `IDENTITY`, lỗi constraint xuất hiện ngay ở `save()`.
- Boot 4 đã xoá `@MockBean`, thay bằng `@MockitoBean`.
### Điểm phỏng vấn
- `@WebMvcTest` khác `@SpringBootTest` thế nào? → Nó chỉ nạp tầng web, service phải mock.
- Có nên đặt `@Transactional` trên integration test? → Không nên với luồng quan trọng, vì nó che lỗi.
- Bộ test chạy 15 phút thì xem gì trước? → Đếm số context Spring đã tạo.
### Lỗi thường gặp
- Quên `clear()` nên test xanh dù mapping bảng nối sai.
- Dùng H2 nên bỏ sót khác biệt về khoá và so sánh chuỗi.
- `@ExceptionHandler(Exception.class)` biến lỗi 403 thành 500.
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

## @WebMvcTest không nạp SecurityConfig nên không test được quyền

`@WebMvcTest(UserController.class)` dựng riêng tầng web: controller, `@ControllerAdvice`, phần đổi JSON và validation. Service không có mặt, bạn đưa bản giả vào bằng `@MockitoBean`. Nó chạy nhanh và rất hợp với câu hỏi kiểu "gửi email sai định dạng thì có ra 400 không".

Để nhanh được như vậy, nó bỏ qua các class `@Configuration`, trong đó có `SecurityConfig` của bạn. Test chạy với security mặc định của Spring Boot. Trong test không có `@EnableMethodSecurity` nên `@PreAuthorize` không có tác dụng. Test của API xoá user xanh là vì nó chưa kiểm quyền.

## Test phân quyền với @SpringBootTest và MockMvc

Muốn kiểm quyền thì phải dựng cả app. `@SpringBootTest` dựng toàn bộ app. Thêm `@AutoConfigureMockMvc` thì request đi qua đúng chuỗi filter security của bạn mà không cần mở cổng. Ký token bằng chính `JwtEncoder` của app, tạo user với đúng quyền cần kiểm, rồi gọi: không có token ra 401, thiếu quyền ra 403, admin ra 204, admin tự xoá mình ra 400.

Trường hợp 403 hay phát hiện ra lỗi nhất. `@PreAuthorize` ném `AccessDeniedException` khi request đã vào tới tầng controller, nên một `@ExceptionHandler(Exception.class)` sẽ bắt luôn cả lỗi này và trả 500.

Cần kiểm cookie hay filter của Tomcat thì đặt `webEnvironment = RANDOM_PORT` để có server thật. Loại này chậm hơn, vài test là đủ.

## Test repository với @DataJpaTest, flush, clear và Testcontainers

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

PostgreSQL ở đây là thật, Testcontainers bật nó trong Docker rồi tắt khi test xong. H2 nhanh hơn nhưng khoá dòng và so sánh chuỗi theo cách khác, nên có câu truy vấn chạy đúng trên H2 mà lỗi trên production. `@ServiceConnection` để Boot tự lấy URL, user và mật khẩu từ container. Nhiều bài cũ còn thêm `@AutoConfigureTestDatabase(replace = NONE)`, từ Boot 3.4 thì không cần nữa.

Với `disabledWithoutDocker = true`, máy không có Docker sẽ bỏ qua test này thay vì báo đỏ. Tiện cho người mới clone code về, nhưng trên CI thì nhớ nhìn số test bị skip.

## @Transactional trên @SpringBootTest che mất lỗi khi commit

`@DataJpaTest` tự rollback sau mỗi test. Thấy tiện, nhiều người đặt luôn `@Transactional` lên `@SpringBootTest`. Lúc đó cả test nằm trong một transaction mở suốt, và nó che đi những lỗi hay gặp. Đọc quan hệ lazy ở controller vẫn chạy trong khi production ném `LazyInitializationException`, còn listener `AFTER_COMMIT` thì không bao giờ được gọi vì transaction không commit. Dùng `RANDOM_PORT` thì server chạy ở thread khác, nên rollback của test không huỷ được dữ liệu server đã ghi.

Với luồng quan trọng, mình để nó commit thật rồi xoá dữ liệu trong `@BeforeEach`.

## Dùng lại Spring context để bộ test chạy nhanh

Dựng xong một context thì Spring giữ lại cho class test sau, miễn là cấu hình giống hệt. Chỉ cần khác một `@MockitoBean` là nó phải dựng thêm một context mới, tức khởi động app thêm một lần. Container cũng nên dùng chung: khai báo `@Bean @ServiceConnection` trong một `@TestConfiguration` rồi `@Import` vào các test cần tới.

Đang lên Spring Boot 4 thì có hai chỗ phải sửa tay. `@MockBean` đã bị xoá, thay bằng `@MockitoBean`, và mỗi công nghệ có starter test riêng, như `spring-boot-starter-webmvc-test`.

## Bài tập

### Bài 1: Test phân quyền bằng @WebMvcTest nhận 200 thay vì 403

AI viết `@WebMvcTest(UserController.class)` với `@WithMockUser(roles = "USER")`, gọi `DELETE /api/v1/users/2`, mong 403 và ghi chú "đã test phân quyền". Test đỏ vì nhận 200. AI đề xuất thêm `@EnableMethodSecurity` vào test. Bạn nghĩ sao?

::::deep[Lời giải Bài 1]
Thêm vào thì test xanh, nhưng bạn vừa bật security cho riêng cái test. App thật có bật hay không vẫn chưa ai biết, các luật theo URL và phần đổi role từ token cũng chưa được đụng tới.

Giữ slice test này cho JSON và mã lỗi. Phần quyền chuyển sang `@SpringBootTest` với MockMvc, token ký bằng `JwtEncoder` của app: user thường 403, admin 204, admin tự xoá mình 400.
::::

### Bài 2: Bộ test chậm vì Spring tạo 14 context

Bộ test của bạn từ 2 phút tăng lên 9 phút. Bật log `org.springframework.test.context.cache=DEBUG` thì thấy 14 context cho 40 class test. Mỗi class khai `@MockitoBean` riêng, ba class có `@DirtiesContext`. Bạn sửa thế nào?

::::deep[Lời giải Bài 2]
14 context là 14 lần khởi động app, có thể kèm 14 container. Cứ `@MockitoBean`, `@TestPropertySource`, profile hay `@Import` khác đi là Spring phải dựng context mới. `@DirtiesContext` thì buộc Spring bỏ context đang có.

Gom các test tích hợp về một base class: cùng một bộ `@MockitoBean`, chỉ giả những hệ thống bên ngoài, cùng một `@Import(PostgresConfig.class)`. Bỏ `@DirtiesContext`, thay bằng dọn dữ liệu trong `@BeforeEach`. Mục tiêu là một context cho `@SpringBootTest` và một cho `@DataJpaTest`.

Vẫn còn chậm thì đổi tên các test này thành `*IT.java` để `failsafe` chạy riêng, song song trên CI.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| test slice | /test slaɪs/ | test chỉ nạp một phần ứng dụng | "A test slice loads only the web layer, so it starts faster than the full app." |
| integration test | /ˌɪn.təˈɡreɪ.ʃən test/ | test nhiều thành phần với nhau | "Authorization rules need an integration test with the real filter chain." |
| context caching | /ˈkɑːn.tekst ˈkæʃ.ɪŋ/ | cache Spring context giữa test | "Every distinct set of mocked beans breaks context caching." |
| persistence context | /pɚˈsɪs.təns ˈkɑːn.tekst/ | bộ nhớ đệm entity của JPA | "Clear the persistence context, or you'll read the object back from memory." |
| roll back | /roʊl bæk/ | huỷ thay đổi | "With a random port the test transaction can't roll back the server's work." |
| throwaway container | /ˈθroʊ.ə.weɪ kənˈteɪ.nɚ/ | container dùng một lần | "Testcontainers gives each run a throwaway Postgres." |
| service connection | /ˈsɝː.vɪs kəˈnek.ʃən/ | Boot tự lấy thông tin kết nối | "With a service connection Boot reads the JDBC URL straight from the container." |
| flaky | /ˈfleɪ.ki/ | lúc xanh lúc đỏ | "Shared mutable test data is the usual cause of flaky integration tests." |
| post-processor | /poʊst ˈprɑː.ses.ɚ/ | bước xử lý thêm cho request test | "The jwt() post-processor fakes an authenticated request." |
| test fixture | /test ˈfɪks.tʃɚ/ | dữ liệu dựng sẵn cho test | "Our test data factory builds a fixture with exactly the permissions a test needs." |
