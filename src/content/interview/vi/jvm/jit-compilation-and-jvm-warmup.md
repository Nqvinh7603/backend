---
status: hidden
title: "JIT là gì và ảnh hưởng thế nào tới benchmark hoặc lúc service mới khởi động?"
level: senior
access: pro
order: 170
subtopic: jvm-internals
tier: extended
tags: [jit, jvm, performance]
posts: [java-co-ban]
related: [jdk-jre-jvm-and-how-java-runs, java-exception-performance-cost, java-lts-versions-and-distributions]
quiz:
  question: "Benchmark tự viết bằng `System.nanoTime()` thấy lần gọi đầu chậm gấp 20 lần lần thứ 1000. Giải thích và cách đo đúng?"
  options:
    - "Lần đầu GC phải dọn heap; gọi `System.gc()` trước khi đo"
    - "CPU tăng xung nhịp dần; chạy benchmark trên máy mạnh hơn"
    - "Lúc đầu chạy bằng interpreter, sau đó JIT dịch code nóng; đo bằng JMH"
    - "Lần đầu phải nạp lại file `.class`; dùng `nanoTime` nhiều lần hơn"
  answer: 2
  why: "Code nóng đi từ interpreter lên C1 rồi C2, nên các lần đầu chậm hơn nhiều. JMH lo warm-up, dead-code elimination và các bẫy khác mà vòng lặp đo tay bỏ sót."
  wrong:
    - "GC không giải thích được việc code nhanh dần theo số lần gọi, và `System.gc()` không warm-up được code."
    - "Máy mạnh hơn vẫn chậm ở các lần gọi đầu, vì lúc đó code còn chạy bằng interpreter."
    - "Class chỉ được nạp một lần; đo `nanoTime` nhiều hơn vẫn lẫn cả giai đoạn warm-up vào kết quả."
---

## Trả lời ngắn

**JIT** dịch **code chạy nhiều** sang mã máy tối ưu: interpreter → **C1** → **C2**. Vì vậy service mới khởi động **chạy chậm lúc đầu**, và benchmark tự viết **đo sai**.

```mermaid
flowchart TD
  S["Pod mới khởi động"] --> I["Interpreter<br/>chậm"]
  I -->|"method bắt đầu ấm"| A["C1: biên dịch nhanh"]
  A -->|"code thật sự nóng"| B["C2: tối ưu mạnh<br/>tốc độ đầy đủ"]
  S -->|"che warm-up"| R["Readiness probe, slow start<br/>CDS/AOT cache"]
```



**3 ý phải nói:**

1. Code nóng được dịch dần: C1 rồi C2.
2. Pod mới chậm; dùng readiness probe, AOT cache.
3. Benchmark bằng JMH.

## 1. JIT chạy thế nào?

Giống người mới vào nghề: lúc đầu đọc hướng dẫn từng bước (interpreter), làm nhiều thì thuộc lòng và làm nhanh (mã máy).

| Tầng | Làm gì | Khi nào |
|---|---|---|
| Interpreter | chạy từng lệnh bytecode | lúc đầu |
| C1 | dịch nhanh, tối ưu nhẹ | method bắt đầu "ấm" |
| C2 | tối ưu mạnh | code thật sự nóng |

## 2. Warm-up ảnh hưởng production ra sao?

Ngay sau deploy, latency có thể cao gấp nhiều lần. Cách giảm:

- **Readiness probe** chỉ báo sẵn sàng sau khi đã gọi thử các endpoint chính.
- **Tăng traffic dần** cho pod mới (slow start, canary).
- **AOT cache** (Java 24+, Java 25 lưu thêm profile cho JIT) để nạp class sẵn.
- GraalVM native image khi cần khởi động tính bằng mili giây.

## 3. Vì sao benchmark tự viết đo sai?

JIT có thể bỏ code mà kết quả không ai dùng, và các lần đầu còn chạy interpreter. **JMH** lo warm-up và chặn việc bỏ code:

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Câu hỏi nối tiếp

- **Phân biệt warm-up với bug?** Latency cao lặp lại ngay sau mỗi deploy rồi tự hết là warm-up.
- **Giới hạn CPU thấp ảnh hưởng gì?** Thread JIT tranh CPU với request, warm-up kéo dài.
- **Bẫy:** "Chạy vòng lặp 1000 lần rồi lấy trung bình là đủ." Thiếu warm-up, kết quả có thể sai gấp nhiều lần.
