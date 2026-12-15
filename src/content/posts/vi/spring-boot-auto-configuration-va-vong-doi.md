---
title: "Spring Boot từ bên trong: auto-configuration, cấu hình, profile và lifecycle khởi động"
description: "Auto-configuration được tìm và bật thế nào, @Conditional và cơ chế lùi lại, tự viết auto-config có test, thứ tự ưu tiên cấu hình, @ConfigurationProperties, profile, các pha của SpringApplication.run, seed data và graceful shutdown trên Spring Boot 4."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

Thêm một dependency là app tự có Tomcat, DataSource hay security; bài này mở cơ chế đằng sau ra. Đọc xong bạn đọc được condition report, tự viết auto-config có test, biết giá trị cấu hình nào thắng và code chạy ở pha nào lúc khởi động. Nên đọc trước [REST API và cấu trúc dự án Spring Boot](/posts/thiet-ke-rest-api-spring-boot) và [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

:::summary
```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: bean của bạn"]
  A --> C["Đọc AutoConfiguration.imports"]
  B --> E{"Điều kiện thoả?"}
  C --> E
  E -- "có" --> F["Bean mặc định"]
  E -- "đã có bean của bạn" --> G["Lùi lại"]
```

- **Auto-config** là class `@AutoConfiguration` liệt kê trong file `AutoConfiguration.imports`, **không** do component scan tìm.
- Mỗi auto-config có điều kiện (`@ConditionalOnClass`, `@ConditionalOnMissingBean`); bạn tự khai báo bean là nó lùi lại.
- Vì sao bean có hay không: chạy `--debug` hoặc xem `/actuator/conditions`.
- Ưu tiên: dòng lệnh > biến môi trường > file theo profile > `application.properties`.
- Gom cấu hình vào `@ConfigurationProperties` có kiểm tra: sai là chết lúc khởi động.

**Đọc tiếp nếu:** bạn từng hỏi "bean này ở đâu ra" hoặc "sao config không ăn".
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

### Lifecycle khởi động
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

## 1. Vấn đề

Team khai báo `ObjectMapper` riêng trong một class `@Configuration` có `@ConditionalOnMissingBean`. Trên máy dev chạy đúng, lên staging thì JSON trả giờ sai múi. Thứ tự quét đổi, `ObjectMapper` trong một `@Configuration` khác (thư viện dùng chung) được đăng ký trước, bean của team bị bỏ qua, **không có lỗi nào**.

## 2. Ý chính

Boot đọc danh sách auto-config trong mọi jar, chạy chúng **sau** cấu hình của bạn, và chỉ bật class thoả điều kiện. Vì chạy sau, lúc auto-config hỏi "đã có `DataSource` chưa?", bean của bạn đã đăng ký xong.

| Điều kiện | Bật khi | Ví dụ |
| --- | --- | --- |
| `@ConditionalOnClass` | class có trên classpath | có driver JDBC thì cấu hình pool |
| `@ConditionalOnMissingBean` | chưa có bean kiểu đó | tự khai báo `ObjectMapper` thì Boot không tạo |
| `@ConditionalOnProperty` | property có giá trị cụ thể | `spring.jpa.open-in-view` |

### 2.1 Override mặc định bằng cách nào?

| Cách (nhẹ → nặng) | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đổi property | Boot có sẵn property (`server.port`, `spring.jackson.time-zone`) | |
| Khai báo bean cùng kiểu | cần cấu hình mà property không có | trong `@Configuration` thường kèm `@ConditionalOnMissingBean` |
| `exclude` cả auto-config | muốn bỏ hẳn tính năng | chỉ cần đổi một giá trị |

Boot 4 chia auto-config thành module theo công nghệ: `DataSourceAutoConfiguration` nằm ở package `org.springframework.boot.jdbc.autoconfigure`. Code `exclude` viết cho Boot 3 phải đổi import.

### 2.2 Giá trị nào thắng?

| Ưu tiên | Nguồn |
| --- | --- |
| 1 | dòng lệnh: `--server.port=9090` |
| 2 | biến môi trường: `SERVER_PORT=9090` |
| 3 | file theo profile: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (cùng chỗ thì `.properties` thắng) |

- **Relaxed binding**: `app.jwt.access-ttl` và `APP_JWT_ACCESSTTL` là một property.
- **Profile** bật nhóm bean và file theo môi trường. Không chứa secret: file nằm trong Git và jar.
- **Lifecycle**: `ApplicationRunner` chạy khi context đã xong, ném exception là app không lên. Việc nền chạy sau `ApplicationReadyEvent`.

## 3. Trong Java

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank())
            throw new IllegalStateException("app.jwt.secret is required");
    }
}
// application.properties
// app.jwt.secret=${JWT_SECRET}
// app.jwt.access-ttl=15m      -> Duration.ofMinutes(15)
// app.jwt.refresh-ttl=7d      -> Duration.ofDays(7)
// thiếu JWT_SECRET -> app không khởi động, lỗi nêu rõ tên property
```

`@Value` hợp cho giá trị lẻ; từ ba property cùng prefix trở lên thì gom vào record. Ngôn ngữ khác: Go dùng struct + `envconfig`; Node.js dùng schema `zod` kiểm `process.env` lúc khởi động.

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

Đăng ký tên class trong `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`. Test bằng `ApplicationContextRunner`: dựng context tí hon, mỗi test vài mili giây, không cần `@SpringBootTest`. Kiểm ba ca: bean mặc định có, lùi lại khi app có bean riêng, tắt bằng property.
::::

## 4. Làm việc với AI

**Giao cho AI:** gom `@Value` thành `@ConfigurationProperties`, viết test `ApplicationContextRunner` cho auto-config.

**Tự kiểm trong code AI viết:**

- [ ] `@ConditionalOnMissingBean` chỉ nằm trong class `@AutoConfiguration` đăng ký qua `.imports`.
- [ ] Không có secret thật trong `application-*.properties`; chỉ có `${DB_PASSWORD}`.
- [ ] Cùng thư mục không có cả `application.properties` lẫn `application.yml`.
- [ ] Cấu hình bắt buộc được kiểm lúc khởi động, không đợi request đầu.

## 5. Bài tập

### Bài 1: Config "không ăn"

TTL refresh token đặt `3d` trong `application.yml` nhưng app dùng 7 ngày. Staging còn có biến `APP_JWT_REFRESHTTL`. AI đề xuất "đổi sang `@Value` cho chắc". Bạn tìm nguyên nhân thế nào?

::::deep[Lời giải Bài 1]
`@Value` không đổi thứ tự ưu tiên, nên đề xuất không sửa gì. Mở `/actuator/env/app.jwt.refresh-ttl` (có xác thực): nó cho biết giá trị đang dùng đến từ nguồn nào.

Hai nghi phạm: biến môi trường `APP_JWT_REFRESHTTL` (ưu tiên cao hơn mọi file), hoặc một `application.properties` cùng thư mục ghi `7d` (`.properties` thắng `.yml`). Sửa bằng cách giữ một định dạng file và xoá biến thừa.
::::

### Bài 2: Chọn chỗ đặt `ObjectMapper`

Cần JSON ghi giờ theo múi UTC. AI đưa ba cách: (A) class `@Configuration` có `@Bean @ConditionalOnMissingBean ObjectMapper`; (B) property `spring.jackson.time-zone=UTC`; (C) `exclude` auto-config Jackson rồi tự cấu hình hết. Chọn cách nào?

::::deep[Lời giải Bài 2]
Chọn **B**: property là cách nhẹ nhất, Boot vẫn cấu hình phần còn lại (kiểu ngày giờ `java.time`, cấu hình cho Spring MVC). Cần tuỳ biến sâu hơn thì khai báo bean customizer mà auto-config Jackson nhận, vẫn không thay cả mapper.

(A) phụ thuộc thứ tự quét, chính là sự cố ở mục 1. (C) mất mọi mặc định tốt, phải tự bảo trì.
::::

## Tóm tắt

- Auto-config nạp từ `.imports`, chạy sau bean của bạn, lùi lại khi bạn đã có bean.
- Override: property → bean cùng kiểu → `exclude`; debug bằng condition report.
- Dòng lệnh > biến môi trường > file profile > file chung.
- Cấu hình nhóm vào `@ConfigurationProperties`, fail fast lúc khởi động.
- Secret đọc từ môi trường, không nằm trong file profile.

Đọc thêm: [Twelve-factor app](/posts/twelve-factor-app).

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
