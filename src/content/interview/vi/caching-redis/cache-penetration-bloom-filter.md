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

Request hỏi key không tồn tại thì cache không bao giờ hit, lần nào cũng xuống DB. Chữa bằng cache kết quả rỗng hoặc Bloom filter.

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
3. Bloom filter nói "không" mới chắc chắn.

## 1. Cache kết quả rỗng, TTL ngắn

`GET /products/999999999` hỏi sản phẩm không có. Redis miss, DB trả về rỗng nên code không cất gì. Gọi nghìn lần là DB chịu nghìn câu query.

Id âm hay sai định dạng thì trả 400 từ đầu. Id trông hợp lệ thì cất giá trị đánh dấu `"__NULL__"` với TTL 30–60 giây, lần sau Redis trả lời luôn. Nhớ xoá đánh dấu khi insert, nếu không bản ghi vừa tạo vẫn bị báo là không có.

## 2. Bloom filter chặn id không tồn tại

Nếu mỗi request một id bịa khác nhau, cách trên chỉ làm Redis đầy key rác. Dùng Bloom filter: một mảng bit và vài hàm hash. Có bit bằng 0 là chắc chắn không có. Tất cả bằng 1 thì mới là có thể có, phải hỏi tiếp cache rồi DB.

Ví dụ kiểm tra username lúc đăng ký:

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;               // chắc chắn chưa có
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

Với sai số 1%, mỗi phần tử tốn khoảng 9,6 bit, nên 100 triệu username hết chừng 120 MB.

## 3. Dùng RedisBloom cho nhiều instance

Filter trên nằm trong một JVM. Nhiều instance thì dùng chung RedisBloom với `BF.ADD` và `BF.EXISTS`, và insert bản ghi nào cũng `BF.ADD` theo. Bloom filter chuẩn không xoá được phần tử, cần xoá thì dùng Cuckoo filter hoặc dựng lại định kỳ.

## Câu hỏi nối tiếp

- **Filter báo username còn trống là đủ chưa?** Chưa. Hai người có thể đăng ký cùng lúc, phải có unique constraint ở DB.
- **Sai số 1% gây hại gì?** Khoảng 1% id bịa vẫn xuống DB, kết quả vẫn đúng.
- **Bẫy:** Thấy filter báo "có" là tin luôn. Như vậy một username chưa ai dùng vẫn có thể bị từ chối.
