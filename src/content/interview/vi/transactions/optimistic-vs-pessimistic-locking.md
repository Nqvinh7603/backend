---
title: "Optimistic và pessimistic locking khác nhau thế nào? Khi nào dùng cái nào?"
level: mid
access: pro
order: 320
subtopic: concurrency-control
tags: [optimistic-locking, pessimistic-locking, concurrency]
posts: [optimistic-va-pessimistic-locking, transaction-isolation-locking, orm-va-jpa-phan-2]
related: [optimistic-locking-version-column, jpa-lock-mode-types-pessimistic-write, lost-update-write-skew-serializable]
---

## Trả lời ngắn

**Pessimistic locking** giả định xung đột sẽ xảy ra nên **khoá trước khi đọc** (`SELECT ... FOR UPDATE`), người khác phải chờ. **Optimistic locking** giả định xung đột hiếm: **không khoá**, chỉ kiểm tra lúc ghi bằng cột `version`; 0 dòng bị ảnh hưởng là xung đột, retry hoặc báo người dùng. Tranh chấp thấp, hoặc sửa qua nhiều request → **optimistic**; tranh chấp cao trên ít dòng nóng → **pessimistic**.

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

## Tóm tắt

- Pessimistic: khoá trước, người khác chờ.
- Optimistic: không khoá, kiểm version khi ghi.
- Tranh chấp thấp hoặc qua nhiều request: optimistic.
- Bộ đếm nóng: UPDATE nguyên tử có điều kiện.

## Câu hỏi nối tiếp

- **UPDATE nguyên tử có điều kiện thuộc loại nào?** Dùng khoá dòng ngắn của chính câu UPDATE; thường là lựa chọn tốt nhất cho bộ đếm.
- **Trả lời "tuỳ trường hợp" có đủ không?** Không; nêu con số tranh chấp và chi phí retry.
- **Kết hợp được không?** Được: optimistic cho luồng sửa thường, pessimistic cho vài điểm nóng.
- **Bẫy:** "Optimistic luôn nhanh hơn vì không khoá." Dưới tranh chấp cao, retry làm nó chậm hơn.
