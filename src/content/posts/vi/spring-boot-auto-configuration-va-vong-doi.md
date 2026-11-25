---
title: "Spring Boot từ bên trong: auto-configuration, cấu hình, profile và vòng đời khởi động"
description: "Auto-configuration được tìm và bật thế nào, @Conditional và cơ chế lùi lại, tự viết auto-config có test, thứ tự ưu tiên cấu hình, @ConfigurationProperties, profile, các pha của SpringApplication.run, seed data và graceful shutdown trên Spring Boot 4."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

Thêm một dependency là app tự có Tomcat, DataSource hay security; bài này mở cơ chế đằng sau ra. Đọc xong bạn đọc được condition report, tự viết auto-config có test, biết giá trị cấu hình nào thắng và code chạy ở pha nào lúc khởi động. Nên đọc trước [REST API và cấu trúc dự án Spring Boot](/posts/thiet-ke-rest-api-spring-boot) và [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

:::summary
- Auto-config là class `@AutoConfiguration` liệt kê trong `META-INF/spring/...AutoConfiguration.imports`, **không** do component scan tìm.
- Mỗi auto-config có điều kiện (`@ConditionalOnClass`, `@ConditionalOnProperty`, `@ConditionalOnMissingBean`...); bạn tự khai báo bean là nó lùi lại.
- Vì sao bean có hay không: chạy `--debug` (condition evaluation report) hoặc xem `/actuator/conditions`.
- Ưu tiên: dòng lệnh > biến môi trường > file theo profile > `application.properties`; cùng chỗ thì `.properties` thắng `.yml`.
- Gom cấu hình vào `@ConfigurationProperties` (record, có kiểm tra) thay vì rải `@Value`: sai là chết lúc khởi động.
- Bẫy số 1: `@ConditionalOnMissingBean` trong `@Configuration` thường phụ thuộc thứ tự quét, có thể không lùi lại.

**Hình dung:** auto-configuration như nhân viên setup phòng họp: thấy máy chiếu (thư viện trên classpath) thì cắm sẵn dây, bạn tự mang dây (bean của bạn) thì họ để yên.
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

**Ý chính:** `@EnableAutoConfiguration` đọc danh sách class trong file `AutoConfiguration.imports` của mọi jar, rồi chỉ bật class thoả điều kiện.

Auto-config không nằm trong package của bạn nên `@ComponentScan` không thấy; Boot đọc file `.imports`, sắp thứ tự rồi đánh giá điều kiện từng class.

Auto-config chạy **sau** cấu hình của bạn, nên lúc nó hỏi "đã có `DataSource` chưa?", bean của bạn đã được đăng ký.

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

::::deep[@SpringBootApplication, Spring Boot 4 và DevTools]
| `@SpringBootApplication` gộp | Làm gì |
| --- | --- |
| `@SpringBootConfiguration` | Class này là nguồn cấu hình |
| `@ComponentScan` | Quét package này **và package con** tìm `@Component`, `@Service`... |
| `@EnableAutoConfiguration` | Nạp auto-configuration |

Đường dẫn đầy đủ: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, mỗi module Boot một file, mỗi dòng một class. Thứ tự giữa các auto-config đặt bằng `@AutoConfiguration(after = ...)`. Auto-config đi vào qua `DeferredImportSelector`, bộ chọn import chạy cuối.

Spring Boot 4 chia jar `spring-boot-autoconfigure` khổng lồ thành nhiều module nhỏ theo công nghệ. Ví dụ `DataSourceAutoConfiguration` giờ nằm ở `org.springframework.boot.jdbc.autoconfigure` trong jar `spring-boot-jdbc` (đã kiểm trong jar 4.0.3). Hệ quả thực tế:

- Code `exclude = DataSourceAutoConfiguration.class` viết cho Boot 3 phải đổi import khi lên Boot 4.
- Starter cũng đổi tên theo: `spring-boot-starter-web` thành `spring-boot-starter-webmvc`. Test cũng có starter riêng theo công nghệ: `spring-boot-starter-webmvc-test`, `spring-boot-starter-data-jpa-test`, `spring-boot-starter-security-oauth2-resource-server-test` (đúng như pom của lab).
- Lợi ích: classpath gọn hơn, ít auto-config phải đánh giá hơn, khởi động nhanh hơn.

Starter quyết định **thư viện nào có trên classpath**, auto-config quyết định **bean nào được tạo** từ đó.

**DevTools** (`spring-boot-devtools`, scope runtime, optional) tự restart khi class thay đổi. Nó dùng hai classloader: thư viện ở classloader cố định, code của bạn ở classloader được tạo lại, nên restart nhanh hơn khởi động từ đầu. DevTools tự tắt khi chạy bằng `java -jar`, không bao giờ cần ở production.
::::

## 2. Điều kiện và cơ chế lùi lại

**Ý chính:** auto-config là `@Configuration` có điều kiện; `@ConditionalOnMissingBean` chỉ tạo bean mặc định khi bạn chưa tạo.

| Điều kiện | Bật khi | Ví dụ trong Boot |
| --- | --- | --- |
| `@ConditionalOnClass` | class có trên classpath | có `DataSource` và driver JDBC thì cấu hình pool |
| `@ConditionalOnBean` / `@ConditionalOnMissingBean` | đã có / chưa có bean kiểu đó | tự khai báo `ObjectMapper` thì Boot không tạo |
| `@ConditionalOnProperty` | property có giá trị cụ thể | `spring.jpa.open-in-view` |

| Ghi đè mặc định (nhẹ → nặng) | Cách làm |
| --- | --- |
| 1. Đổi property (ưu tiên) | `server.port=9090`, `spring.jackson.time-zone=UTC` |
| 2. Khai báo bean cùng kiểu | Auto-config thấy bean của bạn và lùi lại |
| 3. Loại cả auto-config | `@SpringBootApplication(exclude = ...)` hoặc `spring.autoconfigure.exclude` |

Debug: `java -jar app.jar --debug` in condition evaluation report; có Actuator thì xem `/actuator/conditions`.

::::deep[Điều kiện khác và cách đọc condition report]
| Điều kiện | Bật khi | Ví dụ trong Boot |
| --- | --- | --- |
| `@ConditionalOnMissingClass` | class **không** có | |
| `@ConditionalOnWebApplication` | là app web (servlet/reactive) | cấu hình `DispatcherServlet` |
| `@ConditionalOnResource` | có file trên classpath | |

Bật report bằng `--debug` hoặc `debug=true`. Report gồm "Positive matches" (bật, vì sao) và "Negative matches" (không bật, thiếu gì): câu trả lời cho mọi câu hỏi "sao bean này lại có/không có".

`@ConditionalOnMissingBean` được đánh giá lúc đăng ký bean definition; với auto-config, Boot bảo đảm nó chạy sau cấu hình của bạn, còn `@Configuration` do component scan tìm thì không, nên điều kiện có thể được kiểm trước khi bean "đè" kịp đăng ký.
::::

:::pitfall[@ConditionalOnMissingBean trong @Configuration thường là phụ thuộc may rủi]{level=mid}
Thứ tự đăng ký không được bảo đảm: cả hai bean cùng tồn tại hoặc bean mặc định thắng.

Chỉ dùng `OnBean`/`OnMissingBean` trong class `@AutoConfiguration` đăng ký qua `.imports`.
:::

## 3. Lab: tự viết một auto-configuration

**Ý chính:** viết theo công thức của Boot (`.imports`, có điều kiện, biết lùi lại) và test bằng `ApplicationContextRunner` trong vài mili giây.

Đề: app HR cần một `AuditLogger` mặc định ghi ra SLF4J; tắt được bằng `hr.audit.enabled=false`, prefix đặt qua `hr.audit.prefix`, app tự khai báo `AuditLogger` thì bản mặc định biến mất.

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

Không cần `@SpringBootTest`; `ApplicationContextRunner` dựng context tí hon cho mỗi test:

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

Đã chạy (JDK 21, Spring Boot 4.0.3): ba test pass, cả class ~30 ms.

::::deep[Kết quả lab và senior làm thêm gì]
Ba test: bean mặc định nhận prefix, lùi lại khi có bean riêng, tắt bằng property. Toàn bộ lab `mvn test`: 29 test, 28 pass, 1 skip (test Testcontainers, máy không chạy được Docker).

- **Tách module**: auto-config thật nằm trong jar `hr-audit-spring-boot-autoconfigure` riêng, kèm một starter rỗng chỉ khai báo dependency. App chỉ cần thêm starter.
- **Không ép kiểu cụ thể**: `@ConditionalOnMissingBean(AuditLogger.class)` theo **interface**, để app thay bằng bất kỳ cài đặt nào.
- **`@ConditionalOnClass`** nếu cài đặt mặc định cần thư viện tuỳ chọn (ví dụ Kafka): không có thư viện thì auto-config im lặng, không làm vỡ app.
- **Metadata cho IDE**: thêm `spring-boot-configuration-processor` để IDE gợi ý `hr.audit.*` và hiện mô tả.
- **Thứ tự**: dùng `@AutoConfiguration(after = ...)` khi bean của bạn cần bean của auto-config khác.
::::

## 4. Cấu hình bên ngoài: giá trị nào thắng

**Ý chính:** mọi nguồn property gom vào một `Environment`, nguồn cao đè nguồn thấp; nắm thứ tự này là debug được 90% chuyện "config không ăn".

| Ưu tiên | Nguồn |
| --- | --- |
| 1 | Dòng lệnh: `--server.port=9090` |
| 2 | Biến môi trường: `SERVER_PORT=9090` |
| 3 | File theo profile: `application-prod.properties` (ngoài jar thắng trong jar) |
| 4 | File chung: `application.properties` / `application.yml` (ngoài jar thắng trong jar) |
| 5 | Mặc định trong code (`@DefaultValue`) |

**Relaxed binding:** `app.jwt.access-ttl`, `app.jwt.accessTtl` và `APP_JWT_ACCESSTTL` cùng trỏ một property.

:::pitfall[Cùng thư mục có cả application.properties và application.yml]{level=mid}
Lab để lại `application.yml` (TTL refresh 3 ngày) và `application.properties` (7 ngày); app nhận 7 ngày vì cùng vị trí thì `.properties` thắng. Không có lỗi, chỉ là giá trị "lạ".

Chọn một định dạng, xoá file kia; xem `/actuator/env` để biết property từ nguồn nào.
:::

::::deep[Twelve-factor, relaxed binding và /actuator/env]
- Cùng jar, khác biến môi trường cho dev, staging, prod: ý "cấu hình nằm ở môi trường" của [twelve-factor app](/posts/twelve-factor-app).
- Quy tắc tên biến môi trường: `.` thành `_`, bỏ `-`, viết hoa.
- `/actuator/env` lộ giá trị property: nhớ che secret.
::::

## 5. @ConfigurationProperties thay vì rải @Value

**Ý chính:** gom nhóm property vào record có kiểu và có kiểm tra; sai cấu hình là chết lúc khởi động thay vì lỗi lúc 2 giờ sáng.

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
| Kiểm tra | không | constructor record hoặc `@Validated` + Bean Validation |

`@Value` hợp cho giá trị lẻ; từ ba property cùng prefix trở lên thì gom vào class.

::::deep[Constructor record hay @Validated, và chi tiết khác]
| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| Gợi ý IDE | không | có (với configuration processor) |
| Relaxed binding | hạn chế | đầy đủ |

Lab vẫn dùng `@Value` cho danh sách origin CORS trong `SecurityConfig`.

:::tradeoff[Kiểm tra cấu hình trong constructor record hay bằng @Validated]{level=mid}
| Cách | Mạnh ở |
| --- | --- |
| Constructor record (cách của lab) | Không thêm thư viện, kiểm được luật phức tạp (khoá HS256 ≥ 256 bit sau khi giải Base64) |
| `@Validated` + `@NotBlank`, `@Min` | Gọn, thông báo thống nhất; cần `spring-boot-starter-validation` |

Cả hai cho **fail fast** lúc khởi động; lỗi để tới request đầu mới lộ là lỗi tới tay người dùng.
:::
::::

## 6. Profile

**Ý chính:** profile bật/tắt nhóm bean và file cấu hình theo môi trường; không dùng để chứa secret.

| Việc | Cách |
| --- | --- |
| Bật | `--spring.profiles.active=dev` hoặc `SPRING_PROFILES_ACTIVE=dev`; không bật gì là `default` |
| File theo profile | `application-dev.properties` nạp thêm, đè `application.properties` |
| Bean theo profile | `@Profile("dev")` trên `DevSeedData`: dữ liệu mẫu chỉ có ở dev |
| Profile group | `spring.profiles.group.prod=prod-db,prod-mq` |

:::pitfall[Secret production nằm trong application-prod.properties]{level=mid}
File này nằm trong Git và trong jar: ai đọc được là có mật khẩu DB. Đọc secret từ biến môi trường hoặc secret manager; file chỉ giữ `spring.datasource.password=${DB_PASSWORD}`.
:::

::::deep[Chạy profile dev và nơi để secret]
- Đã chạy với `--spring.profiles.active=dev`: log in `The following 1 profile is active: "dev"`, đăng nhập bằng tài khoản seed trả 200.
- Secret manager hay dùng: Vault, AWS Secrets Manager, Kubernetes Secret.
- Lab đọc `JWT_SECRET` từ môi trường; giá trị mặc định trong file chỉ dùng cho dev.
::::

## 7. Vòng đời khởi động

**Ý chính:** `SpringApplication.run` đi qua pha cố định; biết pha nào để đặt code đúng chỗ.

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

| Việc | Đặt ở |
| --- | --- |
| Khởi tạo một bean | Constructor hoặc `@PostConstruct`; đừng gọi service có transaction |
| Cần cả context (seed data, warm cache) | `ApplicationRunner` / `CommandLineRunner`: chạy **trước** `ApplicationReadyEvent`, ném exception là app không lên |
| Chạy nền sau khi sẵn sàng | Lắng nghe `ApplicationReadyEvent` |

**Graceful shutdown:** nhận SIGTERM thì ngừng nhận request mới, chờ request đang chạy trong `spring.lifecycle.timeout-per-shutdown-phase` (mặc định 30s) rồi mới huỷ bean; bật sẵn từ Spring Boot 3.4. Nên dừng app bằng `kill`, không phải `kill -9` ([lỗi thường gặp](/posts/loi-thuong-gap-spring-boot-va-cach-debug)).

::::deep[Ba cách seed dữ liệu và một hiểu lầm về Flyway]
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
Hay gặp câu Flyway chỉ viết được SQL/XML. Thực ra Flyway hỗ trợ **Java-based migration** (class kế thừa `BaseJavaMigration`), hợp khi cần logic như hash mật khẩu admin ban đầu. Về rollback: Liquibase có rollback khai báo sẵn; Flyway có `undo` nhưng ở bản trả phí. Thực tế nhiều team không rollback mà viết migration mới để sửa (roll forward).

Thêm một điểm hay bị bỏ qua: `data.sql` cộng `ddl-auto` mà không có `defer-datasource-initialization` sẽ lỗi "table not found", vì script chạy trước khi Hibernate tạo bảng.
:::
::::

## Ghi nhớ

- [ ] Auto-config nạp từ `.imports`, không do component scan, chạy sau bean của bạn.
- [ ] Ghi đè mặc định: property → bean cùng kiểu → `exclude`; debug bằng condition report.
- [ ] Thứ tự: dòng lệnh > biến môi trường > file profile > file chung; `.properties` thắng `.yml`.
- [ ] Từ ba property cùng prefix: `@ConfigurationProperties`, fail fast lúc khởi động.
- [ ] Secret đọc từ môi trường, không nằm trong file profile.
- [ ] Constructor cho bean, runner cho việc cần cả context, `ApplicationReadyEvent` cho việc nền; SIGTERM để graceful shutdown.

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
