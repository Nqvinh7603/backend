---
title: Test với database thật
goal: Chạy test trên PostgreSQL thật để bắt lỗi SQL, và thử cả app từ request tới từng dòng dữ liệu.
minutes: 50
---

Hai bài trước dùng mock cho repository. Mock trả đúng thứ bạn dặn, nên câu SQL sai, cột đổi tên hay lỗi N+1 vẫn cho test xanh. Muốn biết câu SQL có chạy được không, phải đưa nó cho PostgreSQL.

## Nói dễ hiểu

**Test tích hợp** (integration test) kiểm tra nhiều phần chạy cùng nhau, ở đây là code Java và database.

**Testcontainers** là thư viện Java biết gọi Docker. Trước khi test chạy, nó bật một PostgreSQL mới tinh. Test xong, nó xoá đi. Database ở `compose.yaml` của bạn không bị đụng tới.

## Viết thử

**Bước 1.** Mở Docker. Thêm vào `pom.xml` ba thư viện, cái nào cũng có `<scope>test</scope>`:

| `groupId` | `artifactId` | Để làm gì |
| --- | --- | --- |
| `org.springframework.boot` | `spring-boot-starter-data-jpa-test` | Lát cắt cho phần database |
| `org.springframework.boot` | `spring-boot-testcontainers` | Nối container với Spring |
| `org.testcontainers` | `testcontainers-postgresql` | Biết bật PostgreSQL |

**Bước 2.** Tạo `TestcontainersConfiguration.java` trong `src/test/java/com/example/expenses`:

```java
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    // @ServiceConnection gives the address and password of this container to spring.datasource.
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:19");
    }
}
```

`PostgreSQLContainer` lấy từ `org.testcontainers.postgresql`. `@TestConfiguration` là `@Configuration` chỉ dùng cho test nào gọi tới nó. `@ServiceConnection`: lúc khởi động, Spring Boot hỏi container địa chỉ và mật khẩu, rồi dùng chúng thay ba dòng `spring.datasource`.

**Bước 3.** Test riêng phần database. Tạo `ExpenseRepositoryTest.java` cạnh `ExpenseServiceTest`:

```java
// Only the database layer. Each test runs in a transaction that is rolled back at the end.
@DataJpaTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Import(TestcontainersConfiguration.class)
class ExpenseRepositoryTest {

    @Autowired
    private ExpenseRepository expenses;

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    private AppUser lan;

    @BeforeEach
    void saveFiveExpensesInFiveCategories() {
        lan = entityManager.persist(new AppUser("lan@example.com", "not-a-real-hash"));
        for (int day = 1; day <= 5; day++) {
            Category category = entityManager.persist(new Category(lan, "Category " + day));
            entityManager.persist(new Expense(lan, category, LocalDate.of(2026, 12, day), "Day " + day, 10_000));
        }
        // Write everything, then forget it. Otherwise JPA would answer from memory and send no query at all.
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void loadsAPageAndItsCategoriesWithTwoQueries() {
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.clear();

        Page<Expense> page = expenses.search(
                lan.getId(), LocalDate.of(2026, 12, 1), LocalDate.of(2027, 1, 1), null, PageRequest.of(0, 3));
        page.forEach(expense -> assertThat(expense.getCategory().getName()).startsWith("Category"));

        assertThat(page.getContent()).hasSize(3);
        assertThat(page.getTotalElements()).isEqualTo(5);
        // one query for the page, one to count all rows
        assertThat(statistics.getPrepareStatementCount()).isEqualTo(2);
    }
}
```

- `@DataJpaTest`: chỉ tạo bean của phần database, và bọc mỗi test trong một transaction rồi `ROLLBACK`.
- `@BeforeEach`: JUnit chạy hàm này trước mỗi test.
- `TestEntityManager`: ghi và đọc entity mà không qua repository đang được kiểm tra.
- `Statistics` (`org.hibernate.stat`): Hibernate đếm số câu SQL đã chuẩn bị để gửi. Nhờ đó máy canh N+1 thay bạn.

**Bước 4.** Test cả app. App thật cần `JWT_SECRET`, nên cho test một khoá riêng, trong `src/test/resources/config/application.properties`:

```properties
# Added on top of src/main/resources/application.properties when tests run.
app.jwt.secret=only-for-tests-only-for-tests-only-for-tests
```

Phải có thư mục `config`. Đặt thẳng ở `src/test/resources` thì file này **che mất** file cấu hình chính, vì trùng tên.

Tạo `ApiClient.java` cạnh `TestcontainersConfiguration`. Nó đóng vai một người đã đăng nhập, để test đọc như một câu chuyện:

```java
/** Calls the API as one signed-in user, so that the tests read like a story. */
public class ApiClient {

    private final MockMvcTester mvc;
    private final String token;

    private ApiClient(MockMvcTester mvc, String token) {
        this.mvc = mvc;
        this.token = token;
    }

    /** Every test uses its own email, so tests that share one database do not see each other's rows. */
    public static ApiClient registerAndLogin(MockMvcTester mvc, String email) {
        String body = """
                {"email": "%s", "password": "correct horse battery"}
                """.formatted(email);
        assertThat(mvc.post().uri("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body))
                .hasStatus(201);
        MvcTestResult login =
                mvc.post().uri("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(body).exchange();
        assertThat(login).hasStatusOk();
        return new ApiClient(mvc, read(login, "$.token"));
    }

    public MvcTestResult get(String uri) {
        return send(HttpMethod.GET, uri, "");
    }

    public MvcTestResult post(String uri, String json) {
        return send(HttpMethod.POST, uri, json);
    }

    public int createExpense(String spentOn, String note, long amount, Integer categoryId) {
        MvcTestResult result = post("/api/expenses", """
                {"spentOn": "%s", "note": "%s", "amount": %d, "categoryId": %s}
                """.formatted(spentOn, note, amount, categoryId));
        assertThat(result).hasStatus(201);
        return read(result, "$.id");
    }

    private MvcTestResult send(HttpMethod method, String uri, String json) {
        return mvc.method(method).uri(uri)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json)
                .exchange();
    }

    private static <T> T read(MvcTestResult result, String path) {
        return JsonPath.read(new String(result.getResponse().getContentAsByteArray()), path);
    }
}
```

