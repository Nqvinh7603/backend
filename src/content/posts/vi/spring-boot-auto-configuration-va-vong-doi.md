---
title: "Spring Boot từ bên trong: auto-configuration, cấu hình, profile và vòng đời khởi động"
description: "Auto-configuration được tìm và bật thế nào, @Conditional và cơ chế lùi lại, tự viết một auto-config có test, thứ tự ưu tiên cấu hình, @ConfigurationProperties, profile, các pha của SpringApplication.run, seed data và graceful shutdown trên Spring Boot 4."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

Thêm một dependency là ứng dụng tự có Tomcat, DataSource hay security; bài này giải thích cơ chế đằng sau để bạn không còn coi Spring Boot là phép màu. Đọc xong, bạn đọc được condition report, tự viết được một auto-configuration có test, biết giá trị cấu hình nào thắng, và biết code của mình chạy ở pha nào lúc khởi động. Nên đọc trước phần giới thiệu Spring Boot trong bài [REST API và cấu trúc dự án Spring Boot](/posts/thiet-ke-rest-api-spring-boot) và bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

:::summary
- Auto-config là các class `@AutoConfiguration` liệt kê trong file `META-INF/spring/...AutoConfiguration.imports`, **không** được component scan tìm ra.
- Mỗi auto-config có điều kiện (`@ConditionalOnClass`, `@ConditionalOnProperty`, `@ConditionalOnMissingBean`...). Bạn tự khai báo bean là nó lùi lại.
- Muốn biết vì sao một bean có hay không: chạy `--debug` (condition evaluation report) hoặc `/actuator/conditions`.
- Thứ tự ưu tiên: tham số dòng lệnh > biến môi trường > file theo profile > `application.properties`. Cùng chỗ thì `.properties` thắng `.yml`.
- Gom cấu hình vào `@ConfigurationProperties` (record, có kiểm tra) thay vì rải `@Value`: sai là chết ngay lúc khởi động.
- Bẫy số 1: viết `@ConditionalOnMissingBean` trong class `@Configuration` thường; nó phụ thuộc thứ tự quét bean và có thể không lùi lại.

**Hình dung:** auto-configuration như nhân viên setup phòng họp: thấy có máy chiếu (thư viện trên classpath) thì cắm sẵn dây, nhưng nếu bạn đã tự mang dây (bean của bạn) thì họ để yên.
:::

::::sheet
### Auto-config được tìm ra thế nào
`@SpringBootApplication` gộp ba annotation. Auto-config **không** do component scan tìm ra: nó nằm trong file `AutoConfiguration.imports` của mọi jar và chạy **sau** cấu hình của bạn.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> B["Component scan: bean của bạn"]
  A --> C["Đọc AutoConfiguration.imports"]
  B --> E{"Điều kiện thoả?"}
  C --> E
  E -->|"có"| F["Đăng ký bean mặc định"]
  E -->|"không"| G["Bỏ qua"]
```

### Điều kiện và lùi lại
Mỗi auto-config gắn điều kiện; hay gặp nhất là **`@ConditionalOnMissingBean`**: bạn tự khai báo bean thì Boot lùi lại. Muốn biết vì sao: chạy `--debug` hoặc `/actuator/conditions`.

- Đổi property: `server.port=9090` (ưu tiên)
- Khai báo bean cùng kiểu
- Loại cả auto-config bằng `exclude`

### Tự viết một auto-config
Lab: `AuditLogger` mặc định, tắt được bằng property, biến mất khi app tự khai báo. Đăng ký qua `.imports`, test bằng **`ApplicationContextRunner`** khoảng 30 ms.

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit",
    name = "enabled", matchIfMissing = true)
public class AuditAutoConfiguration {
  @Bean
  @ConditionalOnMissingBean(AuditLogger.class)
  AuditLogger slf4jAuditLogger(AuditProperties p) {
    return new Slf4jAuditLogger(p.prefix());
  }
}
```

### Giá trị cấu hình nào thắng
Mọi nguồn property gom vào một `Environment`, nguồn cao đè nguồn thấp. Cùng một chỗ thì `.properties` thắng `.yml`.

| Thứ tự | Nguồn |
| --- | --- |
| 1 | Tham số dòng lệnh `--server.port` |
| 2 | Biến môi trường `SERVER_PORT` |
| 3 | `application-prod.properties` |
| 4 | `application.properties` |

