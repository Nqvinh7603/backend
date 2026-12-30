---
title: "Spring Boot từ bên trong: auto-configuration, cấu hình, profile và lifecycle khởi động"
description: "Bean này ở đâu ra, sao cấu hình đặt rồi mà app dùng giá trị khác, sao thiếu secret mà app vẫn lên? Bài lần theo từng câu trên Spring Boot 4: auto-configuration và @ConditionalOnMissingBean, thứ tự ưu tiên cấu hình, @ConfigurationProperties, và chỗ đặt code lúc khởi động."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

:::summary
Spring Boot đọc một danh sách cấu hình có sẵn trong các jar, chạy sau code của bạn, và lùi lại khi bạn đã tự khai báo bean. Muốn biết vì sao một bean có hay không có thì chạy app với `--debug`. Muốn biết một giá trị cấu hình từ đâu ra thì xem `/actuator/env`. Cấu hình bắt buộc nên kiểm ngay lúc khởi động, và dòng `${JWT_SECRET}` thường không làm được việc đó như bạn tưởng.
:::

::::sheet
### Auto-configuration nạp từ AutoConfiguration.imports
`@SpringBootApplication` quét bean của bạn trước, rồi Boot mới đọc auto-configuration trong file `AutoConfiguration.imports` của các jar.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> B["Component scan: bean của bạn"]
  A --> C["Đọc AutoConfiguration.imports"]
  B --> E{"Điều kiện thoả?"}
  C --> E
  E -->|"có"| F["Đăng ký bean mặc định"]
  E -->|"không"| G["Bỏ qua"]
```

### @ConditionalOnMissingBean nhường cho bean bạn khai báo
Với điều kiện **`@ConditionalOnMissingBean`**, Boot không tạo bean mặc định nếu bạn đã khai báo bean cùng kiểu. Chạy `--debug` hoặc mở `/actuator/conditions` để xem lý do.

- Nên thử đổi property trước, như `server.port=9090`.
- Khai báo bean cùng kiểu để thay bean của Boot.
- Dùng `exclude` để bỏ cả một auto-configuration.

### Tự viết một auto-configuration
Ví dụ này tạo `AuditLogger` mặc định, tắt được bằng property. Đăng ký class trong file `.imports` rồi test bằng `ApplicationContextRunner`.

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

### Thứ tự ưu tiên cấu hình trong Spring Boot
Spring gom mọi nguồn property vào một `Environment`, nguồn ưu tiên cao đè nguồn thấp. Trong cùng một thư mục, `.properties` thắng `.yml`.

| Thứ tự | Nguồn |
| --- | --- |
| 1 | Tham số dòng lệnh `--server.port` |
| 2 | Biến môi trường `SERVER_PORT` |
| 3 | `application-prod.properties` |
| 4 | `application.properties` |

### @ConfigurationProperties và profile
Gom các property cùng nhóm vào một record và kiểm tra giá trị, để cấu hình sai thì app dừng ngay lúc khởi động (**fail fast**). Profile chọn bean và file cấu hình theo môi trường.

| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| Phạm vi | Một giá trị | Cả nhóm |
| Kiểu | Cơ bản | `Duration`, `DataSize`, record |
| Kiểm tra | Không | Constructor hoặc `@Validated` |

### Các pha khởi động của SpringApplication.run
Bạn cần biết code của mình chạy ở pha nào. Runner ném exception thì app không khởi động được.

```mermaid
flowchart TD
  A["Chuẩn bị Environment, profile"] --> B["Tạo ApplicationContext"]
  B --> C["refresh: bean, auto-config, Tomcat"]
  C --> D["CommandLineRunner, ApplicationRunner"]
  D --> E["ApplicationReadyEvent: nhận traffic"]
