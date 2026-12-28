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

Pessimistic khoá dòng ngay khi đọc (`FOR UPDATE`). Optimistic không khoá lúc đọc, chỉ kiểm version lúc ghi. Chọn theo mức tranh chấp trên dòng đó.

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

## 1. Pessimistic bắt người sau chờ, optimistic bắt người sau làm lại

Admin An và admin Bình cùng sửa sản phẩm 15. Dùng pessimistic, An chạy `SELECT ... FOR UPDATE` và giữ khoá dòng tới khi commit. Câu `FOR UPDATE` của Bình đứng chờ, sau đó đọc được giá trị mới. Dùng optimistic, cả hai đọc ngay; ai ghi sau thì version không còn khớp và phải đọc lại từ đầu.

Khoá dòng chỉ sống trong một transaction. An mở form rồi 5 phút sau mới bấm lưu là hai request, nên chỉ optimistic dùng được.

## 2. Chọn theo số người cùng ghi một dòng

Hồ sơ khách hàng hiếm khi có hai người sửa cùng lúc, nên chọn optimistic, lâu lâu mới phải retry. Một dòng nhiều người cùng ghi và cần tính toán giữa lúc đọc với lúc ghi thì chọn pessimistic, vì xếp hàng chờ đỡ tốn hơn retry liên tục.

Flash sale 1.000 request mỗi giây vào một sản phẩm thì gộp kiểm tra và ghi vào một câu:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;   -- 0 dòng = hết hàng
```

## 3. `synchronized` chỉ khoá trong một JVM

Chạy 3 instance là có 3 khoá riêng, hai request vào hai instance vẫn ghi đè nhau. Job và service khác không biết khoá này. Nên khoá hoặc kiểm version ở database, nơi mọi đường ghi đều đi qua.

## Câu hỏi nối tiếp

- **Kết hợp được không?** Được: optimistic cho luồng thường, pessimistic cho vài dòng nhiều người ghi.
- **UPDATE có điều kiện thuộc loại nào?** Database khoá dòng ngắn trong chính câu UPDATE, rất hợp với bộ đếm.
- **Bẫy:** Optimistic không giữ khoá lúc đọc nhưng chưa chắc nhanh hơn. Nhiều người cùng ghi một dòng thì phần lớn phải retry.