### ConfigurationProperties và profile
Gom nhóm property vào một record có kiểu và có kiểm tra: sai là chết ngay lúc khởi động (**fail fast**). Profile bật/tắt nhóm bean và file theo môi trường.

| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| Phạm vi | Một giá trị | Cả nhóm |
| Kiểu | Cơ bản | `Duration`, `DataSize`, record |
| Kiểm tra | Không | Constructor hoặc `@Validated` |

### Vòng đời khởi động
`SpringApplication.run` đi qua pha cố định; biết pha nào để đặt code đúng chỗ. Runner ném exception là app không khởi động.

```mermaid
flowchart TD
  A["Chuẩn bị Environment, profile"] --> B["Tạo ApplicationContext"]
  B --> C["refresh: bean, auto-config, Tomcat"]
  C --> D["CommandLineRunner, ApplicationRunner"]
  D --> E["ApplicationReadyEvent: nhận traffic"]
```

### Ghi nhớ
- Starter quyết định thư viện; auto-config quyết định bean.
- Từ ba property cùng prefix trở lên: gom vào record.
- Graceful shutdown chờ request đang chạy, mặc định 30s.
- Boot 4 tách auto-config theo module, đổi import khi nâng cấp.
### Điểm phỏng vấn
- Auto-configuration hoạt động thế nào? → `.imports` + điều kiện, chạy sau bean của bạn.
- Property đặt mà nhận giá trị khác? → Xem thứ tự nguồn, `/actuator/env`.
- `CommandLineRunner` khác `@PostConstruct`? → Runner chạy khi cả context đã sẵn sàng.
### Lỗi thường gặp
- `@ConditionalOnMissingBean` trong `@Configuration` thường, phụ thuộc thứ tự quét.
- Để cả `application.properties` lẫn `application.yml` cùng thư mục.
- Secret production nằm trong `application-prod.properties` trong Git.
::::

## 1. Auto-configuration được tìm ra thế nào

**Ý chính:** `@SpringBootApplication` bật `@EnableAutoConfiguration`, annotation này đọc danh sách class trong các file `AutoConfiguration.imports` của mọi jar trên classpath, rồi chỉ bật những class thoả điều kiện.

`@SpringBootApplication` là ba annotation gộp lại:

- `@SpringBootConfiguration`: class này là nguồn cấu hình.
- `@ComponentScan`: quét package của class này **và các package con** để tìm `@Component`, `@Service`...
- `@EnableAutoConfiguration`: nạp auto-configuration.

Auto-config **không** nằm trong package của bạn nên component scan không thấy chúng. Mỗi module Spring Boot mang một file `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, mỗi dòng một tên class. Spring Boot đọc hết, sắp thứ tự (`@AutoConfiguration(after = ...)`), rồi đánh giá điều kiện từng class.

Điểm quan trọng: auto-config được xử lý **sau** cấu hình của bạn (nó là một `DeferredImportSelector`, tức bộ chọn import chạy cuối). Nhờ vậy, lúc auto-config hỏi "đã có bean `DataSource` chưa?", bean bạn tự khai báo đã được đăng ký.

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B[Component scan: bean của bạn]
  A --> C[Đọc AutoConfiguration.imports trong mọi jar]
  B --> D[Đăng ký bean definition của bạn]
  C --> E{Điều kiện thoả?}
  D --> E
  E -->|có| F[Đăng ký bean mặc định]
  E -->|không| G[Bỏ qua]
```

::::deep[Spring Boot 4: auto-config tách theo module]
Spring Boot 4 chia jar `spring-boot-autoconfigure` khổng lồ thành nhiều module nhỏ theo công nghệ. Ví dụ `DataSourceAutoConfiguration` giờ nằm ở `org.springframework.boot.jdbc.autoconfigure` trong jar `spring-boot-jdbc` (đã kiểm trong jar 4.0.3). Hệ quả thực tế:

- Code `exclude = DataSourceAutoConfiguration.class` viết cho Boot 3 phải đổi import khi lên Boot 4.
- Starter cũng đổi tên theo: `spring-boot-starter-web` thành `spring-boot-starter-webmvc`. Test cũng có starter riêng theo công nghệ: `spring-boot-starter-webmvc-test`, `spring-boot-starter-data-jpa-test`, `spring-boot-starter-security-oauth2-resource-server-test` (đúng như pom của lab).
- Lợi ích: classpath gọn hơn, ít auto-config phải đánh giá hơn, khởi động nhanh hơn.

