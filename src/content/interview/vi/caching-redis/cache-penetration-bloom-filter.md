---
title: "Cache penetration là gì, cache null và Bloom filter giải quyết nó thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

**Penetration** là khi request hỏi **key không tồn tại** (id âm, id ngẫu nhiên do bot dò): cache không có gì để trả nên **mọi request đều xuống DB**. Chữa bằng **cache kết quả "không tồn tại"** với TTL ngắn, hoặc **Bloom filter** phía trước.

```mermaid
flowchart TD
  R["Request theo id"] --> V["Validate đầu vào"]
  V --> B{"Bloom filter?"}
  B -->|"chắc chắn không"| N["Trả không tồn tại"]
  B -->|"có thể có"| C["Cache, miss thì DB"]
  C -->|"DB không có"| S["Cache null, TTL ngắn"]
```

**3 ý phải nói:**

1. **Cache null** (sentinel) với TTL ngắn 30–60 giây; nhớ **xoá sentinel khi insert** bản ghi đó.
2. **Bloom filter**: "không" là chắc chắn, "có" chỉ là có thể; 1% false positive ≈ **9,6 bit mỗi phần tử**.
3. **Validate đầu vào trước tiên**: id sai format thì chặn luôn, khỏi chạm cache hay DB.

## 1. Cache giá trị null thế nào?

Lưu một **sentinel** (`"__NULL__"`) với TTL ngắn (30–60 giây).

- **Rủi ro 1**: kẻ tấn công dùng id ngẫu nhiên vô hạn sẽ **làm đầy cache bằng key rác**, đẩy key thật ra.
- **Rủi ro 2**: bản ghi được tạo sau đó vẫn bị báo "không có" tới hết TTL; phải **xoá sentinel khi insert**.

## 2. Bloom filter hoạt động ra sao?

Mảng m bit với k hàm hash.

- **Thêm**: bật k bit.
- **Kiểm**: có bit nào là 0 thì **chắc chắn không có**; cả k bit là 1 thì **"có thể có"**.
- **Không có false negative**, chỉ có false positive.

1% false positive cần khoảng **9,6 bit mỗi phần tử**: 100 triệu username chỉ tốn khoảng **120 MB**.

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;              // chắc chắn chưa có
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

## 3. Dùng Bloom filter phân tán có gì cần biết?

- **RedisBloom**: `BF.ADD`, `BF.EXISTS`.
- **Không xoá được phần tử** ở Bloom chuẩn: dùng Counting Bloom, Cuckoo filter, hoặc rebuild định kỳ.
- **Nạp từ DB** lúc khởi động, cập nhật khi insert.

## 4. API kiểm tra username công khai làm sao?

1. **Rate limit** theo IP/thiết bị.
2. **Bloom filter** trả lời nhanh trường hợp "chưa có".
3. **Query DB qua unique index** chỉ khi "có thể có".
4. **Cache kết quả** ngắn hạn.

Kết quả kiểm tra **không đảm bảo duy nhất**: unique constraint ở DB mới là chốt chặn thật khi đăng ký.

## Câu hỏi nối tiếp

- **Chặn sớm nhất ở đâu?** Validate đầu vào: id âm, sai định dạng thì trả 400, không chạm cache.
- **Tính kích thước Bloom thế nào?** `m = -n·ln(p)/(ln2)²`, không đoán.
- **Bẫy:** "Bloom filter nói 'có' là chắc chắn có." Nó chỉ chắc khi nói "không".
