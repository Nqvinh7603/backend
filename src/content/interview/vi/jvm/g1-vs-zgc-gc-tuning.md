---
status: hidden
title: "G1 và ZGC khác nhau thế nào, khi nào chọn ZGC và bạn tinh chỉnh GC những gì?"
level: senior
access: pro
order: 160
subtopic: jvm-internals
tier: extended
tags: [gc, g1, zgc, tuning]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, java-outofmemoryerror-types-memory-leak, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "Service heap 64 GB, cần p99 latency thấp, nhưng G1 có pause vài trăm ms. Lựa chọn hợp lý?"
  options:
    - "G1 với `-XX:MaxGCPauseMillis=1` để ép pause dưới 1 ms"
    - "Serial GC, vì một thread GC thì ít overhead và pause ngắn nhất"
    - "ZGC, vì nó không tốn CPU và không cần dư heap"
    - "ZGC: dời object concurrent, pause dưới 1 ms, tốn thêm CPU"
  answer: 3
  why: "ZGC làm gần hết việc concurrent, kể cả di chuyển object, nên pause dưới 1 ms bất kể heap; giá là CPU và heap dư. `MaxGCPauseMillis` chỉ là mục tiêu, G1 vẫn copy object stop-the-world."
  wrong:
    - "`MaxGCPauseMillis` chỉ là mục tiêu G1 cố đạt; nó vẫn copy object lúc stop-the-world nên không ép xuống 1 ms được."
    - "Serial GC dừng cả ứng dụng và dọn bằng một thread; với heap 64 GB pause còn dài hơn G1 nhiều."
    - "Chọn ZGC là đúng, nhưng lý do sai: nó tốn thêm CPU cho việc chạy concurrent và cần heap dư."
---

## Trả lời ngắn

G1 dọn heap theo từng region, lúc chép object phải dừng ứng dụng. ZGC làm gần hết việc khi ứng dụng vẫn chạy, dừng dưới 1 ms, đổi lại tốn CPU hơn.

```mermaid
flowchart TD
  S["Chọn GC"] --> P{"p99 latency quan trọng<br/>hoặc heap hàng chục GB?"}
  P -->|"Không"| G["G1 mặc định<br/>cân bằng"]
  P -->|"Có"| Z["ZGC<br/>pause dưới 1 ms"]
  Z --> C["Trả thêm CPU<br/>và heap dư"]
  G --> M["Đo GC log, JFR<br/>rồi mới chỉnh"]
  C --> M
```

**3 ý phải nói:**

1. G1 mặc định, cân bằng.
2. ZGC dừng dưới 1 ms, hợp heap lớn.
3. Đo trước; bớt tạo object có lợi nhất.

## 1. G1 dừng ứng dụng khi chép object, ZGC thì không

Dòng `Pause Young (Normal) (G1 Evacuation Pause)` trong log là lúc G1 dừng mọi thread để chép object còn sống. Nhiều object sống thì dừng lâu, thường vài chục tới vài trăm ms.

ZGC chép object khi ứng dụng vẫn chạy, pause thường dưới 1 ms dù heap lớn. Nó tốn thêm khoảng 5–15% CPU và cần heap dư.

Heap vài GB tới khoảng 32 GB thì cứ dùng G1. Heap lớn hơn, hoặc p99 quan trọng mà G1 dừng quá lâu, thì thử `-XX:+UseZGC`.

## 2. Bật GC log trước khi chỉnh tham số

- `-Xlog:gc*:file=gc.log` cùng JFR: pause dài bao nhiêu, code nào tạo nhiều object.
- `-Xms` bằng `-Xmx` để heap không co giãn.
- `-XX:MaxRAMPercentage` trong container, thay cho số cứng.
- `-XX:MaxGCPauseMillis` chỉ là mục tiêu; đặt quá thấp thì G1 dọn liên tục.

## 3. Humongous object chiếm region riêng trong G1

Heap 4 GB được chia thành khoảng 2.048 region, mỗi region 2 MB. Mảng từ nửa region (1 MB) là humongous, vào thẳng old gen, gây phân mảnh và có thể dẫn tới full GC. Nên đọc file theo từng phần thay vì nạp hết vào một `byte[]`.

## Câu hỏi nối tiếp

- **G1 có luôn là mặc định?** Từ JDK 27 thì có; trước đó, máy dưới 2 CPU hoặc 1792 MB dùng Serial.
- **Parallel GC dùng khi nào?** Job chạy lô cần throughput, chấp nhận dừng lâu.
- **ZGC trên Java 25 có mấy chế độ?** Chỉ còn generational.
- **Bẫy:** Chuyển sang ZGC mà để heap quá sát thì ứng dụng cấp phát nhanh hơn tốc độ dọn, thread vẫn phải chờ (`Allocation Stall`).
