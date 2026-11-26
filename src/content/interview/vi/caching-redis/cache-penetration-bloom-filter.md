---
title: "Cache penetration là gì, cache null và Bloom filter giải quyết nó thế nào?"
level: mid
access: free
order: 80
tags: [cache-penetration, bloom-filter]
posts: [su-co-cache-avalanche-breakdown-penetration, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-avalanche-breakdown, redis-distributed-rate-limiter]
---

## Trả lời ngắn

Penetration là khi request hỏi những key không tồn tại (id âm, id ngẫu nhiên do bot dò), cache không có gì để trả nên mọi request đều xuống DB. Hai cách chính: cache luôn kết quả "không tồn tại" với TTL ngắn, hoặc đặt Bloom filter phía trước để loại ngay các key chắc chắn không có.

## Giải thích sâu

### Cache null

Lưu một giá trị sentinel (`"__NULL__"`) với TTL ngắn (30–60 giây). Nhược điểm: kẻ tấn công dùng id ngẫu nhiên vô hạn sẽ làm đầy cache bằng key rác và đẩy key thật ra; và nếu sau đó bản ghi được tạo thì vẫn trả "không có" đến hết TTL (cần xoá sentinel khi insert).

### Bloom filter

Mảng m bit với k hàm hash. Thêm phần tử: bật k bit. Kiểm tra: nếu có bit nào là 0 thì chắc chắn không có; nếu cả k bit là 1 thì "có thể có". Không có false negative, chỉ có false positive. Với 1% false positive cần khoảng 9.6 bit/phần tử: 100 triệu username chỉ tốn khoảng 120 MB.

```java
BloomFilter<String> f = BloomFilter.create(
    Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;   // chắc chắn chưa có
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

Phân tán thì dùng RedisBloom (`BF.ADD`, `BF.EXISTS`). Bloom filter chuẩn không xoá được phần tử; cần Counting Bloom hoặc Cuckoo filter, hoặc rebuild định kỳ.

### Ví dụ API kiểm tra username công khai

Kết hợp: rate limit theo IP/thiết bị, Bloom filter để trả lời nhanh trường hợp "chưa có", query DB qua unique index chỉ cho trường hợp "có thể có", và cache kết quả ngắn hạn. Đừng dựa vào kết quả kiểm tra này để đảm bảo duy nhất; unique constraint ở DB mới là chốt chặn thật khi đăng ký.

## Mẹo trả lời / Câu hỏi nối tiếp

- Validate đầu vào trước tiên: id âm, sai định dạng thì trả 400, không cần chạm cache.
- Hỏi tiếp: Bloom filter cần nạp từ đâu? Từ DB lúc khởi động và cập nhật khi insert.
- Ý Senior: tính kích thước theo công thức `m = -n·ln(p)/(ln2)²` thay vì đoán.
- **Hiểu lầm thường gặp:** Bloom filter nói "có" là chắc chắn có. Nó chỉ chắc chắn khi nói "không".
