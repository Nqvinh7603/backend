---
title: "ScopedValue ở Java 25 khác ThreadLocal thế nào, và khi nào nên đổi sang?"
level: mid
access: pro
order: 510
subtopic: java-25-concurrency
tags: [scoped-value, threadlocal, java-25, virtual-thread]
posts: [structured-concurrency-va-scoped-value, executorservice-va-virtual-thread]
related: [threadlocal-leak-context-propagation, java-virtual-threads, structured-concurrency-structuredtaskscope]
quiz:
  question: "Filter gán `ScopedValue.where(USER, u).run(chain)`. Trong request, code gọi `executor.submit(() -> USER.get())` trên một thread pool thường. Kết quả?"
  options:
    - "Task thấy `u` vì ScopedValue tự truyền sang mọi thread"
    - "Task thấy giá trị của request trước còn sót trên thread pool"
    - "`USER.get()` ném `NoSuchElementException` vì thread đó chưa được gán"
    - "Không biên dịch được: ScopedValue chỉ dùng trong virtual thread"
  answer: 2
  why: "ScopedValue chỉ có giá trị trong khối `where(...).run` và ở task con fork bằng StructuredTaskScope. Thread pool thường chưa được gán nên `get()` ném lỗi; không có chuyện sót giá trị như ThreadLocal."
  wrong:
    - "Binding chỉ được kế thừa ở task con fork trong `StructuredTaskScope`, không sang thread của pool thường."
    - "Binding hết hiệu lực khi `run` kết thúc và chưa từng được gắn vào thread của pool, nên không có gì để sót."
    - "ScopedValue dùng được trên cả platform thread. Chưa có binding là lỗi lúc chạy, không phải lỗi biên dịch."
---

## Trả lời ngắn

**ScopedValue** gắn giá trị **bất biến** vào **một khối code**, ra khỏi khối là hết. **ThreadLocal** gắn vào **thread**, sống tới khi `remove()`.

| | `ThreadLocal` | `ScopedValue` (Java 25) |
| --- | --- | --- |
| Gán | `set()` ở đâu cũng được | `where(K, v).run(...)` |
| Hết hạn | khi `remove()` | khi khối kết thúc |
| Đổi giữa chừng | được | không, chỉ gán lại lồng bên trong |
| Sang thread khác | không (trừ Inheritable) | chỉ sang task con của `StructuredTaskScope` |

**3 ý phải nói:**

1. Không quên được `remove()`, nên không rò sang request sau.
2. Task con kế thừa giá trị rẻ, không chép map như `InheritableThreadLocal`.
3. Chính thức từ Java 25 (JEP 506).

## 1. Viết thế nào?

Giống thẻ khách treo cổ trong một toà nhà: ra khỏi cửa là thẻ tự hết hiệu lực.

```java
static final ScopedValue<User> USER = ScopedValue.newInstance();

ScopedValue.where(USER, user).run(() -> handle(req));
USER.get();      // trong khối: user; ngoài khối: NoSuchElementException
USER.orElse(ANONYMOUS);
```

## 2. Khi nào nên đổi?

- **Đổi**: context của chính bạn, đọc nhiều, không đổi: user, tenant, trace id.
- **Giữ ThreadLocal**: Spring Security (`SecurityContextHolder`), MDC của logback vẫn đọc ThreadLocal.
- **Giữ ThreadLocal**: cache theo thread kiểu `SimpleDateFormat`; với ScopedValue không có chỗ để cache.

## Câu hỏi nối tiếp

- **Task trong `ExecutorService` có thấy giá trị không?** Không. Đọc trước rồi truyền vào, hoặc gán lại trong task.
- **Muốn đổi giá trị cho một đoạn con?** Gọi `where` lồng bên trong; ra khỏi đó giá trị cũ quay lại.
- **Bẫy:** "ScopedValue là ThreadLocal mới, thay hết được." Thư viện nào còn đọc ThreadLocal thì vẫn cần ThreadLocal.
