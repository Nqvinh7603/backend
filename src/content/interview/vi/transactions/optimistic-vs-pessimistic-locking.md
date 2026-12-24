---
title: "Optimistic và pessimistic locking khác nhau thế nào? Khi nào dùng cái nào?"
level: mid
access: pro
order: 320
subtopic: concurrency-control
tags: [optimistic-locking, pessimistic-locking, concurrency]
posts: [optimistic-va-pessimistic-locking, transaction-isolation-locking, orm-va-jpa-phan-2]
related: [optimistic-locking-version-column, jpa-lock-mode-types-pessimistic-write, lost-update-write-skew-serializable]
quiz:
  question: "Form sửa sản phẩm: người dùng mở form, 5 phút sau mới bấm lưu. Nên chống ghi đè lẫn nhau bằng gì?"
  options:
    - "`SELECT ... FOR UPDATE` lúc mở form, nhả khi lưu"
    - "`synchronized` trên service để mỗi lúc một người sửa"
    - "Đặt isolation SERIALIZABLE cho request lưu"
    - "Optimistic locking: gửi version theo form, lệch thì báo xung đột"
  answer: 3
  why: "Không thể giữ khoá DB qua nhiều request HTTP, nên form sửa qua nhiều request chỉ dùng được optimistic: kiểm version lúc ghi. SERIALIZABLE chỉ bảo vệ trong một transaction, còn lần đọc nằm ở request khác."
  wrong:
    - "Khoá dòng chỉ sống trong một transaction trên một connection, không giữ được qua hai request HTTP cách nhau 5 phút."
    - "`synchronized` nhả khi method trả về, tức chỉ che được một request, không che khoảng từ lúc mở form tới lúc lưu."
    - "SERIALIZABLE chỉ bảo vệ những gì đọc và ghi trong cùng transaction. Lần đọc cũ nằm ở request mở form từ 5 phút trước."
---

## Trả lời ngắn

**Pessimistic** **khoá trước khi đọc** (`FOR UPDATE`); **optimistic** **không khoá**, chỉ **kiểm version lúc ghi**. Chọn theo **mức contention**.

```mermaid
flowchart TD
  Q{"Tranh chấp trên dòng?"} -->|"thấp, hoặc qua nhiều request"| O["Optimistic<br/>kiểm version khi ghi"]
  Q -->|"cao, ít dòng nóng"| P["Pessimistic<br/>SELECT ... FOR UPDATE"]
  Q -->|"bộ đếm nóng, flash sale"| U["UPDATE nguyên tử<br/>WHERE stock > 0"]
```






**3 ý phải nói:**

1. Pessimistic khoá trước, người khác chờ.
2. Optimistic không khoá, xung đột thì retry.
3. Form sửa qua nhiều request chỉ dùng được optimistic.

## 1. Hai cách khác nhau thế nào?

Giống đặt bàn nhà hàng: pessimistic là gọi đặt trước (giữ chỗ chắc), optimistic là cứ tới, hết bàn thì đi chỗ khác.

| | Optimistic | Pessimistic |
|---|---|---|
| Cơ chế | Kiểm version khi ghi | Khoá dòng khi đọc |
| Ít contention | Gần như miễn phí | Tốn chờ khoá |
| Nhiều contention | Retry liên tục | Xếp hàng có trật tự |
| Qua nhiều request | Được | Không |

## 2. Ví dụ chọn thế nào?

- **Sửa hồ sơ khách**: hiếm khi hai người sửa cùng lúc → optimistic.
- **Flash sale** 1.000 request/giây vào một sản phẩm: optimistic làm phần lớn request thất bại. Dùng UPDATE nguyên tử:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;   -- 0 dòng = hết hàng
```

## 3. Sao không dùng `synchronized`?

Nó chỉ khoá **trong một JVM**. Chạy 3 instance là 3 khoá riêng, còn job và service khác cùng ghi. **Chỗ đảm bảo đúng là database.**

## Câu hỏi nối tiếp

- **Kết hợp được không?** Được: optimistic cho luồng thường, pessimistic cho vài điểm nóng.
- **UPDATE có điều kiện thuộc loại nào?** Khoá dòng ngắn trong chính câu UPDATE, tốt nhất cho bộ đếm.
- **Bẫy:** "Optimistic luôn nhanh hơn vì không khoá." Contention cao thì retry làm nó chậm hơn.
