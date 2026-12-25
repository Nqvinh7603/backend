---
title: "Bộ test Spring Boot của team chạy mất 15 phút, bạn điều tra và tăng tốc thế nào?"
level: senior
access: max
order: 250
subtopic: integration-tests
tier: extended
tags: [spring-boot, test-performance, ci, testcontainers]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, testcontainers-vs-h2-integration-tests]
quiz:
  question: "Log của bộ test cho thấy Spring context được dựng lại hơn 40 lần. Nguyên nhân hay gặp nhất là gì?"
  options:
    - "Các class khác nhau ở `@MockitoBean`, property, profile"
    - "JUnit 5 mặc định dựng lại context cho mỗi method test"
    - "Spring chỉ cache context khi test chạy song song"
    - "Testcontainers bắt mỗi class có context riêng"
  answer: 0
  why: "Spring cache context theo cấu hình; mỗi tổ hợp mock, property, profile khác nhau (hoặc `@DirtiesContext`) là một context mới. Gom về một meta-annotation chung để các class dùng lại cùng context."
  wrong:
    - "Spring TestContext cache context và dùng lại cho mọi method, mọi class có cùng cấu hình."
    - "Cache context luôn bật và so theo cấu hình của class test, không liên quan tới chạy song song hay tuần tự."
    - "Testcontainers không bắt điều đó: dùng chung một container cho cả bộ test thì các class vẫn chung context."
---

## Trả lời ngắn

**Đo trước khi sửa**. Thủ phạm hay gặp nhất: Spring **dựng lại context** liên tục. Sửa bằng gom cấu hình, dùng chung container, đẩy logic xuống unit test.

```mermaid
flowchart TD
  M["Đo số context<br/>và class chậm nhất"] --> C["Context cache bị phá?"]
  C -->|"@MockitoBean, profile khác nhau"| G["Meta-annotation chung<br/>bỏ @DirtiesContext"]
  G --> T["Dùng chung container"]
  T --> U["Logic xuống unit test"]
  U --> P["Chạy song song trên CI"]
```



**3 ý phải nói:**

1. Đo số context và class chậm nhất.
2. Cấu hình test khác nhau sinh context mới.
3. Container dùng chung, chạy song song.

## 1. Vì sao context bị dựng lại?

Spring nhớ (cache) context theo cấu hình. Giống quán ăn nấu sẵn một nồi: khách nào cũng gọi món lạ thì phải nấu nồi mới.

- Mỗi tổ hợp `@MockitoBean`, profile, property khác nhau là một context mới.
- `@DirtiesContext` bắt dựng lại ngay.
- Xem bằng log `org.springframework.test.context.cache=DEBUG`.

## 2. Sửa theo thứ tự nào?

1. **Một meta-annotation chung** cho mọi integration test, bỏ `@DirtiesContext`.
2. **Đúng tầng**: logic nghiệp vụ là unit test thuần, controller dùng `@WebMvcTest`.
3. **Một container cho cả bộ test**, không mỗi class một cái.
4. **Chạy song song** trên CI, mỗi luồng một schema riêng.

```java
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
@Retention(RUNTIME) @Target(TYPE)
public @interface IntegrationTest {}   // mọi class dùng chung một context
```

## 3. Giữ nhanh lâu dài thế nào?

- Đặt **ngân sách thời gian** cho pipeline.
- Theo dõi **số context** trong CI.
- Review annotation test khi review code.

## Câu hỏi nối tiếp

- **Kết quả thường thấy?** Từ 40 context xuống 5 thường cắt hơn một nửa thời gian.
- **Chạy song song bị chập chờn?** Thường do dữ liệu dùng chung; dùng ID ngẫu nhiên và schema riêng.
- **Bẫy:** "Chậm vì có quá nhiều test." Thường do số lần khởi động context, không phải số test.