Và `ExpenseFlowTest.java`:

```java
// The whole app with a real PostgreSQL. Only the network between client and server is missing.
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class ExpenseFlowTest {

    @Autowired
    private MockMvcTester mvc;

    @Test
    void hidesTheRowsOfOnePersonFromEveryoneElse() {
        ApiClient lan = ApiClient.registerAndLogin(mvc, "owner@example.com");
        ApiClient minh = ApiClient.registerAndLogin(mvc, "stranger@example.com");
        int id = lan.createExpense("2026-10-20", "Pho bo", 45_000, null);

        assertThat(minh.get("/api/expenses/" + id)).hasStatus(404);
        assertThat(minh.get("/api/expenses")).bodyJson().extractingPath("$.totalItems").isEqualTo(0);

        assertThat(lan.get("/api/expenses/" + id)).hasStatusOk()
                .bodyJson().extractingPath("$.note").isEqualTo("Pho bo");
    }
}
```

`@SpringBootTest` tạo mọi bean như khi chạy app. `@AutoConfigureMockMvc` thêm `MockMvcTester`. Ở đây không có mock nào: token được ký và kiểm tra thật.

## Bên trong máy

Log lúc test chạy, đã rút gọn:

```text
Creating container for image: postgres:19
Container is started (JDBC URL: jdbc:postgresql://localhost:32771/test?loggerLevel=OFF)
Migrating schema "public" to version "1 - create expense"
```

1. Testcontainers bật PostgreSQL ở một cổng ngẫu nhiên, nên không đụng cổng 5432 của bạn.
2. `@ServiceConnection` đưa địa chỉ đó cho Spring.
3. Flyway chạy các file migration thật. Migration hỏng thì mọi test ở bài này đỏ.
4. Test chạy. Kết thúc, container bị xoá cùng dữ liệu.

Vì sao có `flush` và `clear`? Trong một transaction, JPA giữ các entity vừa lưu. Không xoá trí nhớ đó thì nhóm chi có sẵn trong bộ nhớ, và test không thấy được N+1.

`ExpenseFlowTest` không có `ROLLBACK`: mỗi request tự `COMMIT` như ngoài đời. Vì vậy mỗi test dùng một email riêng.

## Chỗ hay sai

**Docker chưa mở.** Tìm trong log câu `Could not find a valid Docker environment`. Mở Docker rồi chạy lại.

**Test dựa vào dữ liệu của test khác.** "Cả bảng có đúng 3 dòng" chỉ đúng khi chạy một mình. Hãy hỏi về dữ liệu do chính test đó tạo ra.

**Dùng H2 cho nhanh.** H2 là một database nhỏ chạy trong Java. Nó không hiểu SQL giống hệt PostgreSQL, nên xanh ở H2 chưa chắc chạy được trên server.

## Tự làm

1. Chạy `ExpenseRepositoryTest` cho xanh. Bỏ `@EntityGraph` ở hàm `search` rồi chạy lại. Test phải bắt được N+1: 2 câu, cộng 3 câu cho 3 nhóm. Trả `@EntityGraph` về.

```text
expected: 2L
 but was: 5L
```

2. Thêm hàm `delete` vào `ApiClient`, theo mẫu của `get`, với `HttpMethod.DELETE`. Trong `ExpenseFlowTest`, kiểm tra rằng Minh xoá khoản chi của Lan thì nhận 404, và Lan vẫn đọc được nó.
3. Chạy `./mvnw test`. Bạn đã đúng khi cuối log có `BUILD SUCCESS`, với `Failures: 0, Errors: 0`.

## Tự kiểm tra

::::deep[Đổi tên cột trong một migration mà quên sửa entity. Test nào đỏ?]
Hai test của bài này. `ddl-auto=validate` so entity với bảng thật lúc khởi động và từ chối chạy. Các test dùng mock vẫn xanh.
::::

::::deep[Vì sao không viết mọi test bằng `@SpringBootTest` với database thật?]
Chúng chậm hơn, và khi đỏ thì có nhiều nơi để tìm lỗi hơn. Luật tính toán để unit test lo. Test tích hợp giữ cho SQL và vài luồng quan trọng.
::::

::::deep[Vì sao viết `postgres:19` mà không viết `postgres:latest`?]
`latest` là bản mới nhất lúc tải về, nên một ngày nó thành bản 20 mà bạn không hay. Test phải dùng đúng phiên bản của server.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao dùng Testcontainers mà không dùng H2?]{level=junior}
**Vì em muốn test trên đúng loại và đúng phiên bản database của server.**

H2 khác PostgreSQL ở cú pháp, kiểu dữ liệu và cách khoá, nên có lỗi chỉ hiện ra trên server. Testcontainers bật PostgreSQL thật, chạy migration thật, rồi xoá. Đổi lại test chậm hơn và máy phải có Docker.
:::
