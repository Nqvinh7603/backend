---
title: "Garbage collector trong JVM: G1, ZGC, đọc GC log và chẩn đoán OutOfMemoryError"
description: "Tăng heap từ 2 GB lên 4 GB, pod vẫn chết, chỉ chậm hơn 8 tiếng. Cách đọc GC log để biết có leak hay không, tìm ra chỗ code đang giữ dữ liệu, và lúc nào thì đáng đổi từ G1 sang ZGC."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [garbage-collection, g1, zgc, outofmemoryerror, heap-dump]
---

:::summary
Garbage collector chỉ dọn những object không còn ai trỏ tới, nên một cái cache không giới hạn sẽ lớn mãi dù bạn cho bao nhiêu heap. Nhìn mức heap ngay sau mỗi lần dọn: nó tăng đều nhiều giờ liền thì gần như chắc là leak. Lúc đó hãy lấy heap dump xem ai đang giữ, rồi mới nghĩ tới chuyện đổi collector.
:::

::::sheet
### Cái gì là rác
JVM không đếm tham chiếu. Nó đi từ **GC root** theo mọi tham chiếu; object không chạm tới được là rác, kể cả khi chúng trỏ lẫn nhau.

- Biến cục bộ, tham số của thread đang chạy
- Field `static` của class đã nạp
- Thread đang sống, monitor đang bị giữ
- Tham chiếu từ code native (JNI)

### Heap theo thế hệ
Hầu hết object **chết trẻ**, nên heap chia young và old. Dọn young rẻ vì chi phí tỉ lệ với số object **còn sống**, không phải số rác.

| Vùng | Chuyện gì xảy ra |
| --- | --- |
| Eden | `new` cấp phát nhanh qua TLAB |
| Survivor | Minor GC chép object sống, tuổi +1 |
| Old | Đủ tuổi (tối đa 15) thì lên đây |
| Old đầy | Mixed GC; không kịp thì Full GC |

### Chọn collector
Mọi collector đều mark rồi dọn; khác nhau ở chỗ làm khi app **dừng** (stop-the-world) hay **song song** với app. Chọn theo mục tiêu, quyết định bằng load test.

| Collector | Pause | Hợp với |
| --- | --- | --- |
| Parallel | Trung bình, theo heap | Batch, cần throughput |
| G1 (mặc định) | Nhắm ~200 ms | Đa số web service |
| ZGC | Dưới 1 ms | Heap lớn, SLO chặt |

### Cấu hình và GC log
Cấu hình quan trọng nhất là **kích thước heap**, rồi tới collector và pause mục tiêu. Đọc log: heap **sau GC** tăng mãi qua nhiều giờ là dấu hiệu leak.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=200 \
  -Xlog:gc*:file=/var/log/app/gc.log \
  -XX:+HeapDumpOnOutOfMemoryError \
  -XX:+ExitOnOutOfMemoryError -jar app.jar
```

### Các loại OutOfMemoryError
Dòng chữ sau dấu hai chấm cho biết **vùng nào cạn**; có sáu loại. `OOMKilled` (exit 137) là kernel giết process vì tổng RSS vượt limit, không phải OOM của Java.

- `Java heap space`: leak hoặc nạp quá nhiều, đọc heap dump
- `Metaspace`: sinh class động, ClassLoader leak khi redeploy
- `direct buffer memory`: Netty, NIO giữ buffer native
- `unable to create native thread`: pool thread không giới hạn

### Tìm memory leak trên production
Xác nhận bằng số, chụp **heap dump**, mở bằng Eclipse MAT, xem object có **retained size** lớn nhất và đường tới GC root.

```mermaid
flowchart TD
  A["Old sau GC tăng mãi"] --> B["GC.class_histogram hai lần"]
  B --> C["jcmd GC.heap_dump"]
  C --> D["MAT: Dominator Tree"]
  D --> E["Path to GC Roots"]
  E --> F["Sửa code, soak test"]
