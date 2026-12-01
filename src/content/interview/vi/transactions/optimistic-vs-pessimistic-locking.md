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
---

## Trả lời ngắn

**Pessimistic locking** giả định xung đột sẽ xảy ra nên **khoá trước khi đọc** (`SELECT ... FOR UPDATE`); **optimistic locking** giả định xung đột hiếm: **không khoá**, chỉ **kiểm `version` lúc ghi**. Chọn theo **mức tranh chấp**.

```mermaid
flowchart TD
  Q{"Tranh chấp trên dòng?"} -->|"thấp, hoặc qua nhiều request"| O["Optimistic<br/>kiểm version khi ghi"]
  Q -->|"cao, ít dòng nóng"| P["Pessimistic<br/>SELECT ... FOR UPDATE"]
  Q -->|"bộ đếm nóng, flash sale"| U["UPDATE nguyên tử<br/>WHERE stock > 0"]
```

**3 ý phải nói:**

1. **Pessimistic** khoá trước, người khác chờ; **optimistic** không khoá, **0 dòng là xung đột** thì retry hoặc báo người dùng.
2. Form sửa qua nhiều request chỉ dùng được **optimistic** (không giữ khoá qua HTTP); flash sale 1.000 req/s vào một SKU thì optimistic có thể làm **90% request thất bại**.
3. **`synchronized` không thay được**: chỉ khoá trong một JVM; **ranh giới đúng của tính đúng đắn là database**.

## 1. Hai cách khác nhau thế nào?

| Tiêu chí | Optimistic | Pessimistic |
|---|---|---|
| Cơ chế | Kiểm version khi ghi | Khoá dòng khi đọc |
| Xung đột thấp | Gần như miễn phí | Tốn khoá, phải chờ |
| Xung đột cao | Retry liên tục, lãng phí | Xếp hàng có trật tự |
| Qua nhiều request (form sửa) | Được, version gửi kèm | Không, không giữ khoá qua HTTP được |
| Rủi ro | Lỗi phải xử lý ở UI/retry | Deadlock, giữ connection |

## 2. Ví dụ có số liệu?

- **Sửa hồ sơ khách hàng**: mỗi bản ghi vài lần sửa mỗi ngày, xác suất hai người sửa cùng lúc gần 0 → optimistic.
- **Flash sale**: 1.000 request/giây vào một SKU. Optimistic có thể làm **90% request thất bại** và retry dồn dập. Dùng UPDATE nguyên tử:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;      -- khoá dòng ngắn trong chính câu UPDATE
```

Hoặc pessimistic, hoặc xếp hàng.

## 3. Sao không dùng `synchronized`?

Nó chỉ khoá **trong một JVM**. 3 instance là 3 khoá độc lập; còn job, admin tool, service khác cùng ghi. **Ranh giới đúng của tính đúng đắn là database.**

## Câu hỏi nối tiếp

- **UPDATE nguyên tử có điều kiện thuộc loại nào?** Dùng khoá dòng ngắn của chính câu UPDATE; thường là lựa chọn tốt nhất cho bộ đếm.
- **Trả lời "tuỳ trường hợp" có đủ không?** Không; nêu con số tranh chấp và chi phí retry.
- **Kết hợp được không?** Được: optimistic cho luồng sửa thường, pessimistic cho vài điểm nóng.
- **Bẫy:** "Optimistic luôn nhanh hơn vì không khoá." Dưới tranh chấp cao, retry làm nó chậm hơn.
