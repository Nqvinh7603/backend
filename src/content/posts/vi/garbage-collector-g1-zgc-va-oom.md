---
title: "Garbage collector trong JVM: G1, ZGC, đọc GC log và chẩn đoán OutOfMemoryError"
description: "Vì sao app Java đứng hình vài trăm ms hoặc chết vì OutOfMemoryError dù heap còn trống; GC quyết định rác thế nào, chọn Serial, Parallel, G1, ZGC hay Shenandoah trên JDK 25 bằng số đo, đọc GC log, sáu loại OOM, tìm memory leak trên production và duyệt cấu hình JVM do AI đề xuất."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [garbage-collection, g1, zgc, outofmemoryerror, heap-dump]
---

:::summary
```mermaid
flowchart LR
  ROOT["GC root"] --> LIVE["Object còn đường tới: giữ"]
  ROOT -.-x DEAD["Không còn đường tới: rác"]
  LIVE -->|"giữ mãi không cần"| LEAK["Leak → OutOfMemoryError"]
```

- Rác là object không còn đường đi từ **GC root**; vòng tham chiếu không cứu được.
- Hầu hết object chết trẻ nên heap chia Eden → Survivor → Old; dọn young rẻ, dọn old đắt.
- G1 (mặc định) nhắm pause ~200 ms; ZGC (JDK 25 chỉ còn bản generational) pause dưới 1 ms, tốn CPU hơn.
- Mỗi loại OOM chỉ một vùng nhớ cạn; `OOMKilled` của pod không phải OOM Java.
- Tăng `-Xmx` để "chữa" leak chỉ làm app chết chậm hơn; bật `-XX:+HeapDumpOnOutOfMemoryError`.

**Đọc tiếp nếu:** p99 có cú vọt định kỳ, pod bị `OOMKilled` hay ném `OutOfMemoryError`, hoặc bạn sắp áp cờ JVM do AI đề xuất.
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

## 1. Vấn đề

API đặt hàng có p99 120 ms, cứ 40 phút lại vọt lên 900 ms. Heap **sau GC** tăng từ 600 MB lên 1,7 GB trong 6 giờ, rồi pod chết với `OutOfMemoryError: Java heap space`. Nâng `-Xmx` từ 2g lên 4g: pod vẫn chết, sau 14 giờ.

## 2. Ý chính

GC chỉ dọn được thứ không còn ai trỏ tới. JVM không đếm tham chiếu: nó đi từ GC root (biến cục bộ, field `static`, thread đang sống), đánh dấu mọi thứ chạm tới được; phần còn lại là rác. Phần dò và chép làm khi app dừng (**stop-the-world**) chính là cú vọt latency, và nó dài theo **dữ liệu sống**, không theo lượng rác.

**Leak** trong Java là **còn giữ tham chiếu**: `static Map` làm cache không giới hạn, listener không gỡ, `ThreadLocal` không `remove()` trên thread của pool. Dấu hiệu: heap sau GC tăng mãi dù tải đều.

| Collector | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Serial | container 1 CPU, tool, CLI | heap vài GB, API có SLO |
| Parallel | batch, ETL: tối đa throughput | người dùng đang chờ |
| G1 (mặc định) | đa số web service, heap vài GB tới vài chục GB | pause vài chục ms đã hiện trong p99 |
| ZGC | pause hiện trong p99, heap lớn, dư 10–20% CPU | máy ít core, CPU đã bận |

Đo trên JDK 25 (120 MB dữ liệu sống, heap 512 MB): pause dài nhất của G1 33 ms, ZGC 0,006 ms.

### 2.1 OOM nói vùng nào cạn?

Đọc chữ **sau dấu hai chấm** trước.

- `Java heap space`: leak, hoặc nạp quá nhiều (query không phân trang).
- `Metaspace`: sinh class động không giới hạn, ClassLoader leak khi redeploy.
- `Cannot reserve N bytes of direct buffer memory`: Netty, NIO giữ direct buffer.
- `unable to create native thread`: quá nhiều thread so với giới hạn OS hay container.
- `OOMKilled` (exit code 137) khác hẳn: kernel giết process vì **tổng RSS** vượt limit; không stack trace, không heap dump.

## 3. Trong Java

Ít cờ, heap dump khi chết, GC log để đọc lại.

