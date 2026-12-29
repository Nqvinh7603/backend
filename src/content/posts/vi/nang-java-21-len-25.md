---
title: "Nâng Java 21 lên 25: AOT cache, compact object headers, hết pinning và Stream Gatherers"
description: "Pod mất 9 giây mới sẵn sàng, heap 2 GB toàn object nhỏ, virtual thread từng bật rồi phải tắt. Nâng từ Java 21 lên 25 gỡ được từng chuyện đó thế nào, theo thứ tự nào, và chỗ nào hay vỡ."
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
Từ Java 21 lên 25 gần như không phải sửa code, phần được lợi nằm ở JVM. Đổi JDK và chạy ổn trước, rồi mới bật AOT cache và compact object headers, mỗi lần một thứ và có số đo. Thứ hay vỡ là cờ JVM cũ và thư viện gọi `sun.misc.Unsafe`. Riêng AOT cache rất dễ bật mà không có tác dụng, vì khi không dùng được cache JVM vẫn chạy bình thường.
:::

Một service Spring Boot chạy Java 21 trên Kubernetes. Pod mới mất 9 giây mới nhận được request, nên lúc tải tăng vọt thì autoscale luôn tới muộn. Heap 2 GB chủ yếu là object nhỏ. Team từng bật virtual thread rồi phải tắt, vì một driver cũ chờ I/O ngay trong `synchronized`.

Java 25 là bản LTS kế tiếp của 21 và có thứ cho cả ba chuyện này. Lần nâng này nhẹ hơn hồi lên 17 cùng Spring Boot 3, không có vụ đổi `javax` sang `jakarta`. Bản mới nhất hiện giờ là Java 27, nhưng nó không phải LTS nên với service chạy lâu dài mình dừng ở 25.

## Đổi JDK lên 25 trước, chưa thêm cờ JVM mới

PR đầu tiên chỉ đổi toolchain và base image. Đừng kèm cờ mới, để khi có lỗi lạ thì bạn biết ngay là do JDK.

Chỗ hay lỗi nhất là lệnh khởi động còn giữ các cờ JVM cũ. Cờ `-XX:+ZGenerational` không gây hại, JVM báo `Ignoring option ZGenerational; support was removed in 24.0` rồi chạy tiếp, vì ZGC giờ lúc nào cũng là generational. Còn với `-Djava.security.manager` thì JVM không khởi động: `Enabling a Security Manager is not supported`. Nếu log hiện cảnh báo về `sun.misc.Unsafe` thì có thư viện đang gọi API sắp bị bỏ, hãy nâng thư viện đó.

Test xanh thì đưa lên một pod, để đó vài ngày rồi so thời gian khởi động, heap sau GC và p99 với các pod cũ.

Ngay bước này team đã bật lại được virtual thread. Từ JDK 24, virtual thread chờ trong `synchronized` không còn chiếm luôn thread hệ điều hành bên dưới (hiện tượng này gọi là pinning), nên driver cũ kia không còn gây nghẽn. Nếu virtual thread chờ bên trong code native (JNI) thì vẫn bị pinning.

## Giảm thời gian khởi động bằng AOT cache

Một phần lớn trong 9 giây khởi động là để JVM nạp và liên kết hàng nghìn class, và lần khởi động nào cũng làm lại việc này. AOT cache ghi kết quả đó ra một file. Bạn chạy ứng dụng một lần lúc build image, gọi là lần huấn luyện, từ đó về sau JVM đọc file thay vì làm lại. Tài liệu JEP 483 ghi ứng dụng mẫu Spring PetClinic khởi động nhanh hơn khoảng 40%. App của bạn được bao nhiêu thì phải tự đo.

```dockerfile
FROM eclipse-temurin:25-jre-noble
WORKDIR /build
COPY target/app.jar app.jar
# Bung jar ra: để nguyên fat jar thì cache không có tác dụng
RUN java -Djarmode=tools -jar app.jar extract --destination /app
WORKDIR /app
# Huấn luyện ngay trong image chạy thật: cùng JDK, cùng jar
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]
```

`onRefresh` nghĩa là dựng xong Spring context thì thoát. Lần chạy đó dựng context thật, nên app nào nối database ngay lúc khởi động, như có Flyway, sẽ cần một cấu hình riêng cho bước này.

