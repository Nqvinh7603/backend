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

JIT dịch code chạy nhiều sang mã máy: interpreter, rồi C1, rồi C2. Vì vậy service vừa khởi động chạy chậm lúc đầu, và benchmark tự viết dễ đo lẫn cả giai đoạn đó.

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

## 1. JIT đưa method từ interpreter lên C1 rồi C2

Ngay sau deploy, cùng một endpoint có thể chậm gấp nhiều lần rồi tự nhanh dần. Lúc mới chạy, JVM thực thi bytecode từng lệnh bằng interpreter và đếm số lần gọi mỗi method.

Method được gọi đủ nhiều thì C1 dịch nhanh ra mã máy, tối ưu ít. Nếu nó vẫn được gọi liên tục, C2 dịch lại với tối ưu mạnh hơn, dựa trên số liệu thu được lúc chạy.

## 2. Giảm ảnh hưởng của warm-up khi deploy

- Readiness probe chỉ báo sẵn sàng sau khi đã gọi thử các endpoint chính.
- Tăng traffic dần cho pod mới bằng slow start hoặc canary.
- Dùng AOT cache (Java 24+) để khỏi nạp class lại từ đầu; Java 25 lưu thêm profile cho JIT.

Nếu cần khởi động tính bằng mili giây thì xét GraalVM native image, đổi lại build lâu hơn.

## 3. JMH tách warm-up khỏi kết quả benchmark

Vòng lặp đo bằng `System.nanoTime()` gộp cả những lần chạy bằng interpreter. JIT còn có thể bỏ hẳn đoạn code mà kết quả không ai dùng, khi đó bạn đang đo một vòng lặp rỗng. JMH chạy warm-up riêng, còn `Blackhole` nhận kết quả để JIT không bỏ code:

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Câu hỏi nối tiếp

- **Phân biệt warm-up với bug thế nào?** Latency tăng ngay sau mỗi lần deploy rồi tự giảm thường là warm-up.
- **Giới hạn CPU thấp ảnh hưởng gì?** Thread JIT tranh CPU với request nên warm-up kéo dài.
- **Bẫy:** Chạy vòng lặp 1000 lần rồi lấy trung bình vẫn tính cả những lần chưa được JIT dịch, nên kết quả có thể lệch nhiều lần.
