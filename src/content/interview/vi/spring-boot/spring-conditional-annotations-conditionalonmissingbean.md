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

`@Conditional...` quyết định **có tạo bean hay không** theo classpath, bean đã có hoặc property. Bạn tự khai báo bean thì bean mặc định **lùi lại** nhờ `@ConditionalOnMissingBean`.

| Annotation | Tạo bean khi |
|---|---|
| `@ConditionalOnClass` | Class có trên classpath |
| `@ConditionalOnMissingBean` | Chưa ai khai báo bean loại đó |
| `@ConditionalOnProperty` | Property có giá trị mong muốn |

**3 ý phải nói:**

1. Điều kiện quyết định bean có được tạo.
2. `OnMissingBean`: bean của bạn thắng bean mặc định.
3. `--debug` cho biết điều kiện nào khớp.

## 1. Auto-configuration dùng nó ra sao?

```java
@AutoConfiguration
@ConditionalOnClass(ObjectMapper.class)
class JsonAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    ObjectMapper objectMapper() { return new ObjectMapper(); }
}
```

Có Jackson trên classpath và bạn chưa có `ObjectMapper` thì Boot tạo. Bạn khai báo một cái thì Boot bỏ qua.

## 2. Bật tắt tính năng bằng property thế nào?

```java
@Bean
@ConditionalOnProperty(name = "app.sms.enabled", havingValue = "true")
SmsSender smsSender() { return new SmsSender(); }
```

Thiếu property thì bean không được tạo, trừ khi thêm `matchIfMissing = true`.

## 3. Làm sao biết điều kiện nào khớp?

Chạy app với `--debug` để in conditions evaluation report, hoặc mở endpoint `/actuator/conditions`.

## Câu hỏi nối tiếp

- **Dùng `@ConditionalOnMissingBean` trong config thường được không?** Không nên: kết quả phụ thuộc thứ tự nạp bean. Auto-configuration chạy sau bean của bạn nên mới đáng tin.
- **Khác `@Profile` thế nào?** `@Profile` chỉ xét profile đang bật; bản thân nó cũng là một `@Conditional`.
- **Bẫy:** "Thêm starter là chắc chắn có bean." Điều kiện không khớp thì bean không được tạo.
