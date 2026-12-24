---
status: hidden
title: "Sinh ID duy nhất cho hệ thống nhiều máy: UUID, sequence của DB hay Snowflake, và đồng hồ chạy lùi thì sao?"
level: mid
access: pro
order: 260
subtopic: building-blocks
tags: [distributed-id, snowflake, uuid, clock-skew]
posts: [sharding-chon-shard-key-va-resharding]
related: [uuid-vs-auto-increment-primary-key, shard-key-selection-cross-shard-queries, design-url-shortener]
quiz:
  question: "Service sinh ID kiểu Snowflake. NTP chỉnh đồng hồ máy lùi 5 ms. Nên xử lý thế nào?"
  options:
    - "Bỏ qua: số đếm 12 bit đã đủ chống trùng"
    - "Chuyển sang UUIDv4 trong 5 ms đó rồi quay lại"
    - "Chờ tới khi đồng hồ vượt mốc cũ; lùi nhiều thì báo lỗi"
    - "Dùng giờ của DB thay cho giờ máy cho mọi ID"
  answer: 2
  why: "Đồng hồ lùi thì có thể sinh lại ID đã cấp trong mili giây cũ. Snowflake nhớ mốc cuối: lùi ít thì chờ, lùi nhiều thì từ chối và báo động. Số đếm chỉ chống trùng trong một mili giây, không chống thời gian lặp lại."
  wrong:
    - "Số đếm chỉ phân biệt các ID trong cùng một mili giây. Mili giây lặp lại thì số đếm chạy lại từ đầu và cấp trùng ID cũ."
    - "UUIDv4 là 128 bit ngẫu nhiên, không vừa cột 64 bit và không tăng theo thời gian như các ID còn lại."
    - "Mỗi ID thêm một lần gọi DB thì mất lợi thế sinh ID tại chỗ, và đồng hồ DB cũng có thể bị chỉnh lùi."
---

## Trả lời ngắn

Cần ID **duy nhất toàn cục**, **tăng theo thời gian** để index không bị chèn lung tung. **Snowflake** ghép thời gian, mã máy, số đếm vào 64 bit.

```mermaid
flowchart TD
  A["41 bit: mili giây"] --> B["10 bit: mã máy"]
  B --> C["12 bit: số đếm"]
  C --> D["ID 64 bit tăng dần<br/>1 bit dấu để trống"]
```

**3 ý phải nói:**

1. Sequence một DB: gọn nhưng nghẽn.
2. UUIDv7, Snowflake: sinh tại chỗ, tăng dần.
3. Đồng hồ lùi: chờ hoặc từ chối.

## 1. Ba lựa chọn so thế nào?

Giống phát số thứ tự: một quầy phát (sequence) thì xếp hàng; mỗi quầy tự in số kèm mã quầy (Snowflake) thì khỏi hỏi ai.

| Cách | Mạnh | Yếu |
| --- | --- | --- |
| Sequence DB | ngắn, liền nhau | phụ thuộc một DB |
| UUIDv4 | sinh ở đâu cũng được | ngẫu nhiên, chậm insert |
| UUIDv7 | tăng theo giờ | 128 bit |
| Snowflake | vừa một `long` | cần cấp mã máy |

## 2. Một máy sinh được bao nhiêu?

12 bit số đếm = **4.096 ID mỗi mili giây** mỗi máy; hết thì chờ mili giây sau. 41 bit thời gian đủ ~69 năm.

## 3. Đồng hồ lùi xử lý thế nào?

- Nhớ `lastTimestamp`; lùi vài ms thì **chờ**, lùi nhiều thì **ném lỗi, báo động**.
- Mã máy cấp qua cấu hình hoặc lease (thuê có hạn) trong Redis; hai máy trùng mã là trùng ID.

## Câu hỏi nối tiếp

- **Lộ số đơn mỗi ngày?** ID tăng đều thì đoán được; ID công khai nên dùng mã khác.
- **Muốn số liền không hở?** Chỉ sequence một DB làm được.
- **Bẫy:** "`currentTimeMillis()` cộng random là đủ." Hai máy cùng mili giây vẫn có thể trùng.
