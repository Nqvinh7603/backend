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
### GC root và object bị thu hồi
JVM bắt đầu từ các **GC root** và đi theo từng tham chiếu. Object nào không tới được thì bị thu hồi. Các GC root thường gặp:

- Biến cục bộ và tham số của thread đang chạy
- Field `static` của class đã nạp
- Thread đang sống và monitor đang bị giữ
- Tham chiếu từ code native (JNI)

### Young generation và old generation
Hầu hết object chỉ dùng trong thời gian ngắn, nên heap chia thành young và old. Dọn young nhanh vì ở đó còn rất ít object sống.

| Vùng | Chuyện gì xảy ra |
| --- | --- |
| Eden | `new` cấp phát nhanh qua TLAB |
| Survivor | Minor GC chép object sống, tuổi +1 |
| Old | Chứa object đủ tuổi (tối đa 15) |
| Old vượt ngưỡng (G1) | Mark song song rồi mixed GC; không kịp thì Full GC |

### So sánh Parallel, G1 và ZGC
Các collector khác nhau ở phần việc phải dừng app để làm (**stop-the-world**) và phần làm song song với app. Hãy kiểm lựa chọn bằng load test.

| Collector | Pause | Hợp với |
| --- | --- | --- |
| Parallel | Dài theo dữ liệu còn sống | Batch, cần throughput |
| G1 (mặc định) | Nhắm ~200 ms | Đa số web service |
| ZGC | Dưới 1 ms | Heap lớn, SLO chặt |

### Cấu hình heap và bật GC log
Hãy đặt kích thước heap trước, rồi mới chọn collector và pause mục tiêu. Trong GC log, mức heap sau mỗi lần dọn tăng đều nhiều giờ là dấu hiệu memory leak.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=200 \
  -Xlog:gc*:file=/var/log/app/gc.log \
  -XX:+HeapDumpOnOutOfMemoryError \
  -XX:+ExitOnOutOfMemoryError -jar app.jar
```

### Các loại `OutOfMemoryError` và `OOMKilled`
Thông báo đi kèm `OutOfMemoryError` cho biết vùng nhớ nào đã hết. Còn `OOMKilled` (exit 137) là kernel tắt process vì tổng bộ nhớ vượt giới hạn của pod.

- `Java heap space` do leak hoặc nạp quá nhiều dữ liệu
- `Metaspace` do quá nhiều class, hay gặp khi redeploy
- `direct buffer memory` do buffer ngoài heap của Netty, NIO
- `unable to create native thread` do tạo quá nhiều thread

### Tìm memory leak bằng heap dump
Khi heap sau dọn tăng mãi, hãy lấy **heap dump** và mở bằng Eclipse MAT. Tìm object có **retained size** lớn nhất rồi xem GC root nào đang giữ nó.

```mermaid
flowchart TD
  A["Old sau GC tăng mãi"] --> B["GC.class_histogram hai lần"]
  B --> C["jcmd GC.heap_dump"]
  C --> D["MAT: Dominator Tree"]
  D --> E["Path to GC Roots"]
  E --> F["Sửa code, soak test"]
