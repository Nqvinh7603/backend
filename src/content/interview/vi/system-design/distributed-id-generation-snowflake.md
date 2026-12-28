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

Snowflake ghép mốc mili giây, mã máy và số đếm vào 64 bit. Mỗi máy tự sinh ID duy nhất, tăng theo thời gian nên index không bị chèn lung tung.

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

## 1. Hai DB cùng chạy sequence thì trùng ID

Bảng `orders` tách ra hai DB, mỗi bên đếm sequence từ 1, nên có hai đơn số 1001. Dùng chung một sequence thì hết trùng, nhưng mọi insert phụ thuộc một DB. UUIDv4 sinh ở đâu cũng được, đổi lại giá trị ngẫu nhiên làm insert rải khắp index.

Cột khoá là `long` thì chọn Snowflake. Chấp nhận 128 bit thì chọn UUIDv7, cũng tăng theo thời gian mà khỏi cấp mã máy.

## 2. Snowflake sinh tối đa 4.096 ID mỗi mili giây trên một máy

Số đếm 12 bit có 4.096 giá trị. Dùng hết thì chờ sang mili giây sau rồi đếm lại từ 0. Mã máy 10 bit đủ cho 1.024 máy, 41 bit thời gian đủ khoảng 69 năm.

## 3. Đồng hồ lùi làm Snowflake cấp lại ID cũ

NTP chỉnh đồng hồ lùi 5 ms thì mili giây cũ lặp lại và số đếm cũng chạy lại từ đầu. Code phải nhớ `lastTimestamp`: lùi vài ms thì chờ qua mốc cũ, lùi nhiều thì ném lỗi và báo động.

Hai máy trùng mã cũng sinh trùng ID, nên cấp mã qua cấu hình hoặc lease (thuê có hạn) trong Redis.

## Câu hỏi nối tiếp

- **ID tăng dần có lộ số đơn không?** Sequence thì có: đặt hai đơn cách nhau một ngày rồi trừ hai ID. Nên đưa khách một mã khác.
- **Cần số hoá đơn liền nhau thì sao?** Sequence vẫn hở số khi rollback. Dùng một dòng đếm, khoá và tăng trong cùng transaction.
- **Bẫy:** Ghép `currentTimeMillis()` với một số ngẫu nhiên vẫn trùng được khi hai máy sinh trong cùng mili giây.