Starter, BOM và cách Maven giải quyết version thuộc chủ đề [Maven và cấu trúc dự án Spring Boot](/posts/maven-va-cau-truc-du-an-spring-boot); bài này chỉ cần nhớ: starter quyết định **thư viện nào có trên classpath**, auto-config quyết định **bean nào được tạo** từ đó.

**DevTools** (`spring-boot-devtools`, scope runtime, optional) tự restart ứng dụng khi class thay đổi. Nó dùng hai classloader: thư viện nằm ở classloader cố định, code của bạn ở classloader được tạo lại, nên restart nhanh hơn khởi động lạnh. DevTools tự tắt khi chạy bằng `java -jar`, không bao giờ cần ở production.
::::

## 2. Điều kiện và cơ chế lùi lại

**Ý chính:** mỗi auto-config là một class `@Configuration` có gắn điều kiện. Điều kiện hay gặp nhất là `@ConditionalOnMissingBean`: chỉ tạo bean mặc định khi bạn chưa tự tạo.

| Điều kiện | Bật khi | Ví dụ trong Boot |
| --- | --- | --- |
| `@ConditionalOnClass` | một class có trên classpath | có `DataSource` và driver JDBC thì cấu hình pool |
| `@ConditionalOnMissingClass` | class **không** có | |
| `@ConditionalOnBean` / `@ConditionalOnMissingBean` | đã có / chưa có bean kiểu đó | bạn tự khai báo `ObjectMapper` thì Boot không tạo nữa |
| `@ConditionalOnProperty` | property có giá trị cụ thể | `spring.jpa.open-in-view` |
| `@ConditionalOnWebApplication` | là ứng dụng web (servlet/reactive) | cấu hình `DispatcherServlet` |
| `@ConditionalOnResource` | có file trên classpath | |

Ba cách "ghi đè" một mặc định, từ nhẹ đến nặng:

1. **Đổi property**: `server.port=9090`, `spring.jackson.time-zone=UTC`. Ưu tiên cách này.
2. **Khai báo bean cùng kiểu**: auto-config thấy bean của bạn và lùi lại.
3. **Loại bỏ cả auto-config**: `@SpringBootApplication(exclude = ...)` hoặc property `spring.autoconfigure.exclude`.

**Đọc condition report.** Chạy `java -jar app.jar --debug` (hoặc `debug=true`). Log in ra *condition evaluation report* gồm "Positive matches" (bật, vì sao) và "Negative matches" (không bật, thiếu gì). Có Actuator thì xem `/actuator/conditions`. Đây là câu trả lời cho mọi câu hỏi "sao bean này lại có/không có".

:::pitfall[@ConditionalOnMissingBean trong @Configuration thường là phụ thuộc may rủi]{level=mid}
`@ConditionalOnMissingBean` được đánh giá **lúc đăng ký bean definition**, theo thứ tự các class được xử lý. Trong auto-config, Boot đảm bảo auto-config chạy sau cấu hình của bạn. Trong một class `@Configuration` thường do component scan tìm ra, thứ tự đó không được bảo đảm: điều kiện có thể được kiểm trước khi bean "đè" kịp đăng ký, nên cả hai bean cùng tồn tại hoặc bean mặc định thắng.

Quy tắc: điều kiện kiểu `OnBean`/`OnMissingBean` chỉ dùng trong class `@AutoConfiguration` đăng ký qua file `.imports`.
:::

## 3. Lab: tự viết một auto-configuration

**Ý chính:** tự viết auto-config theo đúng công thức của Boot (đăng ký qua `.imports`, có điều kiện, biết lùi lại) và test nó bằng `ApplicationContextRunner` trong vài mili giây.

Đề bài: ứng dụng HR cần ghi audit log (ai làm gì với cái gì). Cung cấp sẵn một `AuditLogger` mặc định ghi ra SLF4J, nhưng:

- tắt được bằng `hr.audit.enabled=false`;
- prefix cấu hình được bằng `hr.audit.prefix`;
- ứng dụng tự khai báo `AuditLogger` riêng thì bản mặc định phải biến mất.

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean(AuditLogger.class)
    AuditLogger slf4jAuditLogger(AuditProperties props) {
        return new Slf4jAuditLogger(props.prefix());
    }
}

@ConfigurationProperties(prefix = "hr.audit")
public record AuditProperties(@DefaultValue("true") boolean enabled,
                              @DefaultValue("[audit]") String prefix) {}
