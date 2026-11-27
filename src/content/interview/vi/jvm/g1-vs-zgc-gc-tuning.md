---
title: "G1 và ZGC khác nhau thế nào, khi nào chọn ZGC và bạn tinh chỉnh GC những gì?"
level: senior
access: pro
order: 70
tags: [gc, g1, zgc, tuning]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, java-outofmemoryerror-types-memory-leak, jvm-rss-vs-xmx-kubernetes-memory]
---

## Trả lời ngắn

G1 (mặc định từ Java 9) chia heap thành các region 1–32 MB, thu gom theo thế hệ và ưu tiên region nhiều rác nhất để đạt mục tiêu pause (`MaxGCPauseMillis`, mặc định 200 ms); phần evacuation (copy object) vẫn stop-the-world nên pause tăng theo lượng object sống. ZGC làm gần như mọi việc concurrent, kể cả di chuyển object, nhờ colored pointer và load barrier, nên pause dưới 1 ms gần như không phụ thuộc kích thước heap. Đổi lại ZGC tốn thêm CPU và cần headroom heap. Chọn ZGC (Generational ZGC, Java 21+) khi p99 latency quan trọng hoặc heap lớn hàng chục GB trở lên; G1 vẫn là lựa chọn cân bằng cho đa số service.

## Giải thích sâu

| | G1 | ZGC (generational) |
|---|---|---|
| Pause | vài chục tới vài trăm ms | thường dưới 1 ms |
| Throughput | tốt | tốn thêm khoảng 5–15% CPU |
| Heap phù hợp | vài GB tới ~32 GB | tới nhiều TB |
| Bật | mặc định | `-XX:+UseZGC` (Java 23 mặc định generational; từ JDK 24 chỉ còn chế độ generational) |

### Humongous object trong G1
Object lớn hơn nửa region (ví dụ mảng 3 MB với region 4 MB) được cấp phát thẳng vào một hoặc nhiều region liên tục ở old gen. Hệ quả: lãng phí phần đuôi region, gây phân mảnh, khó tìm vùng liên tục, có thể kích hoạt full GC dù heap còn trống. Phát hiện qua log `-Xlog:gc+humongous`; xử lý bằng `-XX:G1HeapRegionSize` lớn hơn hoặc tránh mảng/buffer khổng lồ (đọc stream theo chunk).

### Những gì thực sự nên chỉnh
- `-Xms` bằng `-Xmx` cho server: tránh resize heap và giúp hành vi dự đoán được; kết hợp `-XX:+AlwaysPreTouch` nếu startup cho phép.
- Chọn GC và `MaxGCPauseMillis` hợp lý, đừng đặt quá thấp (G1 sẽ thu nhỏ young gen và GC liên tục).
- Bật log: `-Xlog:gc*:file=gc.log:time,uptime`; đo bằng GC log, JFR trước khi chỉnh.
- Trong container dùng `-XX:MaxRAMPercentage` thay cho số cứng.
Đa số "tuning" hiệu quả nhất là giảm allocation rate trong code.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ghi điểm: nêu số liệu thật, ví dụ chuyển sang ZGC giảm p99 GC pause từ 150 ms xuống 1 ms nhưng CPU tăng 8%.
- Nối tiếp: "Parallel GC dùng khi nào?" → batch job cần throughput tối đa, chấp nhận pause dài.
- Shenandoah là lựa chọn pause thấp tương tự trong bản build của Red Hat/OpenJDK.
- **Hiểu lầm thường gặp:** ZGC "không có pause nên luôn tốt hơn". Nếu allocation vượt tốc độ thu gom, ZGC sẽ stall thread cấp phát; throughput cũng thấp hơn G1.
