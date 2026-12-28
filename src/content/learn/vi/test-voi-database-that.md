---
title: Test với database thật
goal: Chạy test trên PostgreSQL thật để bắt lỗi SQL, và thử cả app từ request tới từng dòng dữ liệu.
minutes: 50
---

Nhờ `@EntityGraph`, hàm `search` lấy một trang khoản chi kèm tên nhóm chỉ bằng 2 câu SQL. Tháng sau có người dọn code và xoá mất dòng đó. Trang có 3 nhóm giờ gửi 5 câu, app chậm dần, còn các test bạn đã viết thì vẫn xanh.

Mock chỉ trả lại kết quả bạn định trước, nên nó không biết câu SQL nào được gửi, cũng không biết cột nào vừa đổi tên. Muốn kiểm tra thì phải chạy SQL trên PostgreSQL. Test cho nhiều phần chạy cùng nhau như vậy gọi là test tích hợp (integration test).

## Bật PostgreSQL riêng cho test bằng Testcontainers

Database ở `compose.yaml` đang có dữ liệu của bạn, đừng cho test ghi vào đó. Testcontainers là thư viện Java điều khiển Docker: trước khi test chạy, nó bật một container PostgreSQL mới và trống, test xong thì xoá.

Thêm vào `pom.xml` ba thư viện, cái nào cũng có `<scope>test</scope>`:

- `spring-boot-starter-data-jpa-test`, nhóm `org.springframework.boot`, để test riêng phần database.
- `spring-boot-testcontainers`, cùng nhóm, để nối container với Spring.
- `testcontainers-postgresql`, nhóm `org.testcontainers`, để bật PostgreSQL.

Rồi tạo `TestcontainersConfiguration.java` trong `src/test/java/com/example/expenses`:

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

`PostgreSQLContainer` lấy từ `org.testcontainers.postgresql`. `@TestConfiguration` là `@Configuration` chỉ dùng cho những test có `@Import` nó. Nhờ `@ServiceConnection`, lúc khởi động Spring Boot lấy địa chỉ và mật khẩu từ container, rồi dùng chúng thay ba dòng `spring.datasource`.

Mở Docker trước khi chạy test. Nếu quên, log có câu `Could not find a valid Docker environment`. Khi mọi thứ chạy đúng, log rút gọn là:

```text
Creating container for image: postgres:19
Container is started (JDBC URL: jdbc:postgresql://localhost:32771/test?loggerLevel=OFF)
Migrating schema "public" to version "1 - create expense"
```

Cổng là số ngẫu nhiên nên không trùng với cổng 5432 của bạn. Dòng cuối là Flyway chạy các file migration thật, vì vậy migration hỏng thì mọi test ở bài này đều đỏ.

Trên mạng nhiều dự án dùng H2, một database nhỏ chạy ngay trong chương trình Java. H2 khởi động nhanh hơn, nhưng không hiểu SQL giống hệt PostgreSQL, nên test xanh với H2 chưa chắc chạy được trên server.

## Đếm số câu SQL trong @DataJpaTest để phát hiện N+1

Tạo `ExpenseRepositoryTest.java` cạnh `ExpenseServiceTest`:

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

`@DataJpaTest` chỉ tạo bean của phần database, bọc mỗi test trong một transaction rồi `ROLLBACK`. Hàm có `@BeforeEach` chạy trước mỗi test, ở đây là để ghi sẵn năm khoản chi. `TestEntityManager` ghi entity mà không qua repository đang được kiểm tra.

`Statistics` (`org.hibernate.stat`) là nơi Hibernate đếm số câu SQL đã chuẩn bị để gửi, và test yêu cầu con số đó bằng 2. Nếu lỗi N+1 quay lại, tức là mỗi nhóm chi lại tốn thêm một câu SQL, test sẽ đỏ.

