# Versions used by the lessons (checked 27/12/2026)

One place for the versions and API names the lessons in `src/content/learn` teach. Check again every quarter, or when a
new Spring Boot minor or Java LTS ships, then run `node scripts/learn/check.mjs`.

| Thing | Teach | Source |
| --- | --- | --- |
| Java | 25 (LTS, updates until at least 2030). 27 is the newest release, not an LTS | https://www.oracle.com/java/technologies/java-se-support-roadmap.html |
| JDK build | Eclipse Temurin 25 | https://adoptium.net/support/ |
| First programs | `void main()`, `IO.println`, `IO.readln`; a file without a class imports `java.base` by itself (JEP 512, final in 25) | https://openjdk.org/jeps/512 |
| IDE | IntelliJ IDEA: one product since 2025.3, the free core is enough. VS Code: Extension Pack for Java | https://blog.jetbrains.com/idea/2025/12/intellij-idea-unified-release/ |
| Maven | 3.10 through the wrapper `./mvnw`. Maven 4 is not GA | https://maven.apache.org/download.cgi |
| Spring Boot | 4.2 (4.2.1): Framework 7.1, Security 7.2, Hibernate 7.4, Jackson 3, JUnit 6.1, Mockito 5, Testcontainers 2.0, Flyway 12. Never override these | https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1 |
| start.spring.io | Default Java is 17: tell the reader to pick 25 | https://start.spring.io |
| PostgreSQL | 19, image `postgres:19`. Volume at `/var/lib/postgresql`, not `/data` | https://www.postgresql.org/support/versioning/ |
| Docker | Compose file without `version:`, command `docker compose` | https://docs.docker.com/reference/compose-file/version-and-name/ |
| Java images | build `eclipse-temurin:25-jdk-noble`, run `eclipse-temurin:25-jre-noble` | https://hub.docker.com/_/eclipse-temurin |
| Layered jar | `java -Djarmode=tools -jar app.jar extract --layers` | https://docs.spring.io/spring-boot/reference/packaging/container-images/dockerfiles.html |
| Git | `git switch`, `git restore`; branch `main`; log in with `gh auth login` | https://git-scm.com |
| Server | Ubuntu Server 26.04 LTS, Caddy 2.11 | https://ubuntu.com/about/release-cycle |
| GitHub Actions | `actions/checkout@v7`, `actions/setup-java@v6`, `docker/build-push-action@v7` | https://github.com/actions |

## Names that changed

| Old, do not teach | Now |
| --- | --- |
| `spring-boot-starter-web` | `spring-boot-starter-webmvc` (tests: `spring-boot-starter-webmvc-test`; every technology has its own `-test` starter) |
| `flyway-core` alone | `spring-boot-starter-flyway` + `flyway-database-postgresql` |
| `spring-boot-starter-oauth2-resource-server` | `spring-boot-starter-security-oauth2-resource-server` |
| `com.fasterxml.jackson.databind` | `tools.jackson.databind` (annotations stay in `com.fasterxml.jackson.annotation`) |
| `@MockBean`, `@SpyBean` | `@MockitoBean`, `@MockitoSpyBean` |
| MockMvc set up by `@SpringBootTest` alone | add `@AutoConfigureMockMvc`; prefer `MockMvcTester` |
| `RestTemplate` | `RestClient`, or an interface with `@HttpExchange` |
| `WebSecurityConfigurerAdapter`, `and()`, `authorizeRequests` | `SecurityFilterChain` bean, lambdas, `authorizeHttpRequests` |
| `org.testcontainers:postgresql` | `testcontainers-postgresql`, class `org.testcontainers.postgresql.PostgreSQLContainer` |
| `STR."…"` string templates | removed from Java; use `+` or `"…".formatted(x)` |
| `git checkout` for everything | `git switch`, `git restore` |
| GitHub password on the command line | `gh auth login` |

Still preview, do not teach: structured concurrency, primitive patterns.
