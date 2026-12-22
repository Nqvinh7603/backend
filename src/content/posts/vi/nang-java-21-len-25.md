---
title: "Nâng Java 21 lên 25: AOT cache, compact object headers, hết pinning và Stream Gatherers"
description: "Từ Java 21 lên Java 25 LTS được gì ở runtime: virtual thread không còn bị synchronized ghim (JEP 491), AOT cache cho khởi động nhanh (JEP 483, 514, 515), compact object headers giảm heap (JEP 519), Stream Gatherers (JEP 485); cờ JVM nào đã bỏ, thứ tự nâng cấp có số đo và cách duyệt PR nâng JDK do AI viết."
coverIcon: "si:openjdk"
date: 2026-12-09
area: java-core
level: mid
access: free
kind: practice
series: backend-advanced
tags: [java-25, java-21, jvm, aot-cache, virtual-threads, java-migration]
---

:::summary
```mermaid
flowchart TD
  A["Java 21 LTS"] --> B["Đổi JDK, chạy test"]
  B --> C["Canary: đo startup, heap, p99"]
  C --> D["Bật từng cờ: AOT cache, compact headers"]
  D --> E["Dùng dần API mới: Gatherers, ScopedValue"]
```

- Java 25 (9/2025) là LTS kế tiếp 21. Lợi chính nằm ở runtime, gần như không phải sửa code.
- Từ JDK 24 (JEP 491), `synchronized` không còn ghim virtual thread; native call vẫn ghim.
- **AOT cache** (JEP 483, 514): chạy huấn luyện một lần, sau đó khởi động nhanh hơn; lệch JDK hay classpath thì cache bị bỏ qua.
- **Compact object headers** (JEP 519): header object từ 12 xuống 8 byte; bật bằng `-XX:+UseCompactObjectHeaders`, mặc định tắt ở Java 25 (Java 27 mới bật sẵn, JEP 534).
- Hay vỡ ở cờ JVM cũ và thư viện gọi `sun.misc.Unsafe`, không ở cú pháp.

**Đọc tiếp nếu:** service của bạn đang chạy Java 21 và có kế hoạch lên 25, hoặc AI vừa mở PR "bump JDK" cho bạn duyệt.
:::

## 1. Vấn đề

Service Spring Boot chạy Java 21 trên Kubernetes. Pod mới mất **9 giây** mới sẵn sàng, nên autoscale không theo kịp lúc tải tăng đột biến. Heap 2 GB chủ yếu là object nhỏ. Team từng bật virtual thread rồi tắt vì một driver cũ chặn I/O trong `synchronized`.

## 2. Ý chính

Lên 25 khác hẳn lên 17: không có đổi `javax` sang `jakarta`, cú pháp cũ vẫn chạy. Phần đáng tiền là runtime. Nâng theo thứ tự đổi JDK, chạy test, canary có số đo, rồi bật **từng cờ một** để biết cờ nào có tác dụng.

| Thay đổi | Bản | Được gì | Cần làm |
| --- | --- | --- | --- |
| `synchronized` không ghim virtual thread (JEP 491) | 24 | bật lại virtual thread cho code cũ | không |
| AOT cache (JEP 483, 514, 515) | 24–25 | khởi động và warmup nhanh hơn | thêm bước huấn luyện lúc build image |
| Compact object headers (JEP 519) | 25 | object nhỏ hơn, heap ít hơn | bật cờ, đo |
| Stream Gatherers (JEP 485) | 24 | toán tử trung gian tự viết: lô, cửa sổ, gọi song song | dùng dần |
| ScopedValue (JEP 506) | 25 | context bất biến thay `ThreadLocal` | dùng dần |
| ZGC chỉ còn generational (JEP 490) | 24 | `-XX:+UseZGC` đã là generational | bỏ `-XX:+ZGenerational` |

### 2.1 Bật cờ nào khi nào?

| Cờ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| AOT cache | thời gian khởi động ảnh hưởng autoscale hay deploy | không build image cố định (JDK, jar đổi lúc chạy) |
| Compact object headers | heap nhiều object nhỏ, GC chạy dày | chưa có số heap và p99 trước khi bật |
| Virtual thread | việc chờ I/O, code có `synchronized` từng làm bạn tắt nó | việc thuần CPU, hoặc chặn trong native call (JNI) |

## 3. Trong Java

Stream Gatherers thêm toán tử trung gian mà trước đây phải tự viết vòng `for`.

```java
// 100 mã sản phẩm, tối đa 10 lời gọi cùng lúc, kết quả giữ đúng thứ tự
List<Price> prices = ids.stream()
    .gather(Gatherers.mapConcurrent(10, id -> priceClient.get(id)))   // mỗi phần tử một virtual thread
    .toList();

// Gom sự kiện thành lô 500 để ghi batch
events.stream()
    .gather(Gatherers.windowFixed(500))
    .forEach(batch -> repo.saveAll(batch));

Stream.of(1, 2, 3, 4).gather(Gatherers.windowSliding(2)).toList();      // [[1, 2], [2, 3], [3, 4]]
Stream.of(1, 2, 3).gather(Gatherers.scan(() -> 0, Integer::sum)).toList(); // [1, 3, 6]
```

