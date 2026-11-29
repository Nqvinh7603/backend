---
title: "@WebMvcTest, @DataJpaTest khác @SpringBootTest thế nào, và @MockitoBean khác @Mock ra sao?"
level: mid
access: pro
order: 210
subtopic: integration-tests
tags: [spring-boot, slice-test, mockito]
posts: [test-spring-boot-slice-va-testcontainers]
related: [testcontainers-vs-h2-integration-tests, slow-spring-boot-test-suite, mock-stub-spy-mockito]
---

## Trả lời ngắn

**`@SpringBootTest`** dựng **toàn bộ** application context: đầy đủ nhưng chậm. **Slice test** chỉ nạp một lát: **`@WebMvcTest`** nạp controller, filter, `@ControllerAdvice`, Jackson, security và `MockMvc`, không nạp service/repository; **`@DataJpaTest`** nạp JPA, repository, `DataSource` và **bọc mỗi test trong transaction rollback**. **`@Mock`** là mock thuần Mockito; **`@MockitoBean`** **thay một bean** trong context bằng mock.

## 1. Ba annotation nạp những gì?

| Annotation | Nạp | Không nạp | Tốc độ |
|---|---|---|---|
| `@SpringBootTest` | Mọi thứ | | Chậm |
| `@WebMvcTest` | Controller, filter, advice, Jackson, security, `MockMvc` | Service, repository | Nhanh |
| `@DataJpaTest` | JPA, repository, `DataSource` | Web, service | Nhanh |

`@MockitoBean` có từ Spring Boot 3.4 và thay cho `@MockBean` (đã bị gỡ ở Boot 4).

## 2. Một `@WebMvcTest` trông thế nào?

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

## 3. Vì sao cần `flush()` và `clear()` trong `@DataJpaTest`?

Trong cùng transaction, `save` chỉ đưa entity vào persistence context; `findById` sau đó trả **chính object trong bộ nhớ**, không chạy SQL. Test pass dù mapping sai, thiếu constraint.

```java
repo.save(order);
em.flush();      // ép ghi SQL, kích hoạt constraint
em.clear();      // xoá cache cấp 1
repo.findById(id);   // SELECT thật, lộ lỗi mapping và lazy loading
```

## 4. Test phân quyền với JWT thế nào?

- **Ở `@WebMvcTest`**: `spring-security-test` với `jwt()` hoặc `@WithMockUser`. Kiểm ma trận: không token → 401, sai scope/role → 403, đúng → 200, tài nguyên của user khác → 403/404.
- **Ở integration test**: phát token thật (Keycloak qua Testcontainers, hoặc khoá ký riêng cho test) để kiểm cả chữ ký, `exp`, `aud`.

## Tóm tắt

- `@SpringBootTest` đầy đủ, chậm; slice nạp một lát, nhanh.
- `@WebMvcTest` không nạp service: phải `@MockitoBean`.
- `@DataJpaTest` rollback mỗi test; nhớ `flush()` + `clear()`.
- `@Mock` thuần Mockito; `@MockitoBean` thay bean trong context.

## Câu hỏi nối tiếp

- **`@MockitoBean` có làm chậm bộ test?** Có: mỗi tổ hợp khác nhau tạo một context khác.
- **Cần server thật và filter chain đầy đủ?** `@SpringBootTest(webEnvironment = RANDOM_PORT)` với `RestTestClient`; Boot 4 không còn tạo sẵn bean `TestRestTemplate`, và 4.2 đánh dấu nó deprecated.
- **`@DataJpaTest` dùng DB nào?** Mặc định DB nhúng; muốn DB thật thì `@AutoConfigureTestDatabase(replace = NONE)` kèm Testcontainers.
- **Bẫy:** "`@WebMvcTest` nạp service thật." Không; thiếu `@MockitoBean` cho phụ thuộc thì context không khởi động được.