```

Đăng ký trong `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`:

```text
dev.lab.hr.audit.AuditAutoConfiguration
```

Test không cần `@SpringBootTest`. `ApplicationContextRunner` dựng một context tí hon cho mỗi test:

```java
private final ApplicationContextRunner runner = new ApplicationContextRunner()
        .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class));

@Test
void backsOffWhenTheAppDefinesItsOwnBean() {
    runner.withUserConfiguration(CustomLogger.class).run(ctx -> {
        assertThat(ctx).hasSingleBean(AuditLogger.class);
        assertThat(ctx).doesNotHaveBean(Slf4jAuditLogger.class);
    });
}

@Test
void canBeSwitchedOffByProperty() {
    runner.withPropertyValues("hr.audit.enabled=false")
          .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditLogger.class));
}
```

Đã chạy: JDK 21, Spring Boot 4.0.3, ba test (bean mặc định nhận prefix, lùi lại khi có bean riêng, tắt bằng property) đều pass, cả class chạy ~30 ms. Toàn bộ lab `mvn test`: 29 test, 28 pass, 1 skip (test Testcontainers, máy không chạy được Docker).

::::deep[Senior sẽ làm thêm gì với auto-config này]
- **Tách module**: auto-config thật nằm trong một jar `hr-audit-spring-boot-autoconfigure` riêng, kèm một starter rỗng chỉ khai báo dependency. Ứng dụng chỉ cần thêm starter.
- **Không ép kiểu cụ thể**: `@ConditionalOnMissingBean(AuditLogger.class)` theo **interface**, để ứng dụng thay bằng bất kỳ cài đặt nào.
- **`@ConditionalOnClass`** nếu cài đặt mặc định cần một thư viện tuỳ chọn (ví dụ Kafka): không có thư viện thì auto-config im lặng, không làm vỡ ứng dụng.
- **Metadata cho IDE**: thêm `spring-boot-configuration-processor` để IDE gợi ý `hr.audit.*` và hiện mô tả.
- **Thứ tự**: dùng `@AutoConfiguration(after = ...)` khi bean của bạn cần bean của auto-config khác.
::::

## 4. Cấu hình bên ngoài: giá trị nào thắng

**Ý chính:** Spring Boot gom property từ nhiều nguồn vào một `Environment`. Nguồn ưu tiên cao đè nguồn thấp; nhớ thứ tự này là đủ debug 90% chuyện "sao config không ăn".

Thứ tự từ cao xuống thấp (rút gọn):

1. Tham số dòng lệnh: `--server.port=9090`.
2. Biến môi trường của hệ điều hành: `SERVER_PORT=9090`.
3. File theo profile: `application-prod.properties` (ngoài jar thắng trong jar).
4. File chung: `application.properties` / `application.yml` (ngoài jar thắng trong jar).
5. Giá trị mặc định trong code (`@DefaultValue`).

Đây chính là ý "cấu hình nằm ở môi trường" của [twelve-factor app](/posts/twelve-factor-app): cùng một jar, khác biến môi trường cho dev, staging, prod.

**Relaxed binding** (ánh xạ tên lỏng): `app.jwt.access-ttl`, `app.jwt.accessTtl` và biến môi trường `APP_JWT_ACCESSTTL` cùng trỏ vào một property. Với biến môi trường: thay `.` bằng `_`, bỏ `-`, viết hoa.

:::pitfall[Cùng thư mục có cả application.properties và application.yml]{level=mid}
Lab gặp đúng chuyện này: lần chạy trước để lại cả `application.yml` (TTL refresh 3 ngày) và `application.properties` (7 ngày). Ứng dụng nhận 7 ngày, vì khi cùng vị trí, `.properties` **được ưu tiên hơn** `.yml`. Không có lỗi nào được báo, chỉ là giá trị "lạ".

Chọn một định dạng cho cả dự án và xoá file còn lại. Khi nghi ngờ, xem `/actuator/env` (nhớ che secret) để biết property đến từ nguồn nào.
:::

## 5. @ConfigurationProperties thay vì rải @Value

**Ý chính:** gom một nhóm property vào một record có kiểu và có kiểm tra. Sai cấu hình thì ứng dụng chết ngay lúc khởi động với thông báo rõ, thay vì lỗi lúc 2 giờ sáng.

Lab đọc cấu hình JWT bằng một record:

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, String issuer, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank()) throw new IllegalStateException("app.jwt.secret is required");
    }
}
```

