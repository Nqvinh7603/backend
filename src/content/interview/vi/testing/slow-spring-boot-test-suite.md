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

Đo trước khi sửa. Nguyên nhân hay gặp là Spring dựng lại context nhiều lần. Gom cấu hình test, dùng chung container, chuyển logic sang unit test.

```mermaid
flowchart TD
  M["Đo số context<br/>và class chậm nhất"] --> C["Context cache bị phá?"]
  C -->|"@MockitoBean, profile khác nhau"| G["Meta-annotation chung<br/>bỏ @DirtiesContext"]
  G --> T["Dùng chung container"]
  T --> U["Logic xuống unit test"]
  U --> P["Chạy song song trên CI"]
```

**3 ý phải nói:**

1. Đếm context, tìm class chậm nhất.
2. Cấu hình test khác nhau sinh context mới.
3. Dùng chung container, rồi chạy song song.

## 1. Đếm số context Spring đã dựng

Bật log `org.springframework.test.context.cache=DEBUG` rồi chạy lại cả bộ. Log in số lần dùng lại context và số lần phải dựng mới. Giả sử có 40 lần dựng, mỗi lần 15 giây: riêng việc khởi động đã mất 10 trong 15 phút.

Spring giữ context lại và dùng chung cho các class có cấu hình giống hệt nhau. Class này thêm một `@MockitoBean`, class kia đổi một property hay profile là thành context mới. `@DirtiesContext` thì bỏ context đang có, class sau phải dựng lại.

## 2. Gom cấu hình về một annotation `@IntegrationTest`

```java
@SpringBootTest @ActiveProfiles("test") @Import(SharedContainers.class)
@Retention(RUNTIME) @Target(TYPE)
public @interface IntegrationTest {}   // mọi class dùng chung một context
```

Làm lần lượt, đo lại sau mỗi bước:

1. Mọi integration test dùng annotation trên, bỏ `@DirtiesContext` và hạn chế `@MockitoBean` riêng từng class.
2. Cả bộ test dùng chung một container.
3. Logic nghiệp vụ chuyển sang unit test không cần Spring, controller dùng `@WebMvcTest`.
4. Chạy song song bằng nhiều tiến trình test, mỗi tiến trình một schema riêng.

Cũng với 15 giây một lần, từ 40 context xuống 5 là từ 10 phút còn 75 giây.

## 3. Chặn số context tăng lại trên CI

Đặt giới hạn thời gian cho pipeline và ghi số context sau mỗi lần chạy. Khi review, để ý test mới có `@MockitoBean` hay `@TestPropertySource`, vì mỗi cái có thể thêm một context.

## Câu hỏi nối tiếp

- **Chạy song song thì test chập chờn?** Thường do dùng chung dữ liệu; cho mỗi test ID ngẫu nhiên.
- **Sao không để mỗi class một container?** Mỗi container phải khởi động và chạy migration lại từ đầu.
- **Bẫy:** Xoá bớt test vì nghĩ có quá nhiều thì mất lưới kiểm mà vẫn chậm, nếu 40 context còn nguyên.