```

### Ghi nhớ
- Starter quyết định app có thư viện nào, auto-configuration quyết định có bean nào.
- Từ ba property cùng prefix trở lên thì gom vào một record.
- Graceful shutdown chờ request đang chạy, mặc định tối đa 30 giây.
- Boot 4 tách auto-configuration theo module nên phải đổi import khi nâng cấp.
### Điểm phỏng vấn
- Auto-configuration hoạt động thế nào? → Boot đọc file `.imports`, xét điều kiện và chạy sau bean của bạn.
- Đặt property mà app nhận giá trị khác? → Xem thứ tự ưu tiên và mở `/actuator/env`.
- `CommandLineRunner` khác `@PostConstruct` thế nào? → Runner chạy khi cả context đã sẵn sàng, `@PostConstruct` chạy khi một bean vừa tạo xong.
### Lỗi thường gặp
- Đặt `@ConditionalOnMissingBean` trong `@Configuration` thường, kết quả phụ thuộc thứ tự quét.
- Để cả `application.properties` lẫn `application.yml` cùng thư mục.
- Để secret production trong `application-prod.properties` rồi commit lên Git.
::::

JSON trên máy dev trả giờ đúng, lên staging thì lệch múi dù cùng một bản code. Team có tự khai báo `JsonMapper` (lớp Boot 4 dùng thay cho `ObjectMapper`) trong một class `@Configuration`, gắn thêm `@ConditionalOnMissingBean`. Một thư viện dùng chung cũng làm y như vậy và được đọc trước, nên Spring bỏ qua bean của team mà không báo lỗi.

## Auto-configuration chạy sau bean bạn khai báo

**Boot chỉ xét `@ConditionalOnMissingBean` sau khi đã đọc hết bean của app. Trong class `@Configuration` thường, kết quả tuỳ class nào được quét trước.**

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: bean của bạn"]
  A --> C["Đọc AutoConfiguration.imports"]
  B --> E{"Điều kiện thoả?"}
  C --> E
  E -- "có" --> F["Bean mặc định"]
  E -- "đã có bean của bạn" --> G["Lùi lại"]
```

Quét xong bean của bạn, Boot mới đọc file `AutoConfiguration.imports` trong mọi jar. File đó liệt kê các class `@AutoConfiguration`, mỗi class kèm điều kiện để được bật:

- `@ConditionalOnClass`: có thư viện trên classpath thì bật. Nhờ nó, thêm driver JDBC là có connection pool.
- `@ConditionalOnMissingBean`: chưa có bean kiểu này thì tạo.

Trong app, muốn có bean nào thì khai báo thẳng bean đó. Thư viện dùng chung muốn cho app ghi đè thì viết thành một auto-configuration:

::::deep[Tự viết một auto-configuration]
```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean(AuditLogger.class)
    AuditLogger auditLogger(AuditProperties p) { return new Slf4jAuditLogger(p.prefix()); }
}
```

Ghi tên đầy đủ của class vào `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`. Để test thì dùng `ApplicationContextRunner`: nó dựng một context nhỏ, mỗi lần vài mili giây, không cần `@SpringBootTest`. Ba ca nên có là app không khai gì thì có bean mặc định, app có bean riêng thì bean mặc định biến mất, và `hr.audit.enabled=false` thì không có bean nào.
::::

Muốn biết một bean ở đâu ra, chạy app với `--debug` hoặc xem `/actuator/conditions`. Báo cáo ghi từng auto-config được bật hay bị bỏ qua và vì điều kiện nào.

## Đổi cấu hình mặc định của Spring Boot bằng property

**Muốn đổi một mặc định thì tìm property trước. Không có property thì mới khai báo bean cùng kiểu để thay.**

| Muốn | Cách làm |
| --- | --- |
| Đổi một giá trị | Property, như `server.port`, `spring.jackson.time-zone` |
| Thay bean của Boot | Khai báo bean cùng kiểu |
| Bỏ hẳn một tính năng | `exclude` auto-config |

Nâng từ Boot 3 lên 4 cần để ý hai chỗ:

- Import trong `exclude` phải đổi: `DataSourceAutoConfiguration` giờ nằm trong `org.springframework.boot.jdbc.autoconfigure`.
- Bean kiểu `ObjectMapper` không còn thay được bean của Boot. Boot vẫn tạo `JsonMapper` riêng, nên cấu hình của bạn không tới được JSON trả về.

## Thứ tự ưu tiên các nguồn cấu hình Spring Boot

**Một property đặt ở nhiều nơi thì nơi ưu tiên cao hơn thắng. Biến môi trường thắng file cấu hình.**

| Ưu tiên | Nguồn |
| --- | --- |
| 1 | dòng lệnh: `--server.port=9090` |
| 2 | biến môi trường: `SERVER_PORT=9090` |
| 3 | file theo profile: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (cùng chỗ thì `.properties` thắng) |

Tên biến môi trường khớp với property khá thoáng (relaxed binding): `APP_JWT_ACCESSTTL` chính là `app.jwt.access-ttl`. Biến này còn trên server thì sửa file bao nhiêu lần cũng không có tác dụng.

Mở `/actuator/env/app.jwt.access-ttl` để xem giá trị tới từ nguồn nào. Giá trị mặc định bị che, tên nguồn vẫn hiện. Boot không mở sẵn endpoint này ra web, khi mở nhớ bắt đăng nhập.