```properties
app.jwt.secret=${JWT_SECRET:...dev-only...}
app.jwt.access-ttl=15m
app.jwt.refresh-ttl=7d
```

| | `@Value("${...}")` | `@ConfigurationProperties` |
| --- | --- | --- |
| Phạm vi | một giá trị | cả nhóm, có cấu trúc |
| Kiểu | chuyển kiểu cơ bản | `Duration` (`15m`), `DataSize` (`5MB`), list, map, record lồng |
| Kiểm tra | không | constructor của record hoặc `@Validated` + Bean Validation |
| Gợi ý trong IDE | không | có (với configuration processor) |
| Relaxed binding | hạn chế | đầy đủ |

`@Value` vẫn hợp cho một giá trị lẻ, ví dụ danh sách origin CORS trong `SecurityConfig` của lab. Từ ba property cùng prefix trở lên, gom vào properties class.

:::tradeoff[Kiểm tra cấu hình trong constructor record hay bằng @Validated]{level=mid}
- **Constructor record** (cách của lab): không cần thêm thư viện, kiểm được ràng buộc phức tạp (khoá HS256 phải ≥ 256 bit sau khi giải Base64).
- **`@Validated` + `@NotBlank`, `@Min`**: khai báo gọn, thông báo lỗi thống nhất, cần `spring-boot-starter-validation`.

Cả hai đều cho kết quả quan trọng nhất: **fail fast** (chết sớm) lúc khởi động. Lỗi mà để đến request đầu tiên mới lộ là lỗi đến tay người dùng.
:::

## 6. Profile

**Ý chính:** profile là nhãn bật/tắt cả nhóm bean và nhóm file cấu hình. Dùng nó cho khác biệt giữa môi trường, không dùng để chứa secret.

- **Bật**: `--spring.profiles.active=dev` hoặc biến `SPRING_PROFILES_ACTIVE=dev`. Không bật gì thì profile `default`.
- **File theo profile**: `application-dev.properties` được nạp thêm và đè `application.properties`.
- **Bean theo profile**: lab gắn `@Profile("dev")` lên `DevSeedData`, nên dữ liệu mẫu chỉ được tạo khi chạy dev. Đã chạy: với `--spring.profiles.active=dev`, log in `The following 1 profile is active: "dev"` và đăng nhập bằng tài khoản seed trả 200.
- **Profile group**: `spring.profiles.group.prod=prod-db,prod-mq` để bật một tên là kéo theo cả nhóm.

:::pitfall[Secret production nằm trong application-prod.properties]{level=mid}
Profile giúp tách cấu hình, nhưng file `application-prod.properties` vẫn nằm trong Git và trong jar. Ai đọc được repo hay jar là có mật khẩu DB.

Secret đọc từ biến môi trường hoặc secret manager (Vault, AWS Secrets Manager, Kubernetes Secret), file chỉ chứa placeholder: `spring.datasource.password=${DB_PASSWORD}`. Lab làm vậy với `JWT_SECRET`; giá trị mặc định trong file chỉ dùng cho dev.
:::

## 7. Vòng đời khởi động

**Ý chính:** `SpringApplication.run` đi qua các pha cố định: chuẩn bị Environment, tạo context, refresh (tạo bean, khởi động web server), chạy runner, rồi mới báo sẵn sàng. Biết pha nào giúp đặt code đúng chỗ.

```mermaid
flowchart TB
  A["ApplicationStartingEvent"] --> B["Chuẩn bị Environment: đọc mọi nguồn property, xác định profile"]
  B --> C["Tạo ApplicationContext"]
  C --> D["refresh(): đăng ký bean definition, chạy auto-config, tạo singleton, khởi động Tomcat"]
  D --> E["ApplicationStartedEvent"]
  E --> F["CommandLineRunner / ApplicationRunner"]
  F --> G["ApplicationReadyEvent: readiness = ACCEPTING_TRAFFIC"]
  D -.lỗi.-> H["ApplicationFailedEvent + APPLICATION FAILED TO START"]
```

Đặt code ở đâu:

- **Khởi tạo một bean**: constructor hoặc `@PostConstruct`. Đừng gọi service khác có transaction ở đây.
- **Việc cần cả context đã sẵn sàng** (seed data, warm cache): `ApplicationRunner` hoặc `CommandLineRunner`. Runner chạy **trước** `ApplicationReadyEvent`; runner ném exception là ứng dụng không khởi động.
- **Việc chạy nền sau khi sẵn sàng**: lắng nghe `ApplicationReadyEvent`.