```

### Ghi nhớ
- Memory leak trong Java là còn giữ tham chiếu tới dữ liệu đã hết dùng.
- ZGC dừng dưới 1 ms nhưng tốn CPU hơn G1.
- Pause của Serial, Parallel và G1 tăng theo dữ liệu còn sống.
- Luôn bật `-XX:+HeapDumpOnOutOfMemoryError`.
### Điểm phỏng vấn
- GC tìm object cần thu hồi thế nào? → Nó thu hồi object không tới được từ GC root.
- G1 khác ZGC thế nào? → G1 dừng app để chép object, ZGC chép song song với app.
- Vì sao heap còn trống mà vẫn OOM? → Có thể hết Metaspace, direct buffer hoặc native thread.
### Lỗi thường gặp
- Tăng `-Xmx` khi có leak chỉ làm app chết muộn hơn.
- Đặt cố định `-Xmn` làm G1 khó giữ mục tiêu pause.
- Nhầm `OOMKilled` của container với `OutOfMemoryError` của JVM.
::::

API đặt hàng có p99 là 120 ms, nhưng cứ khoảng 40 phút lại vọt lên 900 ms. Sau 6 giờ, pod chết với `OutOfMemoryError: Java heap space`. Team tăng `-Xmx` từ 2g lên 4g, pod vẫn chết, lần này sau 14 giờ. Mức heap ngay sau mỗi lần dọn đã đi từ 600 MB lên 1,7 GB trong 6 giờ đó, dù số request vẫn đều.

## GC root và memory leak trong Java

**Memory leak trong Java là dữ liệu không còn dùng nữa nhưng vẫn có tham chiếu giữ lại, nên garbage collector không dọn được.**

JVM xuất phát từ các GC root (biến cục bộ của thread đang chạy, field `static`, chính các thread) rồi lần theo từng tham chiếu. Object nào không tới được thì bị dọn. Một `static Map` làm cache chỉ thêm mà không bớt thì JVM vẫn tới được mọi phần tử.

- Young generation chứa object mới, dọn thường xuyên và nhanh.
- Old generation chứa object sống qua nhiều lần dọn, dọn tốn hơn nhiều. Dữ liệu leak tích ở đây.

Khi dọn, collector cho app dừng lại (stop-the-world) để dò và chép object còn sống. Dữ liệu tích lại càng nhiều thì dừng càng lâu, nên p99 vọt lên 900 ms.

## Đọc GC log để phát hiện memory leak

**Theo dõi mức heap ngay sau mỗi lần dọn: tải không đổi mà mức này tăng dần từng giờ thì hãy tìm leak.**

Bật log bằng `-Xlog:gc*`, mỗi lần dọn có một dòng kiểu này:

```text
[0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

Heap trước khi dọn 219 MB, sau còn 147 MB, kích thước hiện tại 512 MB, app dừng 30,6 ms. Heap đầy lên rồi tụt về mức cũ là bình thường. Dòng `Pause Full` lặp lại mỗi vài phút nghĩa là heap sắp hết.

## Tìm memory leak bằng heap dump và Eclipse MAT

**Heap dump cho biết object nào chiếm nhiều bộ nhớ nhất và GC root nào đang giữ nó.**

1. Chạy `jcmd <pid> GC.class_histogram | head -20` hai lần, cách nhau vài phút. Class nào có số object tăng đều thì cần xem kỹ.
2. Rút một instance khỏi load balancer rồi chạy `jcmd <pid> GC.heap_dump /dumps/app.hprof`. App sẽ đứng từ vài giây tới vài chục giây.
3. Mở file bằng Eclipse MAT, vào Dominator Tree, xếp theo retained size, tức lượng bộ nhớ sẽ được trả lại nếu object đó biến mất.
4. Chọn cái lớn nhất, xem Path to GC Roots. Chuỗi hiện ra sẽ giống như `static CACHE → HashMap → 2 triệu entry`.

Với cache thì thay bằng Caffeine có `maximumSize` và thời hạn. Heap dump chứa dữ liệu thật của khách, kể cả token, nên xem xong thì xoá.

## Chọn G1 hay ZGC và cấu hình cờ JVM

**Chỉ đổi sang ZGC khi đã sửa xong leak mà p99 vẫn cao vì các lần dừng, và CPU còn dư.**

| | G1 (mặc định) | ZGC |
| --- | --- | --- |
| Lần dừng dài nhất, đo trên JDK 25, 120 MB dữ liệu sống, heap 512 MB | 33 ms | 0,006 ms |
| Cách làm | Nhắm mỗi lần dừng khoảng 200 ms | Gần hết việc chạy song song với app |
| Hợp với | Đa số web service, máy ít nhân hoặc CPU đã bận | Chừa được thêm 10–20% CPU |

Trước JDK 27, JVM thấy dưới 2 CPU hoặc dưới khoảng 1,8 GB bộ nhớ là tự chọn Serial, collector chạy một thread. Ghi rõ `-XX:+UseG1GC` để chắc pod nhỏ dùng G1.

Bộ cờ cho một service bình thường:

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar
```

Heap lấy 75% giới hạn của pod, còn lại cho phần ngoài heap. Hết bộ nhớ thì ghi heap dump rồi thoát, vì JVM đã gặp OOM thì không nên tin nữa.

## Phân biệt các loại OutOfMemoryError và OOMKilled

**Phần chữ sau dấu hai chấm của `OutOfMemoryError` cho biết vùng nhớ nào đã hết, có khi không phải heap.**

| Thông báo | Nguyên nhân |
| --- | --- |
| `Metaspace` | Quá nhiều class, hay gặp khi [deploy lại nhiều lần trên cùng server](https://steelreed.com/posts/jvm-vung-nho-va-classloader/) |
| `direct buffer memory` | Buffer ngoài heap của Netty hay NIO |
| Pod ghi `OOMKilled` | Kernel tắt process vì tổng bộ nhớ vượt giới hạn, không có heap dump, xem [bài riêng](https://steelreed.com/posts/bo-nho-ao-page-cache-va-jvm/) |

## Bài tập

### Bài 1: Cấu hình heap và G1 cho pod 2 GiB

Pod giới hạn 2 GiB, chạy JDK 25. AI đưa bộ cờ này, ghi "tối ưu cho container 2 GiB, pause thấp, có heap dump". Cờ nào sẽ gây chuyện, cờ nào thừa, và còn thiếu gì?

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Lời giải Bài 1]
Nguy nhất là `-Xmx2g` bằng đúng giới hạn của pod. Cộng thêm phần ngoài heap là vượt, pod bị `OOMKilled` và heap dump không bao giờ được ghi. Dùng `-XX:MaxRAMPercentage=75`.

`-Xmn512m` cố định kích thước young generation, trong khi G1 cần tự thay đổi kích thước này mới giữ được mục tiêu 50 ms. Bỏ nó đi.

`-XX:+ZGenerational` là cờ của ZGC, đặt cạnh G1 thì vô nghĩa. Nó đã bị bỏ từ JDK 24, và trên JDK 27 thì JVM không khởi động luôn: `Unrecognized VM option 'ZGenerational'`. `-XX:+PrintGCDetails` còn chạy nhưng có cảnh báo, viết thẳng `-Xlog:gc*` kèm file.

Còn thiếu `HeapDumpPath` trỏ vào một volume, vì không có thì dump mất theo pod, và thiếu `-XX:+ExitOnOutOfMemoryError`.

Sửa xong thì chạy tải trong pod 2 GiB, so bộ nhớ ở `kubectl top pod` với giới hạn và so p99 trước, sau.
::::

### Bài 2: Tìm memory leak do cache tỉ giá không giới hạn

Sau bản deploy có "cache tỉ giá trong bộ nhớ", heap sau dọn đi từ 500 MB lên 1,6 GB trong 5 giờ, tải vẫn đều. Log có `Pause Full` mỗi 3 phút. `java.util.HashMap$Node` trong histogram tăng từ 1,2 lên 1,9 triệu sau 10 phút. Bạn làm gì trong 15 phút đầu, theo thứ tự nào, và sau đó sửa gì?

::::deep[Lời giải Bài 2]
Mọi dấu hiệu đều chỉ vào cache mới. Lấy heap dump trước, từ một instance đã rút khỏi load balancer, rồi mới rollback. Làm ngược lại thì bằng chứng mất theo process cũ. Đừng tăng `-Xmx`, làm vậy pod chỉ chết muộn hơn vài giờ.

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
