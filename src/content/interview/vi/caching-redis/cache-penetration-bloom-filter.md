---
title: "Cache penetration là gì, cache null và Bloom filter giải quyết nó thế nào?"
level: mid
access: pro
order: 330
subtopic: cache-failures
tags: [cache-penetration, bloom-filter]
posts: [su-co-cache-avalanche-breakdown-penetration, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-avalanche-breakdown, redis-distributed-rate-limiter]
quiz:
  question: "Bloom filter chứa mọi id sản phẩm. Request hỏi id 42 và filter trả lời là có thể có. Kết luận đúng là gì?"
  options:
    - "Id 42 chắc chắn có trong DB, trả luôn không cần hỏi cache"
    - "Id 42 chắc chắn không có, trả 404 ngay"
    - "Có thể là false positive, vẫn phải hỏi cache rồi DB"
    - "Filter bị lỗi, vì Bloom filter chỉ trả lời chắc chắn có hoặc không"
  answer: 2
  why: "Bloom filter chỉ chắc chắn khi trả lời không; trả lời có thể có là false positive được, nên vẫn đi tiếp qua cache rồi DB. Nó chặn id bịa, chứ không thay được việc tra DB."
  wrong:
    - "Bloom filter có false positive: báo có thể có nhưng id vẫn có thể không tồn tại. Nó cũng không giữ dữ liệu để trả."
    - "Bloom filter chỉ chắc chắn khi trả lời không có. Ở đây nó trả lời có thể có, nên chưa được trả 404."
    - "Có thể có chính là câu trả lời bình thường của Bloom filter. Nó không bao giờ khẳng định chắc chắn có."
---

## Trả lời ngắn

**Penetration**: request hỏi **key không tồn tại**, cache không bao giờ hit nên **mọi request xuống DB**. Chữa bằng **cache kết quả rỗng** hoặc **Bloom filter**.

```mermaid
flowchart TD
  R["Request theo id"] --> V["Kiểm tra đầu vào"]
  V --> B{"Bloom filter?"}
  B -->|"chắc chắn không"| N["Trả không tồn tại"]
  B -->|"có thể có"| C["Cache, miss thì DB"]
  C -->|"DB không có"| S["Cache rỗng, TTL ngắn"]
```

**3 ý phải nói:**

1. Kiểm tra đầu vào trước tiên.
2. Cache kết quả rỗng 30–60 giây.
3. Bloom filter nói "không" mới là chắc chắn.

## 1. Cache kết quả rỗng thế nào?

Giống quầy thông tin dán sẵn "không có người tên X": khỏi chạy vào kho tìm mỗi lần bị hỏi.

Lưu một giá trị đánh dấu (`"__NULL__"`) với TTL 30–60 giây. Rủi ro: id bịa vô hạn làm đầy cache bằng key rác; bản ghi tạo sau đó vẫn bị báo "không có" tới hết TTL, nên **xoá đánh dấu khi insert**.

## 2. Bloom filter hoạt động ra sao?

Một mảng bit và vài hàm hash: có bit nào là 0 thì **chắc chắn không có**; mọi bit là 1 thì chỉ là **có thể có**.

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;               // chắc chắn chưa có
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

Sai số 1% chỉ tốn khoảng 9,6 bit mỗi phần tử: 100 triệu username khoảng 120 MB.

## 3. Chạy nhiều instance thì dùng gì?

RedisBloom (`BF.ADD`, `BF.EXISTS`). Bloom chuẩn không xoá được phần tử: dùng Cuckoo filter hoặc dựng lại định kỳ.

## Câu hỏi nối tiếp

- **Chặn sớm nhất ở đâu?** Kiểm tra đầu vào: id âm, sai định dạng thì trả 400.
- **Kiểm tra username trống có đủ không?** Không, unique constraint ở DB mới là chốt chặn thật khi đăng ký.
- **Bẫy:** "Bloom filter nói 'có' là chắc chắn có." Nó chỉ chắc khi nói "không".