**Graceful shutdown** (tắt êm): khi nhận SIGTERM, web server ngừng nhận request mới, chờ request đang chạy xong trong `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s), rồi mới huỷ bean. Từ Spring Boot 3.4 tính năng này bật sẵn. Đó là lý do nên dừng ứng dụng bằng `kill` (SIGTERM), không phải `kill -9` (xem bài [lỗi thường gặp](/posts/loi-thuong-gap-spring-boot-va-cach-debug)).

::::deep[Ba cách seed dữ liệu và đính chính của tài liệu]
| Cách | Hợp với | Lưu ý |
| --- | --- | --- |
| `data.sql` | dữ liệu dev nhỏ, cố định | Với DB nhúng chạy mặc định; DB khác cần `spring.sql.init.mode=always`. Chạy **trước** Hibernate tạo bảng, trừ khi đặt `spring.jpa.defer-datasource-initialization=true`. Chạy mỗi lần khởi động: dùng `INSERT ... ON CONFLICT`/`INSERT IGNORE` để không trùng |
| `ApplicationRunner` + `@Profile("dev")` | dữ liệu dev có logic (hash mật khẩu, kiểm đã có chưa) | Cách lab dùng, idempotent bằng `if (users.count() > 0) return;` |
| Flyway / Liquibase | dữ liệu **bắt buộc** ở mọi môi trường (quyền gốc, tài khoản admin ban đầu) | Có version, chạy đúng một lần, ghi lịch sử trong bảng riêng |

Code seed của lab:

```java
@Component
@Profile("dev")
public class DevSeedData implements ApplicationRunner {
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.count() > 0) return;                       // đã seed rồi
        Permission read = permissions.save(new Permission("GET_USER", "/api/v1/users/{id}", "GET", "USER"));
        Role admin = new Role("ADMIN");
        admin.getPermissions().add(read);
        roles.save(admin);
        User u = new User("Admin", "admin@example.dev", encoder.encode("change-me-123"), User.Gender.OTHER);
        u.getRoles().add(admin);
        users.save(u);
    }
}
```

:::pitfall[Flyway "không dùng được Java code" và "chỉ Liquibase rollback được"]{level=mid}
Tài liệu khoá học nói Flyway chỉ viết SQL/XML. Thực ra Flyway hỗ trợ **Java-based migration** (class kế thừa `BaseJavaMigration`), hợp khi cần logic như hash mật khẩu admin ban đầu. Về rollback: Liquibase có rollback khai báo sẵn; Flyway có `undo` nhưng ở bản trả phí. Thực tế nhiều team không rollback mà viết migration mới để sửa (roll forward).

Thêm một điểm tài liệu bỏ qua: `data.sql` cộng `ddl-auto` mà không có `defer-datasource-initialization` sẽ lỗi "table not found", vì script chạy trước khi Hibernate tạo bảng.
:::
::::

## Ghi nhớ

- Giải thích được vì sao auto-config không bị component scan tìm ra, và nó được nạp từ đâu.
- Biết ba cách ghi đè một mặc định của Boot và đọc được condition report.
- Nói được thứ tự ưu tiên cấu hình, và chuyện gì xảy ra khi có cả `.properties` lẫn `.yml`.
- Biết khi nào dùng `@ConfigurationProperties` thay cho `@Value`, và vì sao fail fast quan trọng.
- Đặt đúng code vào constructor, runner hay `ApplicationReadyEvent`, và giải thích graceful shutdown.

## Câu hỏi phỏng vấn

### Junior

:::interview[@SpringBootApplication gồm những gì?]{level=junior}
**Ba annotation: `@SpringBootConfiguration`, `@ComponentScan` (quét package hiện tại và package con) và `@EnableAutoConfiguration`.**

Vì component scan bắt đầu từ package của class chính, class đó nên nằm ở package gốc. Bean nằm ngoài cây package đó sẽ không được tìm thấy.
:::

:::interview[Muốn đổi port hoặc tắt một auto-configuration thì làm thế nào?]{level=junior}
**Đổi property (`server.port=9090`) là cách nhẹ nhất; tắt hẳn thì dùng `exclude` trên `@SpringBootApplication` hoặc `spring.autoconfigure.exclude`.**

Cách ở giữa là tự khai báo bean cùng kiểu, auto-config sẽ lùi lại nhờ `@ConditionalOnMissingBean`.
:::

:::interview[Starter và auto-configuration khác nhau thế nào?]{level=junior}
**Starter chỉ là một POM gom dependency có phiên bản khớp nhau; auto-configuration là code tạo bean mặc định khi điều kiện thoả. Starter mang nguyên liệu, auto-config nấu.**

- `spring-boot-starter-web` hầu như không có code: nó kéo `spring-webmvc`, Jackson, Tomcat nhúng, logging. Bean `DispatcherServlet` được tạo bởi `DispatcherServletAutoConfiguration` nằm trong `spring-boot-autoconfigure` (Boot 4 tách theo module).
- Phiên bản do BOM của Boot quản lý (`spring-boot-dependencies`), nên bạn khai dependency không cần `<version>`.
- Quy ước tên: starter chính thức `spring-boot-starter-*`; starter bên thứ ba `xxx-spring-boot-starter`, không được dùng tiền tố `spring-boot`.
- Thêm starter "cho chắc" là kéo thêm auto-config: thêm `data-jpa` mà chưa có DataSource là app không khởi động. Xem `mvn dependency:tree` và condition report trước khi thêm.
:::

:::interview[Muốn chạy Jetty thay Tomcat, hoặc chạy ứng dụng không có web server, thì làm thế nào?]{level=junior}
**Đổi server: exclude `spring-boot-starter-tomcat` khỏi starter web rồi thêm `spring-boot-starter-jetty`. Không cần web: không thêm starter web, hoặc đặt `spring.main.web-application-type=none`.**

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
  <exclusions>
    <exclusion>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-tomcat</artifactId>
    </exclusion>
  </exclusions>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jetty</artifactId>
</dependency>
```

