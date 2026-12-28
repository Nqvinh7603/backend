---
title: "AI tách hàm \"không đổi hành vi\" mà dữ liệu bị ghi dở: lỗi ở đâu và chặn thế nào?"
level: mid
access: pro
order: 730
subtopic: ai-written-code
tags: [spring, transactional, code-review, ai-generated-code, archunit]
posts: [duyet-code-ai-viet, orm-va-jpa-phan-2]
related: [transactional-self-invocation-rollback-rules, reviewing-ai-generated-pr]
quiz:
  question: "AI tách phần ghi DB sang method `@Transactional` mới và gọi qua `this.saveAll(...)` trong cùng class. Lỗi giữa chừng thì sao?"
  options:
    - "Rollback bình thường, vì annotation vẫn nằm trên method đó"
    - "Spring báo lỗi lúc khởi động vì gọi nội bộ method `@Transactional`"
    - "Transaction được mở hai lần lồng nhau nên rollback hai lần"
    - "Không có transaction: gọi qua `this` bỏ qua proxy, dữ liệu ghi dở"
  answer: 3
  why: "`@Transactional` chạy qua proxy; self-invocation đi thẳng vào object nên không có transaction nào được mở. Spring không báo lỗi gì, nên cần test ép lỗi giữa chừng và kiểm rollback."
  wrong:
    - "Annotation chỉ có tác dụng khi lời gọi đi qua proxy của Spring; gọi qua `this` thì nó bị bỏ qua."
    - "Spring không phát hiện self-invocation: ứng dụng khởi động bình thường và chạy không có transaction."
    - "Không có transaction nào được mở, nên chẳng có gì để rollback; các dòng đã ghi vẫn nằm lại."
---

## Trả lời ngắn

Thường là `@Transactional` bị chuyển sang method gọi qua `this`. Gọi vậy không qua proxy của Spring nên không có transaction, lỗi giữa chừng để lại dữ liệu dở.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy Spring"]
  P --> A["refund: mất annotation"]
  A -->|"this.applyRefund"| B["applyRefund: @Transactional"]
  B --> X["Không qua proxy,<br/>không transaction"]
```

**3 ý phải nói:**

1. Gọi qua `this` làm mất `@Transactional`.
2. Viết test ép lỗi giữa chừng trước khi refactor.
3. ArchUnit giữ luật cho cả người lẫn AI.

## 1. Gọi qua `this` làm mất transaction thế nào

Trước refactor, import năm đơn mà lỗi ở đơn thứ ba thì cả lô được rollback. Sau khi AI tách hàm, cũng lỗi đó mà database còn lại hai đơn đầu. Code mới trông như sau:

```java
public void importOrders(List<Order> orders) {
    validate(orders);
    this.saveAll(orders);   // gọi qua this: không qua proxy, không có transaction
}
@Transactional public void saveAll(List<Order> orders) { ... }
```

Spring mở transaction trong proxy bọc ngoài bean. `this` trỏ thẳng vào object bên trong, nên annotation trên `saveAll` không có tác dụng. Vòng lặp lưu từng đơn, mỗi lần lưu tự commit, hai đơn đầu vì thế nằm lại.

Đặt `@Transactional` lên `importOrders`, hoặc chuyển `saveAll` sang bean khác. Các ca tương tự có ở [Cạm bẫy của @Transactional](https://steelreed.com/interview/transactions/transactional-self-invocation-rollback-rules/).

## 2. Viết test rollback trước khi refactor

Cho repository ném lỗi ở đơn thứ ba, gọi `importOrders`, rồi đếm số đơn của lần import đó trong database. Phải bằng 0. Đừng đặt `@Transactional` lên chính test, vì transaction của test sẽ bọc luôn phần đang cần kiểm.

Test xanh với code cũ rồi mới cho AI tách hàm. Tách sai là nó đỏ ngay.

## 3. Cấm self-invocation bằng ArchUnit `ProxyRules`

`ProxyRules` của ArchUnit có luật cấm gọi method cùng class mang một annotation cho trước, truyền `Transactional.class` vào là dùng được. Thêm luật chỉ đặt `@Transactional` trên method `public` ở tầng service.

## Câu hỏi nối tiếp

- **Còn thay đổi nào trông vô hại mà cần soi?** Đổi thứ tự gọi, nuốt exception, thêm hay bỏ `@Async`, đổi kiểu trả về.
- **Spring có cảnh báo không?** Không, ứng dụng khởi động và chạy bình thường.
- **Bẫy:** Thấy test cũ vẫn xanh nên tin hành vi giữ nguyên. Bộ test chỉ đi đường thành công thì mất rollback cũng không test nào đỏ.
