---
status: hidden
title: "CPU đã có cache coherence, sao Java vẫn cần volatile? False sharing là gì?"
level: senior
access: pro
order: 270
subtopic: shared-state
tier: extended
tags: [cpu-cache, volatile, memory-model, performance]
posts: [bo-nho-ao-page-cache-va-jvm]
related: [jvm-runtime-memory-areas, java-high-cpu-hang-troubleshooting, volatile-happens-before]
quiz:
  question: "Hai thread, mỗi thread chỉ tăng field `long` của riêng mình, nhưng hai field nằm cạnh nhau trong cùng object. Benchmark chậm bất thường. Nguyên nhân khả dĩ nhất?"
  options:
    - "Race condition: hai thread ghi đè giá trị của nhau"
    - "Thiếu `volatile` nên JIT giữ biến trong thanh ghi"
    - "Hai thread tranh nhau monitor của object chứa field"
    - "False sharing: hai field chung một cache line 64 byte"
  answer: 3
  why: "Hai biến khác nhau nhưng chung cache line, mỗi lần ghi làm line bị chuyền qua lại giữa các core. Không có race vì mỗi thread ghi biến riêng, và không có lock nào; sửa bằng padding, `@Contended` hoặc `LongAdder`."
  wrong:
    - "Mỗi thread chỉ ghi field của riêng mình nên không ai ghi đè ai. Kết quả vẫn đúng, chỉ chậm."
    - "Giữ biến trong thanh ghi thì chỉ nhanh hơn. Thêm `volatile` còn làm mỗi lần ghi đắt hơn."
    - "Code không có `synchronized` nào, mà ghi field thường thì không lấy monitor."
---

## Trả lời ngắn

Phần cứng giữ nhất quán **cache line** nhưng không ngăn **JIT cache biến** hay **đổi thứ tự lệnh**, nên vẫn cần **`volatile`**. **False sharing**: hai biến khác nhau **chung một cache line**.

```mermaid
flowchart TD
  C1["Core 1 ghi a"] -->|"invalidate"| L["Cache line 64 byte<br/>chứa cả a và b"]
  C2["Core 2 ghi b"] -->|"invalidate"| L
  L --> P["Line chuyền qua lại<br/>giữa các core"]
  P -->|"sửa"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 ý phải nói:**

1. `volatile` lo visibility và thứ tự.
2. False sharing chậm dù không chia sẻ dữ liệu.
3. Chỉ sửa khi profiler chỉ ra.

## 1. Thiếu `volatile` thì hỏng thế nào?

```java
boolean running = true;               // thiếu volatile
while (running) { work(); }           // JIT có thể đọc running một lần rồi lặp mãi
volatile boolean running = true;      // mỗi lần đọc đều thấy giá trị mới
```

## 2. False sharing trông thế nào?

Giống hai người viết hai dòng khác nhau trên cùng một tờ giấy: mỗi lần một người viết, tờ giấy phải chuyền qua tay người kia.

- Hai thread mỗi thread tăng field `long` riêng, nhưng hai field nằm cạnh nhau.
- Mỗi lần ghi, cả cache line bị chuyền giữa hai core, nên chậm bất thường.
- Không có race và không có lock, chỉ là chung "tờ giấy".

## 3. Sửa thế nào?

- Dùng `LongAdder` cho counter nhiều thread ghi.
- `@Contended` hoặc padding để tách field ra line riêng.
- Chỉ làm khi profiler cho thấy đây là nút thắt.

## Câu hỏi nối tiếp

- **Cache line bao lớn?** Thường 64 byte trên x86 và ARM phổ biến.
- **`@Contended` dùng ngay được không?** Ngoài JDK cần cờ `-XX:-RestrictContended`.
- **Bẫy:** "Có cache coherence rồi thì không cần `volatile`." Coherence không chặn JIT cache biến hay đổi thứ tự lệnh.
