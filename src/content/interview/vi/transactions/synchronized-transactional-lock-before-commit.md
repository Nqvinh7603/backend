---
title: "AI sửa lỗi bán trùng bằng `synchronized` trên method `@Transactional`, test chạy song song vẫn bán quá số tồn. Vì sao?"
level: mid
access: pro
order: 350
subtopic: concurrency-control
tier: extended
tags: [spring, transactional, synchronized, race-condition, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, transaction-isolation-locking]
related: [check-then-act-race-get-or-create, optimistic-vs-pessimistic-locking, transactional-self-invocation-rollback-rules]
quiz:
  question: "`@Transactional public synchronized void buy(id)` đọc tồn kho, trừ 1, lưu. Hai request cùng lúc, tồn kho còn 1. Chuyện gì xảy ra?"
  options:
    - "Vẫn có thể bán 2: khoá nhả khi method trả về, nhưng commit chạy sau đó trong proxy"
    - "Chỉ bán 1, vì `synchronized` cho từng request chạy lần lượt"
    - "Spring báo lỗi khi khởi động vì không cho `synchronized` đi cùng `@Transactional`"
    - "Request thứ hai luôn bị deadlock và timeout"
  answer: 0
  why: "Proxy mở transaction, gọi method (khoá ở đây), method xong thì nhả khoá rồi proxy mới commit. Request B vào kịp, đọc snapshot chưa thấy A commit, cũng thấy còn 1. Chạy nhiều instance thì khoá JVM càng vô dụng."
  wrong:
    - "`synchronized` chỉ xếp hàng phần thân method. Commit nằm ngoài khoá, nên request sau vào kịp và vẫn đọc thấy còn 1."
    - "Spring không kiểm tra chuyện này. Code biên dịch và chạy bình thường, lỗi chỉ lộ ra khi có tải đồng thời."
    - "Không có vòng chờ nào: monitor nhả ngay khi method trả về, request thứ hai cứ thế chạy tiếp."
---

## Trả lời ngắn

`synchronized` khoá **thân method**, còn proxy của Spring **commit sau khi method trả về**. Trong khoảng hở đó, request khác đọc dữ liệu cũ. Khoá này cũng chỉ có trong **một JVM**.

```mermaid
flowchart TD
  P["Proxy: mở transaction"] --> L["synchronized: lấy khoá"]
  L --> M["Đọc tồn = 1, trừ còn 0"]
  M --> U["Nhả khoá"]
  U --> C["Proxy: commit"]
  U -.->|"B vào ở đây, vẫn đọc tồn = 1"| B["Bán trùng"]
```

**3 ý phải nói:**

1. Khoá nhả trước khi commit.
2. Không chặn được instance khác.
3. Để database chặn: điều kiện `WHERE`, version, `FOR UPDATE`.

## 1. Vì sao test vẫn bán trùng?

Giống trả chìa khoá phòng trước khi dọn xong: người sau vào thấy phòng còn bừa.

Thứ tự thật: proxy mở transaction → vào method, lấy khoá → trừ tồn → **nhả khoá** → proxy **commit**. Request B lấy khoá ngay sau khi A nhả, nhưng A chưa commit nên B vẫn đọc `stock = 1`.

## 2. Sửa thế nào?

Cho database làm việc kiểm và trừ trong một câu:

```java
@Modifying
@Query("update Product p set p.stock = p.stock - 1 where p.id = :id and p.stock > 0")
int decrease(long id);   // trả 0 là hết hàng
```

Cần đọc rồi tính phức tạp hơn thì dùng **optimistic lock** (`@Version`) hoặc `SELECT ... FOR UPDATE`.

## Câu hỏi nối tiếp

- **Đưa `synchronized` ra method gọi bên ngoài transaction thì sao?** Hết khoảng hở trong một JVM, nhưng vẫn hỏng khi chạy 2 pod.
- **Chọn optimistic hay pessimistic?** Xem [Optimistic hay pessimistic locking?](https://steelreed.com/interview/transactions/optimistic-vs-pessimistic-locking/).
- **Bẫy:** "Test một luồng xanh là đúng." Lỗi này chỉ lộ khi chạy song song, ví dụ 50 luồng cùng mua món còn 10.
