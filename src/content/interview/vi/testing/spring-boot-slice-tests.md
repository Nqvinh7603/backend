---
title: "@WebMvcTest, @DataJpaTest khác @SpringBootTest thế nào, và @MockitoBean khác @Mock ra sao?"
level: mid
access: pro
order: 40
tags: [spring-boot, slice-test, mockito]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
---

## Trả lời ngắn

`@SpringBootTest` dựng toàn bộ application context — đầy đủ nhưng chậm. Slice test chỉ nạp một lát: `@WebMvcTest` nạp controller, filter, `@ControllerAdvice`, Jackson, security và `MockMvc`, không nạp service/repository; `@DataJpaTest` nạp JPA, repository, `DataSource` và bọc mỗi test trong transaction rollback. `@Mock` tạo mock thuần Mockito không liên quan Spring; `@MockitoBean` (Spring Boot 3.4+, thay `@MockBean`) **thay một bean** trong context bằng mock.

## Giải thích sâu

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService service;

    @Test
    void returns404WhenMissing() throws Exception {
        when(service.find(1L)).thenThrow(new OrderNotFoundException(1L));
        mvc.perform(get("/orders/1").with(jwt().authorities(new SimpleGrantedAuthority("SCOPE_orders.read"))))
           .andExpect(status().isNotFound());
    }
}
```

### Vì sao flush() và clear() trong @DataJpaTest

Trong cùng một transaction, `save` chỉ đưa entity vào persistence context; `findById` sau đó trả lại **chính object trong bộ nhớ**, không chạy SQL. Test pass dù mapping cột sai, constraint thiếu, hay query lỗi. `entityManager.flush()` ép ghi SQL xuống DB (kích hoạt constraint), `clear()` xoá cache cấp 1 để lần đọc sau thật sự `SELECT` và dựng lại entity — mới phát hiện được lỗi mapping và lazy loading.

### Test phân quyền với JWT

- Ở `@WebMvcTest`: dùng `spring-security-test` với `jwt()` hoặc `@WithMockUser` để giả lập principal, kiểm ma trận: không token → 401, sai scope/role → 403, đúng → 200, và truy cập tài nguyên của user khác → 403/404.
- Ở integration test: phát token thật (Keycloak qua Testcontainers, hoặc khoá ký riêng cho test) để kiểm cả việc verify chữ ký, `exp`, `aud`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nêu rằng mỗi tổ hợp `@MockitoBean` khác nhau tạo một context khác, làm chậm cả bộ test.
- Hỏi tiếp: test controller với `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `RestTestClient` (Spring Boot 4 không còn tạo sẵn bean `TestRestTemplate`, và 4.2 đánh dấu nó deprecated) khi cần kiểm cả server thật và filter chain đầy đủ.
- **Hiểu lầm thường gặp:** `@WebMvcTest` nạp service thật. Nó không nạp; thiếu `@MockitoBean` cho phụ thuộc thì context không khởi động được.