```bash
java -XX:MaxRAMPercentage=75 \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar

# Một dòng log G1: loại pause, heap trước->sau(đã commit), thời gian dừng
# [0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

`MaxRAMPercentage` chừa ~25% cho metaspace, thread stack, direct buffer. Con số **sau GC** của các lần mixed/full là lượng dữ liệu sống. Ngôn ngữ khác: Go chỉnh bằng `GOGC`, `GOMEMLIMIT`, xem heap bằng `pprof`; Node.js có `--max-old-space-size` và heap snapshot.

::::deep[Các bước tìm leak bằng heap dump]
1. **Xác nhận**: heap sau GC lớn dần qua nhiều giờ với tải đều. Heap dùng nhiều nhưng sau GC về mức cũ thì không phải leak.
2. **Xem nhanh**: `jcmd <pid> GC.class_histogram | head -20` hai lần cách vài phút; class tăng số instance là nghi phạm.
3. **Heap dump**: `jcmd <pid> GC.heap_dump /dumps/app.hprof` từ một instance đã rút khỏi load balancer (dừng app vài giây tới vài chục giây).
4. **Phân tích**: MAT → Dominator Tree. **Retained size** là phần được giải phóng nếu object đó mất. Chọn object lớn nhất → Path to GC Roots để thấy chuỗi giữ nó, ví dụ `static CACHE → HashMap → 2 triệu entry`.
5. **Sửa và chứng minh**: cache có giới hạn (Caffeine `maximumSize`, TTL), gỡ listener; soak test vài giờ xem old sau GC đi ngang.

Heap dump **chứa dữ liệu thật** (token, thông tin khách): mã hoá, xoá khi xong.
::::

## 4. Làm việc với AI

AI đọc GC log nhanh nhưng hay đề xuất cờ JVM chép từ blog cũ. Kiểm từng cờ với phiên bản JDK và memory limit của pod.

**Giao cho AI:** tóm tắt GC log thành bảng pause theo giờ, so hai lần `GC.class_histogram`, viết soak test.

**Tự kiểm trong code AI viết:**

- [ ] Không còn cờ đã xoá hoặc thừa: `UseConcMarkSweepGC`, `PermSize`, `PrintGCDetails`, `ZGenerational`.
- [ ] Heap cộng phần ngoài heap nhỏ hơn limit của pod; dùng `MaxRAMPercentage`.
- [ ] Không đặt `-Xmn`, `NewRatio` khi chạy G1.
- [ ] Có `HeapDumpPath` trỏ vào volume ghi được, kèm `ExitOnOutOfMemoryError`.
- [ ] Đổi collector phải kèm số đo trước/sau (p99, CPU, throughput).

## 5. Bài tập

### Bài 1: Duyệt cấu hình JVM

Pod limit 2 GiB, JDK 25. AI viết bộ cờ dưới, mô tả "tối ưu cho container 2 GiB, pause thấp, có heap dump". Tìm lỗi, sửa.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Lời giải Bài 1]
- `-Xmx2g` bằng đúng limit: heap cộng metaspace, thread stack, direct buffer vượt 2 GiB, pod bị `OOMKilled` mà không có heap dump. Dùng `-XX:MaxRAMPercentage=75`.
- `-Xmn512m` tắt khả năng tự co giãn young của G1, nên `MaxGCPauseMillis=50` không giữ được; bỏ `-Xmn`.
- `-XX:+ZGenerational` thừa (đang dùng G1, và obsolete từ JDK 24); `-XX:+PrintGCDetails` không còn, dùng `-Xlog:gc*`.
- Thiếu `HeapDumpPath` trên volume ghi được (dump mất khi pod khởi động lại) và `-XX:+ExitOnOutOfMemoryError`.
- Chứng minh: load test với limit 2 GiB, so RSS (`kubectl top pod`) với limit và pause p99 trước/sau.
::::

### Bài 2: Đọc sự cố

Sau deploy bản có "cache tỉ giá trong bộ nhớ", old sau GC tăng từ 500 MB lên 1,6 GB trong 5 giờ dù tải đều. G1 log có `Pause Full` mỗi 3 phút; `java.util.HashMap$Node` trong histogram tăng từ 1,2 lên 1,9 triệu sau 10 phút. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** memory leak (heap sau GC tăng đều với tải đều); nghi phạm là map của cache mới không giới hạn.
- **15 phút:** chụp heap dump từ một instance đã rút khỏi load balancer, rồi rollback để cứu traffic. Đừng tăng `-Xmx`: chỉ lùi giờ chết.
- **Sửa gốc:** MAT → Dominator Tree → Path to GC Roots xác nhận `static` map giữ entry. Thay bằng Caffeine với `maximumSize` và TTL, soak test vài giờ, alert khi old sau GC vượt 70% heap.
::::

## Tóm tắt

- Rác là không còn đường từ GC root; leak là còn giữ tham chiếu không cần.
- Pause dài theo dữ liệu sống; G1 mặc định, ZGC khi pause hiện trong p99 và còn dư CPU.
- Heap sau GC tăng mãi qua nhiều giờ là dấu hiệu leak.
- Đọc chữ sau dấu hai chấm của OOM; `OOMKilled` là kernel, không phải JVM.
- Tìm leak bằng heap dump và retained size, không bằng tăng `-Xmx`.

Đọc thêm: [Vùng nhớ JVM và ClassLoader](/posts/jvm-vung-nho-va-classloader).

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
