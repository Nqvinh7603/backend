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

JSON trên máy dev trả giờ đúng. Lên staging, cùng một bản code, giờ lệch múi. Team có tự khai báo một `JsonMapper` (lớp Boot 4 dùng thay cho `ObjectMapper`) với đúng múi giờ, đặt trong một class `@Configuration`, còn cẩn thận gắn thêm `@ConditionalOnMissingBean`. Log không có lỗi nào, chỉ là bean của họ không có mặt.

Trong một thư viện dùng chung có một class khác cũng khai báo `JsonMapper`, cũng gắn `@ConditionalOnMissingBean`. Lần này nó được đọc trước. Tới lượt bean của team, Spring thấy đã có `JsonMapper` rồi nên bỏ qua. Cùng annotation đó, Boot dùng thì luôn đúng, còn team dùng thì kết quả tuỳ class nào được đọc trước. Khác nhau ở thời điểm: Boot chỉ xét điều kiện sau khi đã đọc hết bean của app.

## Auto-configuration chạy sau bean bạn khai báo

Khi app khởi động, component scan đi tìm bean của bạn trước. Xong xuôi, Boot mới đọc file `AutoConfiguration.imports` trong mọi jar. File đó liệt kê các class `@AutoConfiguration`, mỗi class kèm điều kiện để được bật.

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: bean của bạn"]
  A --> C["Đọc AutoConfiguration.imports"]
  B --> E{"Điều kiện thoả?"}
  C --> E
  E -- "có" --> F["Bean mặc định"]
  E -- "đã có bean của bạn" --> G["Lùi lại"]
```

Điều kiện hay gặp nhất là `@ConditionalOnClass`, có thư viện trên classpath thì bật. Thêm driver JDBC mà tự nhiên có connection pool là nhờ nó. Còn `@ConditionalOnMissingBean` hỏi "đã có bean kiểu này chưa?". Boot hỏi câu đó khi mọi bean của bạn đã đăng ký xong, nên câu trả lời luôn chắc chắn. Hai class `@Configuration` bình thường hỏi nhau thì câu trả lời tuỳ class nào được quét trước.

Vì vậy chỉ dùng `@ConditionalOnMissingBean` trong class `@AutoConfiguration` có đăng ký qua file `.imports`. Trong app, muốn có bean nào thì khai báo thẳng bean đó. Thư viện dùng chung của công ty mà muốn cho app ghi đè thì viết nó thành một auto-configuration:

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

Lần sau gặp câu "bean này ở đâu ra", chạy app với `--debug`. Boot in ra condition evaluation report, ghi từng auto-config được bật hay bị bỏ qua và vì điều kiện nào. App đang chạy thì xem `/actuator/conditions`.

## Đổi cấu hình mặc định của Spring Boot bằng property

Muốn đổi một mặc định của Boot thì tìm property trước, vì Boot có sẵn cho hầu hết những thứ hay đổi: `server.port`, `spring.jackson.time-zone`. Không có property thì mới khai báo bean cùng kiểu để thay bean của Boot. Còn `exclude` cả một auto-config là để bỏ hẳn tính năng, đừng dùng nó chỉ để đổi một giá trị.

Nâng từ Boot 3 lên 4 thì code `exclude` cũ phải đổi import, vì auto-config đã chia theo từng công nghệ: `DataSourceAutoConfiguration` giờ nằm trong `org.springframework.boot.jdbc.autoconfigure`. Chỗ khó thấy hơn là Boot 4 dùng `JsonMapper`: bạn khai báo một bean kiểu `ObjectMapper` như trước thì Boot không lùi lại nữa, nó vẫn tạo `JsonMapper` của nó, app có hai bean và cấu hình của bạn không tới được JSON trả về.

## Thứ tự ưu tiên các nguồn cấu hình Spring Boot

Có khi bạn đặt một giá trị mà app lại dùng giá trị khác. Lý do là property tới từ nhiều nơi, nơi ưu tiên cao hơn thì thắng. Bốn nguồn hay gặp, từ cao xuống thấp:

| Ưu tiên | Nguồn |
| --- | --- |
| 1 | dòng lệnh: `--server.port=9090` |
| 2 | biến môi trường: `SERVER_PORT=9090` |
| 3 | file theo profile: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (cùng chỗ thì `.properties` thắng) |

Dòng số 2 gây nhiều vụ khó hiểu nhất. Tên biến môi trường được đổi sang tên property theo kiểu khá thoáng (relaxed binding), nên `APP_JWT_ACCESSTTL` chính là `app.jwt.access-ttl`. Biến này còn nằm trên server thì bạn sửa file bao nhiêu lần app vẫn dùng giá trị của biến. Hãy mở `/actuator/env/app.jwt.access-ttl`, nó chỉ ra giá trị đang dùng tới từ nguồn nào. Giá trị mặc định bị che bằng dấu sao, tên nguồn thì vẫn hiện. Boot không mở sẵn endpoint này ra web, khi mở nhớ bắt đăng nhập.

## Kiểm tra secret bắt buộc với @ConfigurationProperties

Có từ ba property cùng prefix trở lên thì gom chúng vào một record và kiểm ngay trong constructor. Cấu hình sai thì app dừng ngay lúc khởi động, khi bạn còn đang theo dõi lần deploy, thay vì lỗi ở request đầu tiên của khách.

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

Để ý dấu hai chấm trong `${JWT_SECRET:}`. Nhiều người viết `${JWT_SECRET}` và tin rằng thiếu biến thì app sẽ báo lỗi. Chạy thử trên Boot 4.2.1 thì app lên bình thường, còn `secret` mang đúng chuỗi chữ `${JWT_SECRET}`. Chuỗi đó không rỗng nên qua được phép kiểm, và token của bạn được ký bằng một chuỗi mà ai đọc repo cũng biết. Có dấu hai chấm thì giá trị thành rỗng và constructor chặn lại.

Đừng để secret thật trong `application-prod.properties`. File đó nằm trong Git và trong cả jar.

## Đặt code khởi động trong @PostConstruct hay ApplicationRunner

`@PostConstruct` chạy khi bean đó vừa tạo xong, các bean khác có thể chưa có. `ApplicationRunner` chạy khi cả context đã sẵn sàng, hợp để nạp dữ liệu mẫu hoặc kiểm một điều kiện bắt buộc. Nó ném exception thì app không lên, nên đừng gọi một API bên ngoài hay chập chờn trong đó. Việc nền thì đợi `ApplicationReadyEvent`, khi app đã nhận được request.

Lúc tắt, Boot chờ các request đang chạy xong rồi mới đóng, mặc định tối đa 30 giây.

Phần tạo bean và tiêm bean có ở bài [IoC và Dependency Injection](https://steelreed.com/posts/ioc-va-dependency-injection/), còn lý do nên để cấu hình ngoài code thì ở [Twelve-factor app](https://steelreed.com/posts/twelve-factor-app/).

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
