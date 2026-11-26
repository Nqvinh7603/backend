---
title: "JIT là gì và ảnh hưởng thế nào tới benchmark hoặc lúc service mới khởi động?"
level: senior
access: pro
order: 350
tags: [jit, jvm, performance]
posts: [java-co-ban]
related: [jdk-jre-jvm-and-how-java-runs, java-exception-performance-cost, java-lts-versions-and-distributions]
---

## Trả lời ngắn

JIT (Just-In-Time compiler) theo dõi code nào chạy nhiều rồi biên dịch nó sang mã máy tối ưu lúc runtime. HotSpot dùng tiered compilation: bắt đầu bằng interpreter, lên C1 (biên dịch nhanh, tối ưu nhẹ), code thật sự nóng lên C2 (tối ưu mạnh: inline, escape analysis, loại bỏ kiểm tra thừa). Hệ quả: service mới khởi động chạy chậm hơn hẳn vài chục giây tới vài phút đầu (warm-up), và benchmark tự viết bằng vòng lặp `System.nanoTime()` thường đo sai.

## Giải thích sâu

### Ảnh hưởng tới production

Ngay sau deploy, p99 latency có thể cao gấp nhiều lần vì code còn chạy bằng interpreter, class mới nạp, connection pool và cache còn trống. Với rolling deploy hoặc autoscale, pod mới nhận full traffic sẽ làm tăng lỗi timeout.

Cách giảm:
- Readiness probe chỉ báo sẵn sàng sau bước warm-up (gọi các endpoint chính, khởi tạo pool).
- Tăng traffic dần (slow start ở load balancer, canary).
- CDS/AppCDS (class data sharing) giảm thời gian nạp class; Java 24+ có AOT cache (Project Leyden) nạp và link class sẵn, Java 25 lưu thêm cả profile cho JIT.
- GraalVM native image hoặc CRaC (checkpoint/restore) khi cần khởi động tính bằng mili giây, đổi lại mất một phần tối ưu đỉnh hoặc phức tạp hơn khi build.

### Ảnh hưởng tới benchmark

JIT có thể loại bỏ code mà kết quả không được dùng (dead code elimination), đặt kết quả hằng ra ngoài vòng lặp, hoặc deoptimize khi giả định bị phá. Benchmark tự viết đơn giản đo cả thời gian interpreter, GC, và đôi khi đo... không gì cả. Dùng JMH: có warm-up iterations, fork JVM riêng, `Blackhole` để chặn dead code elimination.

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý Senior: theo dõi latency theo tuổi pod; nếu spike lặp lại sau mỗi deploy thì đó là warm-up chứ không phải bug.
- Container giới hạn CPU quá thấp (ví dụ 0,5 core) làm JIT compiler thread tranh CPU với request, warm-up kéo dài.
- `-XX:+PrintCompilation` hoặc JFR cho thấy method nào được biên dịch, có deoptimization không.
- **Hiểu lầm thường gặp:** "Chạy vòng lặp 1000 lần rồi lấy trung bình là đủ để benchmark Java". Thiếu warm-up và fork, kết quả thường sai cả bậc độ lớn.
