---
title: "G1 và ZGC khác nhau thế nào, khi nào chọn ZGC và bạn tinh chỉnh GC những gì?"
level: senior
access: pro
order: 140
subtopic: jvm-internals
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
---

## Trả lời ngắn

**G1** (mặc định từ Java 9) chia heap thành **region** (JVM tự chọn 1–32 MB; từ JDK 18 `-XX:G1HeapRegionSize` đặt được tới 512 MB), ưu tiên region **nhiều rác nhất**, nhưng phần copy object vẫn **stop-the-world**. **ZGC** làm gần như mọi việc **concurrent**, kể cả di chuyển object, nên **pause dưới 1 ms**; đổi lại tốn thêm CPU và cần dư heap.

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

1. **G1**: mặc định, cân bằng; pause tăng theo lượng **object sống**; **humongous object** gây phân mảnh.
2. **ZGC**: pause **dưới 1 ms** bất kể heap; chọn khi **p99 latency** quan trọng hoặc heap hàng chục GB.
3. **Đo trước** (GC log, JFR), chỉnh sau; **giảm allocation** là thắng lớn nhất.

## 1. G1 và ZGC khác nhau thế nào?

| Tiêu chí | G1 | ZGC (generational) |
|---|---|---|
| Pause | vài chục tới vài trăm ms | thường dưới 1 ms |
| Throughput | tốt | tốn thêm khoảng 5–15% CPU |
| Heap phù hợp | vài GB tới ~32 GB | tới nhiều TB |
| Cơ chế | region + evacuation stop-the-world | colored pointer + load barrier |
| Bật | mặc định | `-XX:+UseZGC` |

Pause của G1 **tăng theo lượng object còn sống** phải copy. Mục tiêu pause là `MaxGCPauseMillis`, mặc định 200 ms.

## 2. Humongous object trong G1 là gì?

Object **lớn hơn nửa region** (ví dụ mảng 3 MB với region 4 MB) được cấp thẳng vào một hoặc nhiều region liên tục ở old gen.

- **Hậu quả**: lãng phí phần đuôi region, phân mảnh, khó tìm vùng liên tục, có thể gây full GC dù heap còn trống.
- **Phát hiện**: log `-Xlog:gc+humongous`.
- **Xử lý**: `-XX:G1HeapRegionSize` lớn hơn, hoặc tránh buffer khổng lồ (đọc stream theo chunk).

## 3. Thực sự nên chỉnh những gì?

- **`-Xms` bằng `-Xmx`** cho server: tránh resize heap, hành vi dự đoán được; thêm `-XX:+AlwaysPreTouch` nếu startup cho phép.
- **`MaxGCPauseMillis` hợp lý**: đặt quá thấp thì G1 thu nhỏ young gen và GC liên tục.
- **Bật log**: `-Xlog:gc*:file=gc.log:time,uptime`; đo bằng GC log và JFR trước khi chỉnh.
- **Container**: dùng `-XX:MaxRAMPercentage` thay số cứng.

Tuning hiệu quả nhất thường là **giảm allocation rate** (tốc độ cấp phát) trong code.

## Câu hỏi nối tiếp

- **Kể số liệu thế nào?** Ví dụ: chuyển sang ZGC giảm p99 GC pause từ 150 ms xuống 1 ms, CPU tăng 8%.
- **Parallel GC dùng khi nào?** Batch job cần throughput tối đa, chấp nhận pause dài.
- **Còn lựa chọn pause thấp nào?** Shenandoah, có trong bản build của Red Hat/OpenJDK.
- **Bẫy:** "ZGC không có pause nên luôn tốt hơn." Allocation vượt tốc độ thu gom thì ZGC stall (chặn) thread cấp phát; throughput cũng thấp hơn G1.

::::deep[Phiên bản Generational ZGC]
- Generational ZGC có từ Java 21.
- Java 23 ([JEP 474](https://openjdk.org/jeps/474)): `-XX:+UseZGC` mặc định chạy chế độ generational.
- Từ JDK 24 ([JEP 490](https://openjdk.org/jeps/490)): chế độ non-generational bị gỡ, chỉ còn generational.
::::