Hai dòng `flush` và `clear` trông thừa nhưng phải có. Trong một transaction, JPA giữ các entity vừa lưu trong bộ nhớ. `flush` gửi các câu lệnh ghi còn chờ xuống database, `clear` xoá các entity khỏi bộ nhớ đó. Thiếu `clear` thì JPA lấy nhóm chi từ bộ nhớ, không gửi câu SQL nào, và test không phát hiện được N+1.

## Test cả app với @SpringBootTest và hai người dùng

Giờ tới cả app: Lan và Minh cùng đăng ký, đăng nhập, rồi Minh thử xem khoản chi của Lan. App cần `JWT_SECRET`, nên cho test một khoá riêng trong `src/test/resources/config/application.properties`:

```properties
# Added on top of src/main/resources/application.properties when tests run.
app.jwt.secret=only-for-tests-only-for-tests-only-for-tests
```

Nhớ đặt file trong thư mục `config`. Nếu đặt thẳng ở `src/test/resources`, file này che mất file cấu hình chính, vì trùng tên.

Tạo `ApiClient.java` cạnh `TestcontainersConfiguration`. Class này gọi API thay cho một người đã đăng nhập:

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

Nhờ nó, `ExpenseFlowTest.java` ngắn và chỉ còn các bước của tình huống cần kiểm tra:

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

`@SpringBootTest` tạo mọi bean như khi chạy app, `@AutoConfigureMockMvc` thêm `MockMvcTester`. Ở đây không còn mock nào, token được ký và kiểm tra thật.

Test này cũng không có `ROLLBACK`: mỗi request tự `COMMIT` như khi app chạy thật, dữ liệu nằm lại cho tới khi container bị xoá. Vì vậy mỗi test dùng email riêng, và chỉ kiểm tra dữ liệu do chính nó tạo ra. Một câu như "cả bảng có đúng 3 dòng" chỉ đúng khi test chạy một mình.

## Tự làm

1. Chạy `ExpenseRepositoryTest` cho xanh. Bỏ `@EntityGraph` ở hàm `search` rồi chạy lại. Lần này test đỏ vì có 5 câu SQL: 2 câu như cũ, cộng 3 câu cho 3 nhóm. Xong thì thêm lại `@EntityGraph`.

```text
expected: 2L
 but was: 5L
```

2. Thêm hàm `delete` vào `ApiClient`, theo mẫu của `get`, với `HttpMethod.DELETE`. Trong `ExpenseFlowTest`, kiểm tra rằng Minh xoá khoản chi của Lan thì nhận 404, và Lan vẫn đọc được nó.
3. Chạy `./mvnw test`. Bạn đã đúng khi cuối log có `BUILD SUCCESS`, với `Failures: 0, Errors: 0`.

## Tự kiểm tra

::::deep[Đổi tên cột trong một migration mà quên sửa entity. Test nào đỏ?]
Cả hai class test của bài này. `ddl-auto=validate` so entity với bảng thật lúc khởi động, thấy thiếu cột thì app không khởi động. Các test dùng mock vẫn xanh.
::::

::::deep[Vì sao không viết mọi test bằng `@SpringBootTest` với database thật?]
Chúng chậm hơn, và khi đỏ thì có nhiều nơi để tìm lỗi hơn. Các luật và phép tính nên kiểm tra bằng unit test. Test tích hợp dành cho câu SQL và vài luồng quan trọng.
::::

::::deep[Vì sao viết `postgres:19` mà không viết `postgres:latest`?]
`latest` là bản mới nhất lúc tải về, nên một ngày nó thành bản 20 mà bạn không biết. Test phải dùng đúng phiên bản của server.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao dùng Testcontainers mà không dùng H2?]{level=junior}
**Vì em muốn test trên đúng loại và đúng phiên bản database của server.**

H2 khác PostgreSQL ở cú pháp, kiểu dữ liệu và cách khoá, nên có lỗi chỉ hiện ra trên server. Testcontainers bật PostgreSQL thật, chạy migration thật, rồi xoá. Đổi lại test chậm hơn và máy phải có Docker.
:::
