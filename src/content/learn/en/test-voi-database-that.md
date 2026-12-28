---
title: Testing with a real database
goal: Run tests on a real PostgreSQL to catch SQL mistakes, and try the whole app from the request down to the rows.
minutes: 50
---

Thanks to `@EntityGraph`, `search` loads a page of expenses with their category names in just 2 SQL statements. Next month somebody tidies up the code and deletes that line. A page with 3 categories now sends 5, the app gets slower, and the tests you have written are all still green.

A mock only gives back what you told it, so it has no idea which SQL is sent or which column has just been renamed. To find out, you have to give the SQL to PostgreSQL. A test that runs several parts together like this is called an integration test.

## A PostgreSQL to throw away

The database in `compose.yaml` holds your own data, so keep the tests out of it. Testcontainers is a Java library that knows how to call Docker: before the tests run it starts a brand-new PostgreSQL, and afterwards it removes it.

Add three libraries to `pom.xml`, each with `<scope>test</scope>`:

- `spring-boot-starter-data-jpa-test`, group `org.springframework.boot`, to test the database layer alone.
- `spring-boot-testcontainers`, same group, to connect a container to Spring.
- `testcontainers-postgresql`, group `org.testcontainers`, to start PostgreSQL.

Then create `TestcontainersConfiguration.java` in `src/test/java/com/example/expenses`:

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

`PostgreSQLContainer` comes from `org.testcontainers.postgresql`. `@TestConfiguration` is a `@Configuration` used only by the tests that ask for it. Because of `@ServiceConnection`, Spring Boot asks the container for its address and password at startup and uses them instead of the three `spring.datasource` lines.

Open Docker before you run the tests. If you forget, the log says `Could not find a valid Docker environment`. When all is well, the log, shortened, looks like this:

```text
Creating container for image: postgres:19
Container is started (JDBC URL: jdbc:postgresql://localhost:32771/test?loggerLevel=OFF)
Migrating schema "public" to version "1 - create expense"
```

The port is a random number, so it stays out of the way of your port 5432. The last line is Flyway running your real migration files, which means that a broken migration turns every test in this lesson red.

Many projects you find online use H2, a small database that runs inside Java, because it is faster. It is. But it does not understand SQL exactly as PostgreSQL does, so green there does not mean it works on the server.

## Let the machine count the queries

Create `ExpenseRepositoryTest.java` next to `ExpenseServiceTest`:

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

`@DataJpaTest` creates only the beans of the database layer, wraps each test in a transaction and then does a `ROLLBACK`. The method with `@BeforeEach` runs before every test, here to write five expenses. `TestEntityManager` writes entities without going through the repository you are testing.

`Statistics` (`org.hibernate.stat`) is where Hibernate counts the SQL statements it prepares for sending, and the test demands that the number is 2. If the N+1 ever comes back, somebody will say so.

The lines `flush` and `clear` look unnecessary, but they have to stay. Within one transaction, JPA keeps the entities it has just saved. Without clearing that memory, the categories are already there and the test cannot see an N+1.

## Lan and Minh share the app

Now the whole app: two people register and log in, and one of them tries to look at the other's data. The app needs `JWT_SECRET`, so give the tests a key of their own in `src/test/resources/config/application.properties`:

```properties
# Added on top of src/main/resources/application.properties when tests run.
app.jwt.secret=only-for-tests-only-for-tests-only-for-tests
```

Mind the `config` folder. Placed directly in `src/test/resources`, this file would hide the main settings file, because it has the same name.

Create `ApiClient.java` next to `TestcontainersConfiguration`. It plays one signed-in person:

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

With it, `ExpenseFlowTest.java` reads like a story:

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

`@SpringBootTest` creates every bean, as when the app runs, and `@AutoConfigureMockMvc` adds the `MockMvcTester`. There are no mocks left here: tokens are really signed and really checked.

There is no `ROLLBACK` either. Every request commits by itself, as in real life, and the rows stay until the container is removed. That is why each test uses its own email and asks only about data it created. A claim like "the whole table has exactly 3 rows" holds only when the test runs alone.

## Your turn

1. Run `ExpenseRepositoryTest` until it is green. Remove `@EntityGraph` from `search` and run again. This time a test catches it: 2 queries, plus 3 for the 3 categories. Put `@EntityGraph` back.

```text
expected: 2L
 but was: 5L
```

2. Add a `delete` method to `ApiClient`, modelled on `get`, with `HttpMethod.DELETE`. In `ExpenseFlowTest`, check that Minh gets a 404 when deleting Lan's expense, and that Lan can still read it.
3. Run `./mvnw test`. You are done when the log ends with `BUILD SUCCESS` and says `Failures: 0, Errors: 0`.

## Check yourself

::::deep[A migration renames a column and you forget to change the entity. Which tests go red?]
Both test classes from this lesson. `ddl-auto=validate` compares the entities with the real tables at startup and refuses to start. The tests that use mocks stay green.
::::

::::deep[Why not write every test with `@SpringBootTest` and a real database?]
They are slower, and when one fails there are more places to look. Leave rules and calculations to unit tests. Keep integration tests for SQL and a few important flows.
::::

::::deep[Why `postgres:19` and not `postgres:latest`?]
`latest` is whatever is newest when you download it, so one day it becomes version 20 without you noticing. The tests should run on the version your server uses.
::::

## When an interviewer asks

:::interview[Why use Testcontainers instead of H2?]{level=junior}
**Because I want to test on the same kind and the same version of database as the server.**

H2 differs from PostgreSQL in syntax, data types and locking, so some bugs only show up on the server. Testcontainers starts a real PostgreSQL, runs the real migrations, then removes it. The price is that tests are slower and the machine needs Docker.
:::
