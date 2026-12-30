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

Một service Spring Boot chạy Java 21 trên Kubernetes. Pod mới mất 9 giây mới nhận được request, nên lúc tải tăng vọt thì autoscale luôn tới muộn. Heap 2 GB chủ yếu là object nhỏ, và virtual thread phải tắt vì một driver cũ chờ I/O trong `synchronized`. Java 25, bản LTS kế tiếp của 21, có thứ cho cả ba chuyện này.

## Đổi JDK lên 25 trước, chưa thêm cờ JVM mới

**PR đầu tiên chỉ đổi toolchain và base image, không kèm cờ mới, để khi có lỗi lạ thì biết ngay là do JDK.**

Lỗi thường nằm ở các cờ JVM cũ trong lệnh khởi động:

| Gặp | Chuyện xảy ra |
| --- | --- |
| `-XX:+ZGenerational` | JVM báo `Ignoring option ZGenerational; support was removed in 24.0` rồi chạy tiếp |
| `-Djava.security.manager` | JVM không khởi động: `Enabling a Security Manager is not supported` |
| Cảnh báo `sun.misc.Unsafe` | Có thư viện gọi API sắp bị bỏ, hãy nâng thư viện đó |

Test xanh thì đưa lên một pod vài ngày, rồi so thời gian khởi động, heap sau GC và p99 với pod cũ.

Bước này đã bật lại được virtual thread. Từ JDK 24, chờ trong `synchronized` không còn chiếm thread hệ điều hành (pinning). Chờ trong code native (JNI) thì vẫn bị. Java 27 mới hơn nhưng không phải LTS, nên service chạy lâu dài thì dừng ở 25.

## Giảm thời gian khởi động bằng AOT cache

**AOT cache ghi sẵn kết quả nạp class ra file lúc build image, để JVM khỏi làm lại việc này ở mỗi lần khởi động.**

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

Lần chạy lúc build gọi là lần huấn luyện. JEP 483 ghi Spring PetClinic khởi động nhanh hơn khoảng 40%, app của bạn thì phải tự đo.

- `onRefresh` là dựng xong Spring context thì thoát. App nối database lúc khởi động, như có Flyway, cần cấu hình riêng cho bước này.
- Cache chỉ dùng được với đúng bản JDK và classpath đã huấn luyện. Lệch thì JVM in vài dòng `[aot]` rồi khởi động chậm như cũ.
- Trong CI, chạy thử với `-XX:AOTMode=on`. Không nạp được cache thì JVM thoát với lỗi `Unable to use AOT cache.`

## Giảm heap bằng compact object headers

**Heap nhiều object nhỏ thì thử `-XX:+UseCompactObjectHeaders`, cờ này rút phần đầu của mỗi object từ 12 còn 8 byte.**

| `record Point(int x, int y)`, 8 byte dữ liệu | Chiếm |
| --- | --- |
| Mặc định trên Java 25 | 24 byte, vì làm tròn lên bội của 8 |
| Bật cờ, đo với 5 triệu `Point` | 16 byte |

- Heap chủ yếu là mảng byte vài KB thì gần như không giúp gì.
- Ghi lại heap sau GC và p99 trước khi bật. Java 25 tắt cờ này, từ Java 27 bật sẵn.
- Cờ phải giống nhau lúc tạo và lúc dùng AOT cache. Thêm vào `ENTRYPOINT` thì thêm cả vào lệnh huấn luyện.

## Gom lô và giới hạn lời gọi song song bằng Stream Gatherers

**Stream Gatherers cho thêm một bước tự chọn vào giữa stream, nên gom lô hay gọi song song có giới hạn không phải viết tay.**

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

API mới thì dùng dần sau khi xong phần JVM. `ScopedValue` cũng chính thức ở 25, có [bài riêng](https://steelreed.com/posts/structured-concurrency-va-scoped-value/), còn cú pháp từ 17 tới 25 ở [bài này](https://steelreed.com/posts/java-17-21-record-sealed-pattern-matching/). PR nâng JDK có `--enable-preview` thì hỏi lại người viết, vì API preview có thể đổi ở bản sau.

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