Đo trên JDK 25 với compact object headers: mỗi `record Point(int x, int y)` từ 24 xuống 16 byte. Ngôn ngữ khác: .NET 64-bit tốn 16 byte đầu mỗi object; Go không có header riêng cho từng object.

::::deep[AOT cache trong Dockerfile]
```dockerfile
# Huấn luyện ngay trong image chạy thật: cùng JDK build, cùng jar
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```
- JDK 24 cần hai bước (`-XX:AOTMode=record`, rồi `-XX:AOTMode=create`); JDK 25 gộp thành một cờ `-XX:AOTCacheOutput` (JEP 514) và lưu thêm profile method cho JIT (JEP 515).
- Cache chỉ dùng được với **cùng JDK build** và **cùng classpath** (chỉ jar, cùng thứ tự). Lệch thì JVM in vài dòng `[aot]` lúc khởi động rồi chạy tiếp **không cache**, không dừng.
- Trong CI smoke test, chạy với `-XX:AOTMode=on`: không nạp được cache thì JVM dừng ngay.
- JEP 483 ghi Spring PetClinic khởi động nhanh hơn khoảng 40%. Đo lại trên app của bạn.
::::

## 4. Làm việc với AI

**Giao cho AI:** đổi base image và toolchain, dò cờ JVM lỗi thời, thêm bước huấn luyện AOT cache vào Dockerfile, chạy toàn bộ test.

**Tự kiểm trong PR AI viết:**

- [ ] Không còn cờ cũ: `-XX:+ZGenerational`, `-Djava.security.manager` (Security Manager bị tắt hẳn từ JDK 24).
- [ ] Log khởi động không có cảnh báo `sun.misc.Unsafe`; có thì nâng thư viện phát ra nó.
- [ ] Bước huấn luyện AOT chạy trong cùng image với lúc chạy thật; `-Xlog:aot` báo cache được nạp.
- [ ] Mỗi cờ mới có số trước và sau: thời gian sẵn sàng, heap sau GC, p99.
- [ ] Không có `--enable-preview` lọt vào production nếu team chưa đồng ý dùng API preview.

## 5. Bài tập

### Bài 1: AOT cache không có tác dụng

Sau khi thêm AOT cache, pod vẫn mất 9,0 giây (trước là 9,1). Log có `[aot] shared class paths mismatch`. Dockerfile huấn luyện ở stage build `eclipse-temurin:25-jdk` với `-cp target/classes:target/lib/*`, còn chạy bằng `java -jar app.jar` trên `eclipse-temurin:25-jre` kéo bản mới mỗi tuần. Tìm nguyên nhân và cách chặn lỗi này tái diễn.

::::deep[Lời giải Bài 1]
- Classpath lúc huấn luyện (thư mục `target/classes`) khác lúc chạy (`app.jar`); cache yêu cầu chỉ jar và cùng thứ tự.
- JDK build cũng có thể lệch: stage build và stage chạy là hai image, tag `25-jre` đổi bản mỗi tuần.
- JVM mặc định chỉ in log rồi chạy tiếp không cache, nên dễ bị bỏ sót.
- Sửa: huấn luyện trong chính stage chạy, cùng lệnh `java -jar app.jar`; ghim base image theo digest. Thêm smoke test `-XX:AOTMode=on` để CI đỏ khi cache không nạp được.
::::

## Tóm tắt

- Lên 25 chủ yếu là lợi runtime; nâng JDK trước, bật từng cờ sau, mỗi cờ có số đo.
- JDK 24+ hết pinning do `synchronized`; native call vẫn ghim.
- AOT cache cần cùng JDK build và cùng classpath, nếu không JVM chỉ in log rồi chạy không cache.
- Compact object headers mặc định tắt; bật khi heap nhiều object nhỏ.
- Gatherers: `mapConcurrent`, `windowFixed`, `scan` thay vòng `for` tự viết.

Đọc thêm: [Java 17, 21 và 25 cho backend](/posts/java-17-21-record-sealed-pattern-matching).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| LTS (long-term support) | /ˌel tiː ˈes/ | bản được hỗ trợ lâu dài | "We move from one LTS to the next: 21 to 25." |
| pinning | /ˈpɪnɪŋ/ | virtual thread bị dính vào carrier thread | "JDK 24 removed pinning on synchronized." |
| training run | /ˈtreɪnɪŋ rʌn/ | lần chạy để ghi lại class và profile | "The AOT cache comes from a training run in the same image." |
| object header | /ˈɒbdʒɪkt ˈhedər/ | phần đầu mỗi object JVM dùng để quản lý | "Compact headers shrink each object header from 12 to 8 bytes." |
| canary | /kəˈneəri/ | bản mới chạy trên một phần nhỏ traffic | "We canary the new JDK on one pod first." |
