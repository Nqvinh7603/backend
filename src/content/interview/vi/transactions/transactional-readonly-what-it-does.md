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

`readOnly = true` là gợi ý tối ưu: Hibernate bỏ snapshot, không tự flush, database chạy transaction chỉ đọc. Sửa entity sẽ mất mà không báo lỗi.

| Tầng | `readOnly = true` làm gì |
|---|---|
| Hibernate | bỏ snapshot, flush mode `MANUAL` |
| JDBC / DB | `setReadOnly(true)`: PostgreSQL, MySQL từ chối câu ghi |
| Định tuyến | không tự sang replica |

**3 ý phải nói:**

1. Lợi chính: bớt bộ nhớ và CPU cho dirty checking.
2. Sửa entity: không lỗi, không lưu.
3. Không tự đọc replica; phải tự định tuyến.

## 1. Gọi `setName` trong transaction readOnly không sinh UPDATE

Người dùng đổi tên, API trả 200, tải lại trang vẫn thấy tên cũ. Log không có lỗi nào, vì method bị gắn nhầm `readOnly`:

```java
@Transactional(readOnly = true)
public void rename(long id, String name) {
    userRepo.findById(id).orElseThrow().setName(name);  // không lỗi, không UPDATE
}
// native UPDATE trên PostgreSQL: ERROR: cannot execute UPDATE in a read-only transaction
```

Spring đặt flush mode thành `MANUAL` nên lúc commit Hibernate không flush. Database không nhận câu ghi nào để từ chối. Native UPDATE thì xuống tới database và bị báo lỗi.

## 2. Hibernate bỏ snapshot khi chỉ đọc

Bình thường, mỗi entity được load kèm một bản sao giá trị gốc, và lúc flush Hibernate so từng field với bản đó. Load 10.000 entity thì có thêm 10.000 bản sao trong heap. Với readOnly, cả bản sao lẫn bước so sánh đều bỏ được. Entity vẫn nằm trong persistence context, nên danh sách lớn vẫn cần phân trang.

## 3. Đọc replica cần `AbstractRoutingDataSource`

Routing DataSource gọi `TransactionSynchronizationManager.isCurrentTransactionReadOnly()` để chọn primary hay replica. Bọc nó trong `LazyConnectionDataSourceProxy`, để connection chỉ được lấy khi có câu SQL đầu tiên, lúc cờ readOnly đã đặt xong. Thiếu lớp bọc này, transaction readOnly vẫn có thể vào primary.

## Câu hỏi nối tiếp

- **Method readOnly được gọi từ method ghi?** Nó nhập transaction bên ngoài (`REQUIRED`), cờ readOnly bị bỏ qua.
- **Đặt ở đâu cho gọn?** `@Transactional(readOnly = true)` ở class service, method ghi khai lại `@Transactional`; `SimpleJpaRepository` của Spring Data cũng làm vậy.
- **Bẫy:** Dùng readOnly làm hàng rào chặn ghi thì lỗi sửa entity sẽ không ai thấy, chỉ có dữ liệu không được lưu. Xem thêm [dirty checking và flush](https://steelreed.com/interview/jpa-hibernate/jpa-dirty-checking-flush-commit/).