Cache chỉ dùng được với đúng bản JDK và đúng classpath đã huấn luyện. Lệch một thứ là JVM in vài dòng `[aot]` rồi khởi động chậm như cũ, không dừng. Vì vậy trong CI nên có một lần chạy thử với `-XX:AOTMode=on`. Ở chế độ này, không nạp được cache là JVM thoát luôn với lỗi `Unable to use AOT cache.` và bạn biết ngay.

## Giảm heap bằng compact object headers

Mỗi object trong JVM có một phần đầu (header) để JVM ghi thông tin của nó. Trên Java 25 phần này dài 12 byte. Một `record Point(int x, int y)` chỉ có 8 byte dữ liệu mà chiếm 24 byte, vì JVM còn làm tròn lên bội của 8. Bật `-XX:+UseCompactObjectHeaders` thì header còn 8 byte. Mình đo với 5 triệu `Point` trên JDK 25, mỗi cái còn 16 byte.

Heap của bạn chủ yếu là mảng byte vài KB thì cờ này gần như không giúp gì. Heap nhiều object nhỏ như service ở đầu bài thì đáng thử, và nhớ ghi lại heap sau GC với p99 trước khi bật. Java 25 để cờ này tắt, từ Java 27 thì bật sẵn.

Cờ này phải giống nhau lúc tạo và lúc dùng AOT cache. Cache tạo khi cờ tắt thì không dùng được khi cờ bật, nên nếu thêm cờ vào `ENTRYPOINT` thì phải thêm vào cả lệnh huấn luyện.

## Gom lô và giới hạn lời gọi song song bằng Stream Gatherers

Xong phần JVM thì API mới dùng dần cũng được. Thứ mình thấy có ích hằng ngày nhất là Gatherers, cho phép thêm một bước xử lý tự chọn vào giữa stream. Trước đây muốn gom lô 500 hay gọi song song có giới hạn đều phải viết tay.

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

`ScopedValue` cũng đã chính thức ở 25, có [bài riêng](https://steelreed.com/posts/structured-concurrency-va-scoped-value/). Còn `--enable-preview` mà xuất hiện trong PR nâng JDK thì hỏi lại người viết, API preview có thể đổi ở bản sau. Những thay đổi về cú pháp từ 17 tới 25 nằm ở [bài này](https://steelreed.com/posts/java-17-21-record-sealed-pattern-matching/).

## Bài tập

### Bài 1: Tìm lý do JVM bỏ qua AOT cache

Thêm AOT cache rồi mà pod vẫn mất 9,0 giây, trước đó là 9,1. Log có dòng `[aot] shared class paths mismatch`. Dockerfile huấn luyện ở stage build, trên `eclipse-temurin:25-jdk`, với `-cp "app-classes.jar:lib/*"`. Lúc chạy thật thì dùng `java -jar app.jar` trên `eclipse-temurin:25-jre`, mỗi tuần kéo bản mới. Vì sao JVM không dùng cache, và làm sao để lần sau lỗi này được phát hiện ngay?

::::deep[Lời giải Bài 1]
Classpath lúc huấn luyện là `app-classes.jar` cùng cả thư mục `lib`, lúc chạy lại là `app.jar`. Hai bên khác nhau nên JVM bỏ cache.

Sửa xong classpath vẫn còn một lỗi nữa: stage build và stage chạy là hai image, tag `25-jre` lại đổi bản mỗi tuần. Lệch bản JDK thì cache cũng bị bỏ.

Cách sửa là huấn luyện ngay trong stage chạy thật, trên jar đã bung, với cùng lệnh `java -jar app.jar`, và ghim base image theo digest. Thêm một bước CI chạy với `-XX:AOTMode=on`. Lỗi này không bị phát hiện vì JVM chỉ in log rồi chạy tiếp. Có bước kiểm tra đó thì CI báo lỗi ngay.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| LTS (long-term support) | /ˌel tiː ˈes/ | bản được hỗ trợ lâu dài | "We move from one LTS to the next: 21 to 25." |
| pinning | /ˈpɪnɪŋ/ | virtual thread bị dính vào carrier thread | "JDK 24 removed pinning on synchronized." |
| training run | /ˈtreɪnɪŋ rʌn/ | lần chạy để ghi lại class và profile | "The AOT cache comes from a training run in the same image." |
| object header | /ˈɒbdʒɪkt ˈhedər/ | phần đầu mỗi object JVM dùng để quản lý | "Compact headers shrink each object header from 12 to 8 bytes." |
| canary | /kəˈneəri/ | bản mới chạy trên một phần nhỏ traffic | "We canary the new JDK on one pod first." |
