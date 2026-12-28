---
title: "Các annotation @Conditional làm gì? @ConditionalOnMissingBean hoạt động thế nào?"
level: mid
access: pro_only
order: 270
subtopic: boot-config
tags: [conditional, auto-configuration, conditionalonmissingbean]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [spring-boot-auto-configuration-how-it-works, custom-spring-boot-starter-auto-configuration]
quiz:
  question: "Một bean có `@ConditionalOnProperty(name = \"app.sms.enabled\", havingValue = \"true\")`. File cấu hình không có key `app.sms.enabled`. Chuyện gì xảy ra?"
  options:
    - "Bean được tạo, vì thiếu property thì coi như `true`"
    - "Lỗi khởi động vì thiếu property bắt buộc"
    - "Bean được tạo nhưng ở trạng thái tắt"
    - "Bean không được tạo"
  answer: 3
  why: "Thiếu property thì điều kiện không khớp, bean không được đăng ký. Muốn thiếu property vẫn tạo bean thì thêm `matchIfMissing = true`."
  wrong:
    - "Mặc định `matchIfMissing` là `false`: thiếu property nghĩa là điều kiện không khớp."
    - "Điều kiện không khớp chỉ làm Spring bỏ qua bean, không làm app dừng."
    - "Không có trạng thái tắt: bean hoặc được đăng ký, hoặc không tồn tại trong container."
---

## Trả lời ngắn

`@Conditional...` quyết định có tạo bean hay không theo classpath, bean đã có hoặc property. Với `@ConditionalOnMissingBean`, bạn tự khai báo bean thì bean mặc định không được tạo.

| Annotation | Tạo bean khi |
|---|---|
| `@ConditionalOnClass` | Class có trên classpath |
| `@ConditionalOnMissingBean` | Chưa ai khai báo bean loại đó |
| `@ConditionalOnProperty` | Property có giá trị mong muốn |

**3 ý phải nói:**

1. Điều kiện quyết định bean có được tạo.
2. `OnMissingBean`: bean của bạn thắng bean mặc định.
3. `--debug` cho biết điều kiện nào khớp.

## 1. `@ConditionalOnMissingBean` nhường chỗ cho bean của bạn

Class dưới đây là bản rút gọn của một auto-configuration trong starter:

```java
@AutoConfiguration
@ConditionalOnClass(ObjectMapper.class)
class JsonAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    ObjectMapper objectMapper() { return new ObjectMapper(); }
}
```

Spring kiểm tra lần lượt. Classpath không có Jackson thì bỏ qua cả class. Có Jackson thì tìm xem context đã có bean kiểu `ObjectMapper` chưa, chưa có mới gọi method. Bạn chỉ cần khai báo một `ObjectMapper` trong app là thay được bean mặc định. Boot 4 dùng cùng cách này cho `JsonMapper` của Jackson 3.

## 2. `@ConditionalOnProperty` bật tắt bean theo cấu hình

```java
@Bean
@ConditionalOnProperty(name = "app.sms.enabled", havingValue = "true")
SmsSender smsSender() { return new SmsSender(); }
```

Môi trường test không đặt `app.sms.enabled`, nên `SmsSender` không được tạo và không tin nhắn nào gửi đi. Muốn thiếu key vẫn tạo bean thì thêm `matchIfMissing = true`.

Nơi dùng `SmsSender` phải tính tới lúc bean không có, ví dụ nhận `ObjectProvider<SmsSender>`. Inject thẳng thì app lỗi khi khởi động.

## 3. Xem điều kiện nào khớp bằng `--debug`

Chạy app với `--debug`, Boot in conditions evaluation report, liệt kê từng auto-configuration khớp hay không và lý do. App đang chạy thì xem ở `/actuator/conditions` nếu đã expose.

## Câu hỏi nối tiếp

- **Dùng `@ConditionalOnMissingBean` trong config thường được không?** Không nên, vì kết quả phụ thuộc thứ tự đăng ký bean. Auto-configuration được xử lý sau config của bạn nên mới đáng tin.
- **Khác `@Profile` thế nào?** `@Profile` chỉ xét profile đang bật. Nó cũng là một `@Conditional`.
- **Bẫy:** Đã thêm starter mà vẫn thiếu bean thì đừng vội tự khai báo lại. Mở report xem điều kiện nào không khớp, thường là thiếu một class hoặc một property.
