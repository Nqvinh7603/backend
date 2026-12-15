## Tóm tắt

Lúc 05:12 UTC ngày 03/12, pricing-service v2.14.0 (PROMO-482, giá khuyến mãi theo phân khúc khách) lên production. Bản này thêm `customerId` vào khóa của cache báo giá trong bộ nhớ, một `ConcurrentHashMap` không giới hạn kích thước và không bao giờ xóa entry hết hạn. Mỗi pod thêm khoảng 15 000 entry mỗi phút, old gen tăng 29 MB/phút cho tới khi đầy heap 1,5 GB; sau khoảng 39 phút Full GC dày dần, pod chết vì `OutOfMemoryError` (hai pod bị kernel OOMKilled trước). Pod khởi động lại rồi chết tiếp sau 40 phút. Mỗi đợt restart, 4–7% request lấy giá thất bại; giữa các đợt p99 lên 2 s. Rollback về 2.13.4 lúc 06:41 thì hết.

## Diễn biến (UTC)

| Giờ | Sự kiện |
| --- | --- |
| 02/12 16:20 | Platform hạ `MaxRAMPercentage` 80 → 75 cho mọi service JVM (heap 1638 → 1536 MB); bản 2.13.4 chạy 12 giờ với old gen phẳng 420 MB |
| 05:12 | Deploy v2.14.0; hit rate của cache báo giá tụt từ 94% xuống 22%, số lần gọi price-engine từ 120/s lên khoảng 1 600/s |
| 05:15 | Old gen sau GC bắt đầu tăng khoảng 29 MB/phút; p99 của price-engine tăng 40 → 95 ms (cảnh báo `Slow call`) |
| 05:45 | Heap đầy 85%: G1 Full GC 1–3 s, GC chiếm 10–30% thời gian, p99 trên 1,5 s |
| 05:49–05:54 | Đợt một: 4 pod `OutOfMemoryError: Java heap space` (ghi heap dump, exit 3), 2 pod OOMKilled (exit 137); 5xx lên tới 7% |
| 05:56 | Alert PricingPodsRestarting (SEV2) bắn |
| 05:58 | On-call nhận INC-2457 |
| 06:02–06:07 | Loại trừ: lưu lượng chỉ tăng 2% so với tuần trước; cờ JVM hôm qua (bản 2.13.4 vẫn phẳng với cờ đó); p99 price-engine 92 ms vẫn trong SLO |
| 06:09 | Mở heap dump của pod 2xkq (ghi lúc 05:51) bằng Eclipse MAT |
| 06:24 | MAT: một `ConcurrentHashMap` trong `PriceService.cache` giữ 1,12 GB, 589 214 entry, 452 870 `customerId` khác nhau trong khóa, 63% đã hết hạn |
| 06:29–06:34 | Đợt restart thứ hai, đúng như tính từ tốc độ tăng |
| 06:38 | Bắt đầu rollback về 2.13.4 (tắt giá PROMO-482) |
| 06:41 | 6/6 pod chạy 2.13.4; hit rate về 94% sau 5 phút, old gen phẳng |
| 06:52 | Alert tự đóng |
| +1 ngày | v2.14.1: khóa (sku, currency, segment) + giới hạn LRU 10 000 entry; bật lại PROMO-482 |

## Nguyên nhân gốc

Một báo giá chỉ phụ thuộc `(sku, currency, segment)`: đó là toàn bộ tham số của `PriceEngineClient.quote()`. Để chắc rằng giá khuyến mãi GOLD không bao giờ hiện cho khách khác, PROMO-482 đưa `customerId` vào `PriceKey` thay vì phân khúc. Cache chuyển từ một entry cho mỗi (SKU, tiền tệ), khoảng 58 000 mỗi pod, sang một entry cho mỗi (SKU, tiền tệ, khách): với 2,1 triệu khách, không gian khóa coi như vô hạn.

Cache vốn đã không có giới hạn từ trước: `ConcurrentHashMap` với TTL chỉ kiểm khi đọc, không bao giờ khi ghi, nên entry hết hạn nằm lại tới khi đúng khóa đó được hỏi lần nữa. Điều này vô hại khi danh mục sản phẩm tự giới hạn số khóa. Với khóa theo từng khách, phần lớn entry được ghi một lần rồi không bao giờ được đọc: hit rate 22%, mỗi pod thêm khoảng 250 entry mới mỗi giây, mỗi entry 1,9 KB (báo giá 8 dòng chi tiết, khóa, node của map). 15 000 entry/phút × 1,9 KB ≈ 29 MB/phút; từ mức nền 330 MB, heap 1536 MB đầy sau khoảng 40 phút, đúng chu kỳ restart.

Các "nghi phạm giả" đều có lý do để bị nghi: cờ JVM làm heap nhỏ đi từ hôm trước (nhưng chỉ làm OOM đến sớm khoảng 4 phút), price-engine chậm hơn (vì bị gọi nhiều gấp 13 lần), và hai pod bị kernel OOMKilled thay vì ném lỗi (RSS vượt 2 GiB trong lúc Full GC liên tục).

