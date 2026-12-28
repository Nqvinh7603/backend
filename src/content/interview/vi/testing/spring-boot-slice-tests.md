---
title: "@WebMvcTest, @DataJpaTest khác @SpringBootTest thế nào, và @MockitoBean khác @Mock ra sao?"
level: mid
access: pro
order: 210
subtopic: integration-tests
tags: [spring-boot, slice-test, mockito, testcontainers]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
quiz:
  question: "`@WebMvcTest(OrderController.class)` báo không tìm thấy bean `OrderService` mà controller cần. Vì sao, sửa thế nào?"
  options:
    - "Thiếu `@ComponentScan`; thêm nó vào class test là đủ"
    - "Slice web không nạp service; thêm `@MockitoBean OrderService`"
    - "Khai báo `@Mock OrderService`, slice sẽ tự lấy mock đó"
    - "`@WebMvcTest` chỉ chạy được khi có thêm `@DataJpaTest` đi kèm"
  answer: 1
  why: "`@WebMvcTest` chỉ nạp tầng web, nên service phải được thay bằng `@MockitoBean` để có trong context. `@Mock` là mock thuần Mockito, Spring context không thấy nó."
  wrong:
    - "Slice cố ý chỉ nạp tầng web, không phải quên scan. Kéo service thật vào thì kéo theo cả repository và DB."
    - "`@Mock` chỉ tạo mock trong class test; Spring context không biết nó nên controller vẫn thiếu bean."
    - "Hai slice độc lập: `@WebMvcTest` tự chạy được cho tầng web, `@DataJpaTest` dành cho repository."
---

## Trả lời ngắn

`@SpringBootTest` dựng cả ứng dụng nên chậm. `@WebMvcTest` chỉ dựng tầng web, `@DataJpaTest` chỉ dựng tầng JPA. `@MockitoBean` đặt mock vào Spring context, còn `@Mock` thì Spring không biết.

```mermaid
flowchart TD
  Q["Muốn test gì?"] -->|"controller, JSON, security"| W["@WebMvcTest<br/>+ @MockitoBean service"]
  Q -->|"query, mapping JPA"| D["@DataJpaTest<br/>rollback mỗi test"]
  Q -->|"luồng đầy đủ"| S["@SpringBootTest<br/>chậm nhất"]
  Q -->|"logic thuần"| U["@Mock, không cần context"]
```

**3 ý phải nói:**

1. Slice nạp ít nên nhanh hơn nhiều.
2. `@WebMvcTest` không nạp service: phải `@MockitoBean`.
3. `@Mock` Spring không thấy; `@MockitoBean` thì có.

## 1. Mỗi annotation test slice nạp những bean nào

Để kiểm `GET /orders/42` trả đúng JSON và chặn người chưa đăng nhập, chỉ cần controller, bộ chuyển JSON và security. Dựng thêm JPA rồi nối database cho việc này là thừa, nên Spring Boot có annotation cho từng tầng:

| Annotation | Nạp | Không nạp |
|---|---|---|
| `@SpringBootTest` | Mọi thứ | |
| `@WebMvcTest` | Controller, JSON, security, `MockMvc` | Service, repository |
| `@DataJpaTest` | JPA, repository | Web, service |

Dùng slice cho từng tầng, và giữ vài `@SpringBootTest` cho luồng đi từ đầu tới cuối.

## 2. `@WebMvcTest` cần `@MockitoBean` cho service

Controller nhận `OrderService` qua constructor, nhưng slice web không tạo bean đó. `@MockitoBean` tạo mock và đặt vào context để Spring inject. `@Mock` chỉ tạo mock trong class test, nên hợp với unit test không dùng Spring.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
  @Autowired MockMvc mvc;
  @MockitoBean OrderService service;   // thiếu dòng này: context không khởi động
}
```

Code cũ dùng `@MockBean` thì phải đổi sang `@MockitoBean`, vì Spring Boot 4 đã gỡ nó.

## 3. `@DataJpaTest` cần `flush()` và `clear()` để đọc lại từ database

Ngay sau `save`, `findById` trả lại object đang nằm trong persistence context mà không chạy `SELECT`. Mapping đọc sai thì test vẫn xanh.

```java
repo.save(order);
em.flush();    // ép ghi SQL, kiểm constraint
em.clear();    // bỏ các entity đang giữ trong bộ nhớ
repo.findById(id);  // SELECT thật
```

## Câu hỏi nối tiếp

- **`@MockitoBean` có làm bộ test chậm không?** Có. Mỗi tổ hợp mock khác nhau buộc Spring dựng thêm một context.
- **`@DataJpaTest` dùng DB nào?** Mặc định là DB nhúng; muốn DB thật thì kèm Testcontainers.
- **Bẫy:** Khai `@Mock OrderService` trong `@WebMvcTest` thì code vẫn biên dịch, nhưng context không lên vì Spring không tìm thấy bean.
