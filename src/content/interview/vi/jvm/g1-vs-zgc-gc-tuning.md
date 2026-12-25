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

**G1** (mặc định) dọn heap theo từng ô, lúc chép object vẫn **dừng ứng dụng**. **ZGC** làm gần hết việc **song song**, dừng **dưới 1 ms**, đổi lại tốn CPU hơn.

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
3. Đo trước; bớt tạo object là thắng lớn.

## 1. G1 và ZGC khác nhau thế nào?

Giống dọn nhà: G1 bắt cả nhà ra ngoài vài phút để dọn, ZGC dọn trong lúc mọi người vẫn sinh hoạt.

| Tiêu chí | G1 | ZGC |
|---|---|---|
| Dừng (pause) | vài chục tới vài trăm ms | thường dưới 1 ms |
| CPU | tốt | tốn thêm khoảng 5–15% |
| Heap hợp | vài GB tới ~32 GB | tới nhiều TB |
| Bật | từ JDK 27 luôn mặc định; tới JDK 26 chỉ khi có ≥ 2 CPU và ≥ 1792 MB, nhỏ hơn là Serial | `-XX:+UseZGC` |

Pause của G1 tăng theo lượng object còn sống phải chép.

## 2. Nên chỉnh những gì?

- **`-Xms` bằng `-Xmx`**: heap không co giãn, dễ đoán.
- **Bật log**: `-Xlog:gc*:file=gc.log` và đo bằng JFR trước khi đổi gì.
- **Container**: `-XX:MaxRAMPercentage` thay số cứng.
- **`MaxGCPauseMillis`** đừng đặt quá thấp, G1 sẽ dọn liên tục.

## 3. Humongous object là gì?

Object lớn hơn nửa region (mảng vài MB) được cấp riêng ở old gen, gây phân mảnh và có thể gây full GC. Sửa: đọc dữ liệu theo từng phần (chunk) thay vì một buffer khổng lồ.

## Câu hỏi nối tiếp

- **Parallel GC dùng khi nào?** Job chạy lô cần throughput cao nhất, chấp nhận dừng lâu.
- **ZGC trên Java 25 có mấy chế độ?** Chỉ còn generational (chia young/old).
- **Bẫy:** "ZGC không dừng nên luôn tốt hơn." Cấp phát nhanh hơn tốc độ dọn thì thread bị chặn; throughput cũng thấp hơn G1.
