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

`synchronized` chỉ khoá thân method, còn proxy của Spring commit sau khi method trả về. Request khác vào đúng lúc đó sẽ đọc tồn kho cũ.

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
2. Khoá JVM không chặn được instance khác.
3. Để database chặn.

## 1. Proxy của Spring commit sau khi `synchronized` nhả khoá

Test cho 50 luồng cùng mua một sản phẩm còn 10 cái, mong đúng 10 đơn thành công nhưng nhận nhiều hơn. Thứ tự thật của một lần gọi là:

1. Proxy mở transaction.
2. Luồng A vào method, lấy khoá, đọc tồn kho rồi trừ 1.
3. Method trả về và nhả khoá.
4. Proxy commit.

Luồng B lấy được khoá ngay sau bước 3. Lúc đó A chưa commit nên B đọc ra đúng con số A đã đọc, và hai người cùng mua một cái.

## 2. Trừ tồn kho bằng một câu UPDATE có điều kiện

Đưa cả phần kiểm lẫn phần trừ xuống database:

```java
@Modifying
@Query("update Product p set p.stock = p.stock - 1 where p.id = :id and p.stock > 0")
int decrease(long id);   // trả 0 là hết hàng
```

Database khoá dòng tới khi commit, nên hai câu `UPDATE` cùng một dòng phải chạy lần lượt. Câu đến sau kiểm `stock > 0` trên giá trị mới, và chạy nhiều pod vẫn đúng.

Phải đọc ra tính toán phức tạp rồi mới ghi thì dùng `@Version` hoặc `SELECT ... FOR UPDATE`.

## Câu hỏi nối tiếp

- **Đặt `synchronized` ở method gọi bên ngoài transaction thì sao?** Khi đó commit nằm trong khoá nên một JVM chạy đúng, nhưng 2 pod vẫn bán trùng.
- **Chọn optimistic hay pessimistic?** Xem [Optimistic hay pessimistic locking?](https://steelreed.com/interview/transactions/optimistic-vs-pessimistic-locking/).
- **Bẫy:** Thấy test một luồng xanh rồi tin là đã sửa xong. Lỗi này chỉ lộ khi nhiều luồng mua cùng lúc.
