---
title: "JIT là gì và ảnh hưởng thế nào tới benchmark hoặc lúc service mới khởi động?"
level: senior
access: pro
order: 1010
subtopic: performance-upgrades
tags: [jit, jvm, performance]
posts: [java-co-ban]
related: [jdk-jre-jvm-and-how-java-runs, java-exception-performance-cost, java-lts-versions-and-distributions]
---

## Trả lời ngắn

**JIT** (Just-In-Time compiler, biên dịch lúc chạy) theo dõi code nào chạy nhiều rồi **biên dịch nó sang mã máy tối ưu**. HotSpot đi từ interpreter → **C1** (nhanh, tối ưu nhẹ) → **C2** (tối ưu mạnh). Hệ quả: service mới khởi động **chậm hơn hẳn trong vài chục giây tới vài phút** (warm-up), và **benchmark tự viết bằng `System.nanoTime()` thường đo sai**.

## 1. Tiered compilation chạy thế nào?

| Tầng | Làm gì | Khi nào |
|---|---|---|
| Interpreter | chạy từng lệnh bytecode | ngay lúc đầu |
| C1 | biên dịch nhanh, tối ưu nhẹ | method bắt đầu "ấm" |
| C2 | inline, escape analysis, bỏ kiểm tra thừa | code thật sự nóng |

Nếu giả định của C2 bị phá (ví dụ xuất hiện lớp con mới), JVM **deoptimize** quay lại tầng thấp hơn.

## 2. Warm-up ảnh hưởng production ra sao?

Ngay sau deploy, p99 latency có thể **cao gấp nhiều lần**: code còn chạy interpreter, class mới nạp, connection pool và cache còn trống. Rolling deploy hoặc autoscale đẩy full traffic vào pod mới là timeout tăng.

Cách giảm:
- **Readiness probe** chỉ báo sẵn sàng sau bước warm-up (gọi endpoint chính, khởi tạo pool).
- **Tăng traffic dần**: slow start ở load balancer, canary.
- **CDS/AppCDS** (class data sharing) giảm thời gian nạp class.
- **AOT cache** (Project Leyden): Java 24+ nạp và link class sẵn; Java 25 lưu thêm profile cho JIT.
- **GraalVM native image** hoặc **CRaC** (checkpoint/restore) khi cần khởi động tính bằng mili giây, đổi lại mất một phần tối ưu đỉnh hoặc build phức tạp hơn.

## 3. Vì sao benchmark tự viết đo sai?

- **Dead code elimination**: JIT bỏ code mà kết quả không được dùng.
- **Hoisting**: đưa kết quả hằng ra ngoài vòng lặp.
- **Đo lẫn**: thời gian interpreter, GC, deoptimization.

Dùng **JMH**: có warm-up iterations, fork JVM riêng, `Blackhole` chặn dead code elimination.

```java
@Benchmark
public void parse(Blackhole bh) { bh.consume(Integer.parseInt("12345")); }
```

## Tóm tắt

- JIT biên dịch code nóng: interpreter → C1 → C2.
- Pod mới chậm vài chục giây tới vài phút: warm-up.
- Giảm bằng readiness probe, slow start, CDS/AOT cache, native image.
- Benchmark dùng JMH, không tự viết vòng lặp.

## Câu hỏi nối tiếp

- **Phân biệt warm-up với bug thế nào?** Theo dõi latency theo tuổi pod; spike lặp lại sau mỗi deploy là warm-up.
- **Giới hạn CPU container ảnh hưởng gì?** Quá thấp (ví dụ 0,5 core) thì thread JIT tranh CPU với request, warm-up kéo dài.
- **Xem method nào được biên dịch?** `-XX:+PrintCompilation` hoặc JFR, thấy cả deoptimization.
- **Bẫy:** "Chạy vòng lặp 1000 lần rồi lấy trung bình là đủ." Thiếu warm-up và fork, kết quả thường sai cả bậc độ lớn.