## Kiểm tra secret bắt buộc với @ConfigurationProperties

**Gom property cùng prefix vào một record và kiểm trong constructor, để cấu hình sai thì app dừng ngay lúc khởi động.**

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank())
            throw new IllegalStateException("app.jwt.secret is required");
    }
}
// application.properties
// app.jwt.secret=${JWT_SECRET:}   dấu ":" để thiếu biến thì ra chuỗi rỗng
// app.jwt.access-ttl=15m      -> Duration.ofMinutes(15)
// app.jwt.refresh-ttl=7d      -> Duration.ofDays(7)
// thiếu JWT_SECRET -> app không khởi động: "app.jwt.secret is required"
```

| Cách viết | Khi thiếu biến `JWT_SECRET` |
| --- | --- |
| `${JWT_SECRET:}` | Giá trị rỗng, constructor chặn lại |
| `${JWT_SECRET}` | Thử trên Boot 4.2.1: app vẫn lên, `secret` là chuỗi chữ `${JWT_SECRET}` mà ai đọc repo cũng biết |

Nên gom khi có từ ba property cùng prefix. Đừng để secret thật trong `application-prod.properties`, vì file đó nằm trong Git và trong cả jar.

## Đặt code khởi động trong @PostConstruct hay ApplicationRunner

**Việc cần cả context sẵn sàng thì đặt trong `ApplicationRunner`. Việc nền thì đợi `ApplicationReadyEvent`.**

| Chỗ đặt | Chạy khi | Lưu ý |
| --- | --- | --- |
| `@PostConstruct` | Bean đó vừa tạo xong | Các bean khác có thể chưa có |
| `ApplicationRunner` | Cả context đã sẵn sàng | Hợp để nạp dữ liệu mẫu. Ném exception thì app không lên, nên đừng gọi API ngoài hay chập chờn |
| `ApplicationReadyEvent` | App đã nhận được request | Hợp với việc nền |

Lúc tắt, Boot chờ các request đang chạy xong, mặc định tối đa 30 giây.

Đọc thêm: [IoC và Dependency Injection](https://steelreed.com/posts/ioc-va-dependency-injection/) và [Twelve-factor app](https://steelreed.com/posts/twelve-factor-app/) về lý do để cấu hình ngoài code.

## Bài tập

### Bài 1: TTL trong application.yml không có tác dụng

Bạn đặt TTL của refresh token là `3d` trong `application.yml` nhưng app vẫn dùng 7 ngày. Staging còn có biến `APP_JWT_REFRESHTTL`. AI đề xuất "đổi sang `@Value` cho chắc". Bạn tìm nguyên nhân thế nào?

::::deep[Lời giải Bài 1]
`@Value` đọc từ cùng những nguồn đó, theo cùng thứ tự, nên đổi sang nó chẳng sửa được gì. Mở `/actuator/env/app.jwt.refresh-ttl` để xem giá trị đang dùng tới từ đâu.

Có hai nguyên nhân có thể xảy ra. Một là biến môi trường `APP_JWT_REFRESHTTL`, nó thắng mọi file. Hai là một file `application.properties` cùng thư mục ghi `7d`, vì `.properties` thắng `.yml`. Xoá biến thừa, và chỉ giữ một định dạng file trong dự án.
::::

### Bài 2: Trả giờ UTC trong JSON với Spring Boot

JSON phải ghi giờ theo UTC. AI đưa ba cách: (A) class `@Configuration` có `@Bean @ConditionalOnMissingBean ObjectMapper`; (B) property `spring.jackson.time-zone=UTC`; (C) `exclude` auto-config của Jackson rồi tự cấu hình hết. Bạn chọn cách nào?

::::deep[Lời giải Bài 2]
Chọn B. Một dòng property, `OffsetDateTime` lúc `08:00+07:00` được ghi thành `01:00Z`, phần còn lại Boot vẫn lo. Riêng `LocalDateTime` thì không đổi, vì kiểu này không mang múi giờ nào để mà chuyển. API trả `LocalDateTime` thì phải đổi kiểu dữ liệu, chỉnh cấu hình không giải quyết được.

Cần tuỳ biến sâu hơn thì khai báo một bean `JsonMapperBuilderCustomizer`, vẫn giữ được mặc định của Boot. Cách A vướng thứ tự quét như ở đầu bài, và trên Boot 4 một bean `ObjectMapper` cũng không thay được `JsonMapper`. Cách C bỏ hết cấu hình mặc định và bạn phải tự bảo trì phần thay thế.
::::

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