- Auto-config nhận ra server nào có trên classpath (`@ConditionalOnClass`) và tạo đúng `WebServerFactory`. Có cả hai thì Tomcat thắng, nên phải exclude.
- Ứng dụng không web (batch, consumer Kafka, CLI) vẫn có đủ DI, cấu hình, Actuator qua JMX. `CommandLineRunner` chỉ cần nếu bạn muốn chạy code sau khởi động, không bắt buộc.
:::

### Mid

:::interview[Auto-configuration hoạt động thế nào?]{level=mid}
**Boot đọc danh sách class `@AutoConfiguration` từ các file `AutoConfiguration.imports` trên classpath, xử lý chúng sau cấu hình của bạn, và chỉ bật class nào thoả điều kiện `@Conditional...`.**

Điều kiện hay gặp: có class trên classpath, có/không có bean, property có giá trị. Debug bằng `--debug` để xem condition evaluation report, hoặc `/actuator/conditions`.
:::

:::interview[Một property đặt trong application.properties nhưng ứng dụng lại nhận giá trị khác. Bạn kiểm tra gì?]{level=mid}
**Kiểm các nguồn ưu tiên cao hơn: tham số dòng lệnh, biến môi trường, file theo profile đang bật, file ngoài jar, và file `.properties`/`.yml` trùng chỗ.**

Xem profile đang bật trong log khởi động và nguồn của property ở `/actuator/env`. Nhớ relaxed binding: biến `APP_JWT_SECRET` đè `app.jwt.secret`.
:::

:::interview[@Value và @ConfigurationProperties khác nhau thế nào, chọn cái nào?]{level=mid}
**`@Value` đọc từng giá trị lẻ; `@ConfigurationProperties` bind cả nhóm vào một kiểu có cấu trúc, có kiểm tra và gợi ý IDE.**

Từ vài property cùng prefix trở lên thì dùng `@ConfigurationProperties` (record), thêm kiểm tra để ứng dụng chết ngay lúc khởi động khi thiếu hay sai cấu hình.
:::

:::interview[CommandLineRunner chạy lúc nào, khác @PostConstruct ra sao?]{level=mid}
**Runner chạy sau khi context đã refresh xong và web server đã khởi động, trước `ApplicationReadyEvent`; `@PostConstruct` chạy ngay khi một bean vừa được tạo.**

Trong `@PostConstruct`, bean khác có thể chưa sẵn sàng và proxy transaction có thể chưa áp vào chính bean đó, nên việc như seed dữ liệu đặt ở runner.
:::

### Senior