```

### Ghi nhớ
- Leak Java là còn giữ tham chiếu không cần nữa.
- G1 cân bằng, ZGC pause dưới 1 ms nhưng tốn CPU hơn.
- Pause Serial/Parallel/G1 tăng theo dữ liệu sống, ZGC thì không.
- Luôn bật `-XX:+HeapDumpOnOutOfMemoryError`.
### Điểm phỏng vấn
- GC biết object nào là rác? → Đi từ GC root, không đếm tham chiếu.
- G1 khác ZGC thế nào? → G1 dừng để chép, ZGC dời song song.
- Heap trống mà vẫn OOM? → Metaspace, direct buffer, native thread, mảng quá lớn.
### Lỗi thường gặp
- Tăng `-Xmx` để "chữa" leak: app chỉ chết chậm hơn.
- Gọi `System.gc()` hay đặt cứng `-Xmn` cho G1.
- Nhầm `OOMKilled` của container với `OutOfMemoryError` của JVM.
::::

API đặt hàng có p99 là 120 ms, nhưng cứ khoảng 40 phút lại vọt lên 900 ms. Sau 6 giờ, pod chết với `OutOfMemoryError: Java heap space`. Team tăng `-Xmx` từ 2g lên 4g rồi về. Pod vẫn chết, lần này sau 14 giờ.

Thêm bộ nhớ mà chỉ mua được thêm thời gian thì có thứ gì đó đang tích lại. Trên đồ thị, mức heap ngay sau mỗi lần dọn đi từ 600 MB lên 1,7 GB trong 6 giờ đó, dù số request vẫn đều.

## JVM giữ lại những gì còn với tới được

JVM dọn rác bằng cách đi tìm những thứ còn dùng. Nó xuất phát từ vài chỗ chắc chắn đang sống, gọi là GC root: biến cục bộ của các thread đang chạy, field `static`, chính các thread. Từ đó nó lần theo từng tham chiếu. Object nào không tới được thì bỏ, kể cả hai object đang trỏ vào nhau.

Nó không biết bạn có còn cần object đó không. Một `static Map` làm cache, thêm vào mà không bao giờ bớt, thì mọi phần tử đều còn với tới được. Memory leak trong Java là như vậy: dữ liệu hết việc rồi mà vẫn có người giữ.

Cú vọt 900 ms có cùng gốc. Lúc dọn, collector phải cho app dừng lại một đoạn (stop-the-world) để dò và chép những object còn sống. Đoạn dừng dài theo lượng dữ liệu còn sống, nên thứ gì tích lại càng nhiều thì mỗi lần dừng càng lâu.

Hầu hết object chết rất sớm, nên object mới vào khu trẻ, dọn thường xuyên và nhanh. Cái nào sống qua nhiều lần dọn thì chuyển sang khu già, dọn tốn hơn nhiều. Leak nằm ở đó.

## Đọc một dòng GC log

Bật log bằng `-Xlog:gc*`, mỗi lần dọn có một dòng kiểu này:

```text
[0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

Trước khi dọn 219 MB, sau còn 147 MB, heap đang xin của máy 512 MB, app dừng 30,6 ms. Số đáng theo dõi là số ở giữa. Heap đầy lên rồi tụt về mức cũ là bình thường. Mức sau dọn cứ nhích lên từng giờ trong khi tải không đổi thì đi tìm leak. Thấy dòng `Pause Full` lặp lại mỗi vài phút là đã sát mép.

## Tìm xem ai đang giữ

1. Chạy `jcmd <pid> GC.class_histogram | head -20` hai lần, cách nhau vài phút. Class nào tăng đều số object là nghi phạm.
2. Rút một instance khỏi load balancer rồi chạy `jcmd <pid> GC.heap_dump /dumps/app.hprof`. App sẽ đứng từ vài giây tới vài chục giây.
3. Mở file bằng Eclipse MAT, vào Dominator Tree, xếp theo retained size, tức lượng bộ nhớ sẽ được trả lại nếu object đó biến mất.
4. Chọn cái lớn nhất, xem Path to GC Roots. Chuỗi hiện ra sẽ giống như `static CACHE → HashMap → 2 triệu entry`.

Với cache thì thay bằng Caffeine có `maximumSize` và thời hạn. Heap dump chứa dữ liệu thật của khách, kể cả token, nên xem xong thì xoá.

## Rồi mới tới chuyện chọn collector

Hết leak mà p99 vẫn vướng những cú dừng thì hãy nghĩ tới đổi collector. G1 là mặc định, nhắm mỗi lần dừng khoảng 200 ms, hợp với đa số web service. ZGC làm gần hết việc song song với app: đo trên JDK 25 với 120 MB dữ liệu sống và heap 512 MB, lần dừng dài nhất của G1 là 33 ms, của ZGC là 0,006 ms. Đổi lại nó tốn thêm CPU, nên chừa ra 10–20%. Máy ít nhân hoặc CPU đã bận thì ở lại với G1.

Có một chỗ hay bất ngờ. Trước JDK 27, JVM thấy dưới 2 CPU hoặc dưới khoảng 1,8 GB bộ nhớ là tự chọn Serial, một collector chạy một thread. Pod nhỏ của bạn có thể đang dùng Serial mà không ai biết. Ghi thẳng `-XX:+UseG1GC` là hết phải đoán.

Bộ cờ mình dùng cho một service bình thường:

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar
```

Heap lấy 75% giới hạn của pod, phần còn lại để cho những thứ ngoài heap. Hết bộ nhớ thì ghi heap dump rồi thoát, vì một JVM đã gặp OOM thì không nên tin nữa.

## Đọc phần chữ sau dấu hai chấm

`OutOfMemoryError` có khi không dính gì tới heap. `Metaspace` là quá nhiều class, hay gặp khi [deploy lại nhiều lần trên cùng server](https://steelreed.com/posts/jvm-vung-nho-va-classloader/). `direct buffer memory` là buffer ngoài heap của Netty hay NIO. Còn pod ghi `OOMKilled` thì kernel đã tắt process vì tổng bộ nhớ vượt giới hạn, không có heap dump nào để xem, và chuyện đó có [bài riêng](https://steelreed.com/posts/bo-nho-ao-page-cache-va-jvm/).

## Bài tập

### Bài 1: Bộ cờ cho pod 2 GiB

Pod giới hạn 2 GiB, chạy JDK 25. AI đưa bộ cờ này, ghi "tối ưu cho container 2 GiB, pause thấp, có heap dump". Cờ nào sẽ gây chuyện, cờ nào thừa, và còn thiếu gì?

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Lời giải Bài 1]
Nguy nhất là `-Xmx2g` bằng đúng giới hạn của pod. Cộng thêm phần ngoài heap là vượt, pod bị `OOMKilled` và heap dump không bao giờ được ghi. Dùng `-XX:MaxRAMPercentage=75`.

`-Xmn512m` cố định khu trẻ, trong khi G1 cần tự co giãn khu này mới giữ được mục tiêu 50 ms. Bỏ nó đi.

`-XX:+ZGenerational` là cờ của ZGC, đặt cạnh G1 thì vô nghĩa. Nó đã bị bỏ từ JDK 24, và trên JDK 27 thì JVM không khởi động luôn: `Unrecognized VM option 'ZGenerational'`. `-XX:+PrintGCDetails` còn chạy nhưng có cảnh báo, viết thẳng `-Xlog:gc*` kèm file.

Còn thiếu `HeapDumpPath` trỏ vào một volume, vì không có thì dump mất theo pod, và thiếu `-XX:+ExitOnOutOfMemoryError`.

Sửa xong thì chạy tải trong pod 2 GiB, so bộ nhớ ở `kubectl top pod` với giới hạn và so p99 trước, sau.
::::

### Bài 2: Cache tỉ giá

Sau bản deploy có "cache tỉ giá trong bộ nhớ", heap sau dọn đi từ 500 MB lên 1,6 GB trong 5 giờ, tải vẫn đều. Log có `Pause Full` mỗi 3 phút. `java.util.HashMap$Node` trong histogram tăng từ 1,2 lên 1,9 triệu sau 10 phút. Bạn làm gì trong 15 phút đầu, theo thứ tự nào, và sau đó sửa gì?

::::deep[Lời giải Bài 2]
Mọi dấu hiệu đều chỉ vào cache mới. Lấy heap dump trước, từ một instance đã rút khỏi load balancer, rồi mới rollback. Làm ngược lại thì bằng chứng mất theo process cũ. Đừng tăng `-Xmx`, nó chỉ dời giờ chết sang đêm.

Sau đó mở dump, Path to GC Roots sẽ cho thấy một `static` map đang giữ các entry. Xem luôn key của map: tỉ giá chỉ có vài trăm cặp tiền, lên tới hàng triệu thì trong key có thứ gì đổi theo từng request, như thời gian.

Sửa key, thay map bằng Caffeine có `maximumSize` và thời hạn, chạy tải vài giờ. Thêm cảnh báo khi heap sau dọn vượt 70%.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| GC root | /ˌdʒiː ˈsiː ruːt/ | điểm gốc để dò object sống | "Anything reachable from a GC root survives the collection." |
| stop-the-world pause | /stɑːp ðə wɝːld pɑːz/ | khoảng dừng toàn bộ app | "G1 still has stop-the-world pauses when it evacuates regions." |
| premature promotion | /ˌpriː.məˈtʃʊr prəˈmoʊ.ʃən/ | đẩy lên old quá sớm | "Premature promotion fills the old generation with short-lived data." |
| live set | /laɪv set/ | lượng dữ liệu còn sống | "Pause times for copying collectors grow with the live set." |
| humongous object | /hjuːˈmʌŋ.ɡəs ˈɑːb.dʒekt/ | object lớn ≥ nửa region (G1) | "Large byte arrays become humongous objects in G1." |
| load barrier | /loʊd ˈbær.i.ɚ/ | đoạn kiểm tra khi đọc tham chiếu | "ZGC uses load barriers to relocate objects concurrently." |
| allocation rate | /ˌæl.əˈkeɪ.ʃən reɪt/ | tốc độ cấp phát | "A high allocation rate means more frequent young collections." |
| heap dump | /hiːp dʌmp/ | ảnh chụp toàn bộ heap | "We always enable heap dumps on OutOfMemoryError in production." |
| retained size | /rɪˈteɪnd saɪz/ | bộ nhớ được giải phóng nếu object mất | "I sort the dominator tree by retained size, not shallow size." |
| memory leak | /ˈmem.ɚ.i liːk/ | giữ tham chiếu không cần nữa | "In Java, a memory leak is a reference you forgot to drop." |
