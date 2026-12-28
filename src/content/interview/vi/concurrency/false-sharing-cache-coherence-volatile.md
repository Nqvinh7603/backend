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

Cache coherence đồng bộ cache line giữa các core. Nó không cản JIT giữ biến trong thanh ghi hay đổi thứ tự lệnh, nên vẫn cần `volatile`. False sharing là hai biến chung một line.

```mermaid
flowchart TD
  C1["Core 1 ghi a"] -->|"invalidate"| L["Cache line 64 byte<br/>chứa cả a và b"]
  C2["Core 2 ghi b"] -->|"invalidate"| L
  L --> P["Line chuyền qua lại<br/>giữa các core"]
  P -->|"sửa"| F["Padding, @Contended,<br/>LongAdder"]
```

**3 ý phải nói:**

1. `volatile` lo visibility và thứ tự.
2. False sharing: khác biến, chung line, chậm.
3. Profiler chỉ ra mới sửa.

## 1. Thiếu `volatile`, vòng lặp không thấy `running = false`

```java
boolean running = true;                        // field, thiếu volatile
void loop() { while (running) { work(); } }    // có thể lặp mãi
void stop() { running = false; }
// sửa: volatile boolean running = true;
```

Thread A chạy `loop()`, thread B gọi `stop()`, vậy mà A có thể không bao giờ dừng. JIT thấy trong vòng lặp không có lệnh nào đổi `running`, nên được phép đọc một lần rồi dùng mãi giá trị đó. Với `volatile`, mỗi vòng A phải đọc lại và thấy giá trị mới.

## 2. Hai field `long` cạnh nhau tranh một cache line

Field `a` và `b` nằm sát nhau trong một object, mỗi field 8 byte, nên thường chung một line 64 byte. Core 1 chỉ tăng `a`, core 2 chỉ tăng `b`. Mỗi lần core 1 ghi `a`, bản sao của cả line ở core 2 bị huỷ và core 2 phải lấy lại line trước khi ghi `b`, rồi ngược lại.

Kết quả cuối vẫn đúng vì không ai ghi đè ai, cũng không có lock nào. Chương trình chỉ chậm bất thường.

## 3. `LongAdder` và `@Contended` tách biến ra line riêng

Counter nhiều thread cùng ghi thì dùng `LongAdder`: nó chia thành nhiều ô và đã tách line sẵn. Với field tự viết, dùng `@Contended` hoặc chèn padding, đổi lại object to hơn. Vì vậy chỉ làm khi profiler cho thấy đây là chỗ chậm.

## Câu hỏi nối tiếp

- **Cache line bao lớn?** Thường 64 byte trên x86 và nhiều chip ARM; chip Apple M dùng 128 byte.
- **`@Contended` dùng ngay được không?** Ngoài JDK cần cờ `-XX:-RestrictContended`, và phải export package `jdk.internal.vm.annotation`.
- **Bẫy:** Bỏ `volatile` vì tin vào cache coherence thì code có thể chạy đúng lúc dev rồi treo trên prod, khi JIT đã tối ưu vòng lặp.
