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

`ScopedValue` gắn một giá trị vào một khối code, ra khỏi khối là hết. `ThreadLocal` gắn vào thread, sống tới khi `remove()`.

| | `ThreadLocal` | `ScopedValue` (Java 25) |
| --- | --- | --- |
| Gán | `set()` ở đâu cũng được | `where(K, v).run(...)` |
| Hết hạn | khi `remove()` | khi khối kết thúc |
| Đổi giữa chừng | được | không, chỉ gán lại lồng bên trong |
| Sang thread khác | không (trừ Inheritable) | chỉ sang task con của `StructuredTaskScope` |

**3 ý phải nói:**

1. Không cần `remove()`, không rò sang request sau.
2. Task con kế thừa mà không chép map.
3. Chính thức từ Java 25 (JEP 506).

## 1. `ScopedValue` tránh rò dữ liệu giữa các request

Filter gọi `CURRENT_USER.set(an)` rồi quên `remove()`. Thread quay về pool, nhận request của Bình, và chỗ nào đọc `CURRENT_USER` trước khi gán lại sẽ thấy An. `ScopedValue` không có `set()`, bạn đưa cả đoạn xử lý vào trong `run`:

```java
static final ScopedValue<User> USER = ScopedValue.newInstance();

ScopedValue.where(USER, user).run(() -> handle(req));
USER.get();      // trong khối: user; ngoài khối: NoSuchElementException
USER.orElse(ANONYMOUS);
```

`handle` và mọi method nó gọi đều đọc được `USER`. `run` trả về hay ném lỗi thì giá trị cũng hết theo.

## 2. Khi nào đổi sang `ScopedValue`, khi nào giữ `ThreadLocal`

User, tenant, trace id do code của bạn gán một lần rồi chỉ đọc thì nên đổi. `SecurityContextHolder` của Spring Security và MDC của logback vẫn đọc `ThreadLocal`, nên phần đó giữ nguyên. Cache theo thread kiểu `SimpleDateFormat` cũng giữ, vì `ScopedValue` hết khối là mất, không cất gì lâu được.

## Câu hỏi nối tiếp

- **Task trong `ExecutorService` có thấy giá trị không?** Không, `get()` ném `NoSuchElementException`. Đọc ra trước rồi truyền vào, hoặc gán lại trong task.
- **Muốn đổi giá trị cho một đoạn con?** Gọi `where` lồng bên trong; ra khỏi đó giá trị cũ quay lại.
- **Bẫy:** Xoá sạch `ThreadLocal` để thay bằng `ScopedValue` thì log mất trace id, vì MDC không đọc `ScopedValue`.