:::interview[Bạn viết một thư viện nội bộ cho nhiều service dùng chung. Đóng gói nó thành auto-configuration thế nào?]{level=senior}
**Một module auto-configure chứa class `@AutoConfiguration` đăng ký qua file `.imports`, có điều kiện và `@ConditionalOnMissingBean` theo interface, cộng một starter chỉ để kéo dependency.**

- Property có prefix riêng, bind bằng `@ConfigurationProperties`, kèm configuration processor.
- `@ConditionalOnClass` cho phần phụ thuộc thư viện tuỳ chọn.
- Test bằng `ApplicationContextRunner`: bật mặc định, lùi lại khi có bean riêng, tắt bằng property, thiếu thư viện.
:::

:::interview[Graceful shutdown hoạt động thế nào và cần gì để deploy không rớt request?]{level=senior}
**Nhận SIGTERM thì ngừng nhận request mới, chờ request đang chạy xong trong timeout của phase, rồi mới huỷ bean; từ Boot 3.4 bật sẵn.**

Để không rớt request khi rolling deploy cần thêm: readiness probe chuyển sang từ chối trước khi tắt, load balancer kịp gỡ instance, timeout shutdown lớn hơn request dài nhất, và dừng bằng SIGTERM chứ không phải SIGKILL.
:::

:::interview[Thêm DataSource thứ hai thì JPA auto-config ngừng chạy. Vì sao và xử lý thế nào?]{level=senior}
**JPA auto-config cần đúng một ứng viên DataSource (`@ConditionalOnSingleCandidate(DataSource.class)`); có hai bean mà không bean nào `@Primary` thì nó lùi lại, và `EntityManagerFactory`, `transactionManager`, repository đều không được tạo.**

- Cách nhỏ nhất: đánh `@Primary` cho DataSource chính. Auto-config chạy cho nó; DataSource phụ dùng cho `JdbcTemplate` riêng hoặc job đọc báo cáo.
- Hai DB cùng dùng JPA: tự khai báo hai bộ `LocalContainerEntityManagerFactoryBean` + `JpaTransactionManager`, mỗi bộ một `@EnableJpaRepositories(basePackages=..., entityManagerFactoryRef=..., transactionManagerRef=...)`. Khi đó auto-config JPA lùi hẳn và bạn chịu trách nhiệm cấu hình Hibernate.
- `@Transactional` không ghi rõ `transactionManager` thì dùng manager mặc định; ghi vào DB phụ trong transaction của DB chính là **hai** transaction riêng, không atomic với nhau.
- Đọc/ghi tách (replica): thường dùng `AbstractRoutingDataSource` (một DataSource định tuyến theo `readOnly`) bọc trong `LazyConnectionDataSourceProxy`, nên JPA vẫn chỉ thấy một DataSource.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| auto-configuration | /ˌɔː.t̬oʊ kənˌfɪɡ.jəˈreɪ.ʃən/ | cấu hình tự động | "Auto-configuration only kicks in when its conditions match." |
| classpath | /ˈklæs.pæθ/ | đường dẫn lớp | "Adding the driver to the classpath is what triggers the DataSource setup." |
| back off | /bæk ɔːf/ | lùi lại, nhường | "The auto-configuration backs off as soon as I define my own bean." |
| condition evaluation report | /kənˈdɪʃ.ən ɪˌvæl.juˈeɪ.ʃən rɪˈpɔːrt/ | báo cáo đánh giá điều kiện | "I ran the app with --debug and read the condition evaluation report." |
| externalized configuration | /ɪkˈstɝː.nə.laɪzd/ | cấu hình đặt bên ngoài code | "Externalized configuration lets the same jar run in every environment." |
| precedence | /ˈpres.ə.dəns/ | thứ tự ưu tiên | "Environment variables take precedence over application.properties." |
| relaxed binding | /rɪˈlækst ˈbaɪn.dɪŋ/ | ánh xạ tên lỏng | "Thanks to relaxed binding, APP_JWT_SECRET maps to app.jwt.secret." |
| fail fast | /feɪl fæst/ | chết sớm khi sai | "A missing secret should fail fast at startup, not at the first request." |
| profile | /ˈproʊ.faɪl/ | hồ sơ cấu hình theo môi trường | "Seed data only runs under the dev profile." |
| graceful shutdown | /ˈɡreɪs.fəl ˈʃʌt.daʊn/ | tắt êm | "Graceful shutdown lets in-flight requests finish before the context closes." |

---

Ghi chép dựa trên tài liệu khoá học của Hỏi Dân IT, viết lại và bổ sung theo cách hiểu của mình.
