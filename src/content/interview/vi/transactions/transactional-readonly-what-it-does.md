---
title: "`@Transactional(readOnly = true)` thật ra làm gì, và nó có chặn được lệnh ghi không?"
level: mid
access: pro
order: 430
subtopic: spring-transactional
tags: [transactional, read-only, hibernate, replica]
posts: [jpa-persistence-context-va-n-plus-1]
related: [transactional-self-invocation-rollback-rules, jpa-dirty-checking-flush-commit, transactional-propagation-requires-new-nested, read-your-writes-replica-routing-spring]
quiz:
  question: "Method `@Transactional(readOnly = true)` load một `User` rồi gọi `user.setName(\"x\")`, không gọi `save`. Hết method thì sao?"
  options:
    - "Hibernate flush khi commit, câu UPDATE chạy bình thường"
    - "Spring ném exception ngay vì transaction chỉ được đọc"
    - "Không có câu UPDATE nào, thay đổi mất mà không báo lỗi"
    - "Spring tự mở một transaction ghi mới để lưu thay đổi"
  answer: 2
  why: "readOnly đặt flush mode MANUAL và bỏ snapshot, nên dirty checking không chạy: không có SQL ghi nào xuống DB để bị từ chối. Thay đổi mất lặng lẽ."
  wrong:
    - "`readOnly` đặt flush mode của Hibernate thành MANUAL, nên lúc commit không có flush và không có UPDATE nào."
    - "Gọi setter chỉ là code Java, không ai kiểm. Không có câu ghi nào được gửi xuống DB để mà bị từ chối."
    - "Spring không tự mở thêm transaction nào. Nó chỉ làm đúng những gì annotation khai báo."
---

## Trả lời ngắn

`readOnly = true` là **gợi ý tối ưu**: Hibernate **bỏ snapshot, không flush**, DB chạy transaction **READ ONLY**. Sửa entity trong đó thì **mất lặng lẽ**.

| Tầng | `readOnly = true` làm gì |
|---|---|
| Hibernate | bỏ snapshot, flush mode `MANUAL` |
| JDBC / DB | `setReadOnly(true)`: PostgreSQL, MySQL từ chối câu ghi |
| Định tuyến | không tự sang replica |

**3 ý phải nói:**

1. Lợi chính: bớt bộ nhớ và CPU cho dirty checking.
2. Sửa entity: không lỗi, không lưu.
3. Không tự đọc replica; phải tự định tuyến.

## 1. Nó tiết kiệm được gì?

Giống mượn sách đọc tại chỗ: thủ thư không cần ghi lại tình trạng sách lúc đưa, vì bạn không mang về.

- **Snapshot**: bình thường Hibernate giữ bản sao mỗi entity để so lúc flush; readOnly thì bỏ.
- **Flush**: không flush, không so từng field lúc commit.
- Danh sách 10.000 entity thì khác biệt thấy rõ ở heap và CPU.

## 2. Ghi trong transaction readOnly thì sao?

```java
@Transactional(readOnly = true)
public void rename(long id, String name) {
    userRepo.findById(id).orElseThrow().setName(name);  // không lỗi, không UPDATE
}
// native UPDATE trên PostgreSQL: ERROR: cannot execute UPDATE in a read-only transaction
```

## 3. Có tự đọc từ replica không?

Không. Cần `AbstractRoutingDataSource` đọc `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, bọc trong `LazyConnectionDataSourceProxy` để lấy connection sau khi cờ readOnly đã được đặt.

## Câu hỏi nối tiếp

- **Method readOnly được gọi từ method ghi?** Nó nhập transaction bên ngoài (`REQUIRED`), cờ readOnly bị bỏ qua.
- **Đặt ở đâu cho gọn?** `@Transactional(readOnly = true)` ở class service, method ghi ghi đè bằng `@Transactional`; `SimpleJpaRepository` của Spring Data làm đúng vậy.
- **Bẫy:** "readOnly chặn mọi lệnh ghi." Sửa entity chỉ mất lặng lẽ; xem thêm [dirty checking và flush](https://steelreed.com/interview/jpa-hibernate/jpa-dirty-checking-flush-commit/).
