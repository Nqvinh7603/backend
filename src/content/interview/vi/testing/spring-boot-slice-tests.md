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

**`@SpringBootTest`** dựng **cả ứng dụng**: đủ nhưng chậm. **Slice test** chỉ dựng một lát: **`@WebMvcTest`** cho controller, **`@DataJpaTest`** cho repository. **`@MockitoBean`** thay một bean trong Spring bằng mock.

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

## 1. Mỗi annotation nạp gì?

Giống sửa một phòng: không cần xây lại cả nhà (`@SpringBootTest`), chỉ dựng đúng phòng đó (slice).

| Annotation | Nạp | Không nạp |
|---|---|---|
| `@SpringBootTest` | Mọi thứ | |
| `@WebMvcTest` | Controller, JSON, security, `MockMvc` | Service, repository |
| `@DataJpaTest` | JPA, repository | Web, service |

`@MockitoBean` thay cho `@MockBean` (đã bị gỡ ở Spring Boot 4).

## 2. Một `@WebMvcTest` viết thế nào?

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
  @Autowired MockMvc mvc;
  @MockitoBean OrderService service;   // thiếu dòng này: context không khởi động
}
```

## 3. Vì sao cần `flush()` và `clear()` trong `@DataJpaTest`?

`findById` ngay sau `save` trả lại object trong bộ nhớ, không chạy SQL, nên mapping sai vẫn xanh.

```java
repo.save(order);
em.flush();    // ép ghi SQL, kiểm constraint
em.clear();    // xoá bộ nhớ đệm
repo.findById(id);  // SELECT thật
```

## Câu hỏi nối tiếp

- **`@MockitoBean` có làm chậm không?** Có: mỗi tổ hợp mock khác nhau là một context mới phải dựng.
- **`@DataJpaTest` dùng DB nào?** Mặc định DB nhúng; muốn DB thật thì kèm Testcontainers.
- **Bẫy:** "`@WebMvcTest` nạp service thật." Không; thiếu `@MockitoBean` thì context không lên.