## Cách sửa

Khóa cache theo đúng những gì giá phụ thuộc, và giới hạn kích thước:

```java
record PriceKey(String sku, String currency, Segment segment) { }

private final Map<PriceKey, CachedQuote> cache = new LinkedHashMap<>(1024, 0.75f, true) {
    @Override protected boolean removeEldestEntry(Map.Entry<PriceKey, CachedQuote> eldest) {
        return size() > MAX_ENTRIES;            // 10 000 ≈ 17 MB
    }
};
// get/put trong synchronized (cache); lời gọi price-engine nằm ngoài lock; vẫn kiểm TTL khi đọc
```

Chỉ sửa khóa thì hit rate trở lại (4 phân khúc thay vì 2,1 triệu khách) nhưng cache vẫn vô hạn: 48 000 SKU × 3 tiền tệ × 4 phân khúc × 1,9 KB ≈ 1,1 GB nếu có ai đó quét hết danh mục. Chỉ thêm giới hạn thì hết OOM nhưng hit rate còn 3% và price-engine vẫn chịu tải gấp 13 lần. Cần cả hai. Trên production nên dùng thư viện (Caffeine: `maximumSize(10_000).expireAfterWrite(60s)`, W-TinyLFU, có sẵn metric).

## Phòng ngừa

- Luật: mọi cache trong tiến trình đều có kích thước tối đa và thời hạn, export số entry, hit rate và số lần evict; review kiểm tra khóa chỉ chứa những gì giá trị phụ thuộc.
- Alert khi old gen sau GC tăng liên tục 15 phút và khi hit rate dưới 80%: cả hai đã đổi trong 3 phút sau deploy, 34 phút trước lần OOM đầu tiên.
- Canary theo dõi heap sau GC và hit rate, không chỉ tỉ lệ lỗi: 10 phút canary trông vẫn khỏe.
- Giữ `HeapDumpOnOutOfMemoryError` và thư mục `/dumps` ghi được: heap dump chốt nguyên nhân trong 15 phút.

## Phỏng vấn: "Kể về một sự cố bạn từng xử lý"

**Tình huống**: sau một bản deploy khuyến mãi, pricing service chết vì OutOfMemoryError cứ 40 phút một lần, mỗi đợt restart trang giá lại lỗi. **Nhiệm vụ**: tôi trực on-call; phải chặn vòng restart và tìm thứ đang làm đầy heap. **Hành động**: old gen sau GC tăng tuyến tính từ lúc deploy và không bao giờ giảm, tức là dữ liệu còn sống chứ không phải chuyện tinh chỉnh GC; cờ JVM đổi hôm trước và dịch vụ phía sau chậm hơn chỉ là nghi phạm giả. Tôi mở heap dump ghi lúc OOM đầu tiên bằng MAT: một ConcurrentHashMap giữ 1,12 GB, khóa theo mã khách. Chúng tôi rollback, rồi sửa khóa về phân khúc của khách và giới hạn cache bằng LRU. **Kết quả**: heap phẳng khoảng 430 MB, hit rate về 94%, tải lên price-engine giảm 13 lần; chúng tôi thêm alert cho số entry và hit rate, cùng luật mọi cache phải có giới hạn và TTL.

## Người phỏng vấn thường hỏi tiếp

- *Sao không tăng -Xmx?* Heap tăng tuyến tính 29 MB/phút; heap 3 GB chỉ chết sau 90 phút thay vì 40, và trong lúc đó Full GC còn dừng lâu hơn.
- *Sao TTL không cứu được?* TTL chỉ được kiểm khi đọc; entry không ai hỏi lại thì không bao giờ bị xóa. Hết hạn cần đi kèm evict khi ghi hoặc một lượt dọn, điều mà thư viện cache làm sẵn.
- *Sao không dùng WeakHashMap hay SoftReference?* Khóa weak biến mất sau mỗi lần GC nên hit rate sụp; soft reference chỉ bị dọn khi thiếu bộ nhớ, sau những lần Full GC dài, và không đoán trước được lúc nào. Giới hạn kích thước thì rõ ràng và test được.
- *Chọn kích thước thế nào?* Từ tập khóa nóng và ngân sách bộ nhớ: khoảng 10 000 entry đủ cho các SKU phổ biến theo tiền tệ và phân khúc (hit rate trên 90%) với khoảng 17 MB; đo kích thước entry bằng heap histogram, đừng đoán.
- *Sao hai pod bị exit 137 chứ không phải OutOfMemoryError?* Giới hạn của container tính RSS (heap + metaspace + thread + cấu trúc của GC); trong lúc Full GC liên tục, RSS vượt 2 GiB trước khi JVM kịp ném lỗi.
