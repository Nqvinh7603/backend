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

- Rác là object không còn đường đi từ GC root; vòng tham chiếu không cứu được.
- Hầu hết object chết trẻ nên heap chia Eden → Survivor → Old; dọn young rẻ, dọn old đắt.
- G1 (mặc định) nhắm pause ~200 ms; ZGC (JDK 25 chỉ còn bản generational) pause dưới 1 ms, tốn CPU hơn.
- Sáu loại OOM chỉ sáu vùng cạn; `OOMKilled` của pod không phải OOM Java.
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

## 1. Vấn đề thật

API đặt hàng có p99 120 ms, cứ 40 phút lại vọt lên 900 ms. Heap **sau GC** tăng từ 600 MB lên 1,7 GB trong 6 giờ, rồi pod chết với `OutOfMemoryError: Java heap space`. Nâng `-Xmx` từ 2g lên 4g: pod vẫn chết, sau 14 giờ.

## 2. Vì sao app đứng hình và vì sao vẫn hết bộ nhớ

**Ý chính:** GC chỉ dọn được thứ không còn ai trỏ tới; muốn dọn, nó phải dò object sống, và phần dò hoặc chép làm khi app dừng chính là cú vọt latency.

JVM không đếm tham chiếu. Nó đi từ **GC root** (biến cục bộ, field `static`, thread đang sống), đánh dấu mọi thứ chạm tới được; phần còn lại là rác, kể cả hai object trỏ lẫn nhau. Hầu hết object chết trẻ, nên heap chia theo thế hệ:

```mermaid
flowchart LR
  NEW["new Object()"] --> EDEN["Eden"]
  EDEN -->|"Minor GC: còn sống"| SUR["Survivor (tuổi +1)"]
  SUR -->|"đủ tuổi / hết chỗ"| OLD["Old"]
  EDEN -->|"chết trẻ: bỏ"| FREE["Giải phóng"]
  OLD -->|"Mixed/Major GC"| FREE
  OLD -->|"đầy, GC không cứu được"| OOM["OutOfMemoryError"]
  OOM --> DUMP["Heap dump → MAT"]
```

| Hiện tượng | Gốc rễ |
| --- | --- |
| p99 vọt định kỳ | pause stop-the-world (STW) khi chép object sống; dài theo **dữ liệu sống**, không theo rác |
| Old đầy dần, tải ổn định | **memory leak**, hoặc object trung hạn lên old quá sớm |
| OOM dù heap còn trống | metaspace, direct buffer hoặc thread của OS cạn |

Leak trong Java không phải quên `free` mà là **còn giữ tham chiếu**: `static Map` làm cache không giới hạn, listener không gỡ, `ThreadLocal` không `remove()` trên thread của pool. Go, .NET, Node.js cũng có GC và cũng leak y như vậy. Các vùng nhớ của JVM ở [bài vùng nhớ và ClassLoader](/posts/jvm-vung-nho-va-classloader).

::::deep[GC root đầy đủ, TLAB, promotion và premature promotion]
GC root gồm:

- Biến cục bộ và tham số trong frame của mọi thread đang chạy.
- Field `static` của các class đã nạp (qua object `Class` và ClassLoader của nó).
- Thread đang sống, monitor đang bị giữ (`synchronized`).
- Tham chiếu từ code native (JNI global ref).

| Bước | Chuyện gì xảy ra |
| --- | --- |
| Cấp phát | Mỗi thread có TLAB (thread-local allocation buffer, một mẩu Eden riêng): `new` chỉ tăng con trỏ, không lock |
| Minor GC | Eden đầy: dừng ngắn, chép object sống sang Survivor trống, tuổi +1; Eden không phân mảnh |
| Promotion | Sống qua `MaxTenuringThreshold` (mặc định 15) lần hoặc Survivor hết chỗ: lên Old |
| Old đầy | G1 chạy mixed GC (young + một phần old); không kịp thì Full GC dừng toàn bộ |

:::pitfall[Premature promotion: object trung hạn làm old đầy]{level=senior}
Object sống "vừa vừa" (session vài phút, batch đang xử lý, buffer của request chậm) sống qua vài minor GC rồi bị đẩy lên old. Ở đó nó chết nhưng chỉ được dọn ở GC đắt. Dấu hiệu trong GC log: old tăng đều dù tải ổn định, mixed/full GC dày dần.

Cách nghĩ đúng: sửa code trước (giới hạn cache, không giữ buffer lớn qua nhiều request, phân trang thay vì nạp hết), chỉ chỉnh kích thước young khi đã có log chứng minh. Với G1, đừng đặt cứng `-Xmn` vì nó vô hiệu hoá việc G1 tự co giãn young để đạt pause mục tiêu.
:::
::::

::::deep[Soft, weak, phantom reference dùng khi nào]
:::til[Bốn loại tham chiếu: strong, soft, weak, phantom]{level=mid}
- **Strong** (bình thường): còn là còn giữ.
- **Soft** (`SoftReference`): GC chỉ dọn khi sắp hết heap. Từng được dùng làm cache, nay ít khuyên dùng vì khó đoán; dùng cache có giới hạn kích thước (Caffeine) tốt hơn.
- **Weak** (`WeakReference`, `WeakHashMap`): dọn ở lần GC tới nếu chỉ còn weak ref. Dùng để gắn dữ liệu phụ vào object mà không kéo dài đời nó. Bẫy: `WeakHashMap` yếu ở **key**, value trỏ ngược về key thì không bao giờ được dọn.
- **Phantom** (`PhantomReference`, nền của `Cleaner`): chỉ báo "object đã chết" để dọn tài nguyên native. Thay cho `finalize()` (deprecated để xoá từ JDK 18).
:::
::::

## 3. Mô hình tư duy

**Ý chính:** chọn collector theo mục tiêu (latency, throughput, bộ nhớ); chỉnh kích thước heap trước, cờ khác phải có GC log chứng minh.

Thứ tự: sửa leak bằng code → kích thước heap → collector → pause mục tiêu. Gặp OOM, đọc chữ **sau dấu hai chấm** trước: nó nói vùng nào cạn.

| Collector | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Serial | container 1 CPU, tool, CLI | heap vài GB, API có SLO |
| Parallel | batch, ETL | người dùng đang chờ |
| G1 (mặc định) | đa số web service, heap vài GB tới vài chục GB | pause vài chục ms đã hiện trong p99 |
| ZGC | pause hiện trong p99, heap lớn (tới 16 TB), dư 10–20% CPU | máy ít core, CPU đã bận |
| Shenandoah | giống ZGC, bản OpenJDK có kèm | Oracle JDK (không có) |

Đo trên JDK 25 (120 MB dữ liệu sống, heap 512 MB): pause dài nhất của G1 33 ms, ZGC 0,006 ms. Pause của Serial/Parallel/G1 tăng theo dữ liệu sống, của ZGC thì không.

## 4. Trong Java

**Ý chính:** ít cờ, đọc được một dòng GC log, nhận ra sáu thông báo OOM và biết các bước tìm leak.

```bash
# Heap cố định (không mất thời gian co giãn); ExitOnOutOfMemoryError để orchestrator khởi động lại
java -Xms2g -Xmx2g \
     -XX:+UseG1GC -XX:MaxGCPauseMillis=200 \
     -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
     -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps \
     -XX:+ExitOnOutOfMemoryError \
     -jar app.jar

# Một dòng log G1: loại pause, heap trước->sau(đã commit), thời gian dừng
# [0.087s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 219M->147M(512M) 30.663ms
```

Trong container, dùng `-XX:MaxRAMPercentage` thay cho `-Xmx` cứng (xem [JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm)). Dashboard (Micrometer có `jvm.gc.pause`, `jvm.memory.used`): pause p99 và max, % CPU cho GC, old sau GC.

Sáu thông báo OOM: `Java heap space`, `GC overhead limit exceeded`, `Metaspace`, `Cannot reserve N bytes of direct buffer memory`, `unable to create native thread`, `Requested array size exceeds VM limit`. `OOMKilled` (exit code 137) khác hẳn: kernel giết process vì **tổng RSS** vượt limit, không stack trace, không heap dump.

Tìm leak: `GC.class_histogram` hai lần → `GC.heap_dump` → MAT xếp theo **retained size** → Path to GC Roots → sửa rồi soak test. Heap dump **chứa dữ liệu thật**: mã hoá, xoá sau khi xong.

Ngôn ngữ khác: Go chỉnh GC bằng `GOGC`, `GOMEMLIMIT`, xem heap bằng `pprof`; .NET có gen 0/1/2 và `dotnet-dump`; Node.js có `--max-old-space-size` và heap snapshot.

::::deep[Ý tưởng từng collector và bảng số đo đầy đủ]
| Collector | Ý tưởng | Pause | Hợp với |
| --- | --- | --- | --- |
| Serial (`-XX:+UseSerialGC`) | một thread GC, dừng hết | dài khi heap lớn | container 1 CPU, heap vài trăm MB, tool, CLI |
| Parallel (`-XX:+UseParallelGC`) | nhiều thread GC, vẫn dừng hết | trung bình, tỉ lệ heap | batch, ETL: tối đa throughput, chịu pause |
| G1 (`-XX:+UseG1GC`, mặc định) | heap chia region; mark old song song; chép region nhiều rác nhất trước | mục tiêu `MaxGCPauseMillis=200` | đa số web service, heap vài GB tới vài chục GB |
| ZGC (`-XX:+UseZGC`) | mark, chép, dời object song song nhờ load barrier và colored pointer | dưới 1 ms, gần như không phụ thuộc heap | API nhạy latency, heap lớn (tới 16 TB) |
| Shenandoah (`-XX:+UseShenandoahGC`) | dời object song song (Red Hat), có trong nhiều bản OpenJDK, không có trong Oracle JDK | rất ngắn | giống ZGC |

CMS (Concurrent Mark Sweep) bị deprecated ở JDK 9 và xoá ở JDK 14. G1 là mặc định từ JDK 9 (Java 8 mặc định Parallel GC). Tới JDK 25, JVM vẫn tự chọn Serial thay vì G1 khi máy (hoặc container) có dưới 2 CPU hoặc dưới khoảng 1,8 GB RAM. Từ JDK 27 (JEP 523) G1 là mặc định ở mọi môi trường. Kiểm tra bằng `java -XX:+PrintFlagsFinal -version | grep Use.*GC`.

Thí nghiệm: chương trình giữ khoảng 120 MB dữ liệu sống (cửa sổ trượt) và liên tục tạo rác, heap cố định 512 MB, JDK 25, máy 10 core, mỗi collector chạy 3 lần. `maxGap` là khoảng dừng lớn nhất mà thread của app cảm nhận được.

| Collector | Thời gian chạy | maxGap | Pause dài nhất trong GC log |
| --- | --- | --- | --- |
| Serial | 708–827 ms | 19–48 ms | 35 ms |
| Parallel | 803–890 ms | 20–22 ms | 19 ms |
| G1 | 797–1278 ms | 33 ms | 33 ms |
| ZGC (generational) | 367–389 ms | 4,8 ms | 0,006 ms |

Đọc số cho đúng: đây là tải tổng hợp nhỏ trên máy dư core. ZGC chạy nhanh nhất ở đây nhờ dùng core rảnh để GC song song. Trên máy ít core hoặc CPU đã bận, ZGC sẽ tranh CPU với app và throughput thường thấp hơn G1/Parallel vài phần trăm. Pause của ZGC đo bằng micro giây, nhưng app vẫn có khoảng dừng ~5 ms do lập lịch thread và việc cấp phát chờ GC.
::::

::::deep[ZGC, Shenandoah và G1 qua các phiên bản tới JDK 27]
- JDK 11: ZGC thử nghiệm. JDK 15: dùng production. JDK 21: thêm chế độ generational (`-XX:+ZGenerational`). JDK 23: generational là mặc định. JDK 24 (JEP 490): bỏ hẳn chế độ không thế hệ; `-XX:+ZGenerational` thành cờ obsolete, JVM chỉ in cảnh báo rồi bỏ qua. Tài liệu ghi "ZGC pause < 10 ms, Java 11+" là mô tả bản đầu; bản hiện nay thường dưới 1 ms.
- JDK 25 (JEP 521): Shenandoah generational thành tính năng chính thức (`-XX:ShenandoahGCMode=generational`); mặc định vẫn là chế độ một thế hệ.
- JDK 25 (JEP 519): compact object headers thành tính năng chính thức, bật bằng `-XX:+UseCompactObjectHeaders`; header object 64-bit giảm từ 96 xuống 64 bit, heap nhỏ hơn với mọi collector. JDK 27 (JEP 534) bật sẵn mặc định.
- JDK 26 (JEP 522): G1 giảm đồng bộ giữa thread app và thread GC, write barrier gọn hơn, throughput tăng mà không đổi cờ nào.
- **Colored pointer**: vài bit của mỗi tham chiếu 64-bit cho biết trạng thái (đã mark, đã dời chưa).
- **Load barrier**: mỗi lần app đọc một tham chiếu từ heap, một đoạn code nhỏ kiểm tra màu; nếu object đã bị dời, barrier sửa tham chiếu sang chỗ mới ngay lúc đó. Nhờ vậy GC dời object trong khi app đang chạy.
- Cái giá: barrier tốn vài phần trăm CPU ở mọi lần đọc tham chiếu, và GC thread chạy song song chiếm thêm core. Nếu tốc độ cấp phát vượt tốc độ dọn, thread cấp phát bị chặn (allocation stall), log ghi `Allocation Stall`; cách chữa là thêm heap hoặc giảm cấp phát.
- G1 dùng write barrier (ghi nhận tham chiếu từ old sang young vào remembered set) và vẫn phải dừng app khi chép region. Đó là lý do pause của G1 tăng theo dữ liệu sống trong các region được chọn.
::::

::::deep[G1 hay ZGC cho một service Spring Boot]
:::tradeoff[G1 hay ZGC cho một service Spring Boot]{level=senior}
| Chọn | Khi nào |
| --- | --- |
| **G1** | Mặc định: throughput tốt, ít CPU phụ; pause vài chục tới trăm ms ổn với SLO p99 vài trăm ms |
| **ZGC** | GC pause hiện rõ trong p99/p999, heap hàng chục GB, SLO chặt; cần dư 10–20% CPU |
| **Parallel** | Job batch chỉ quan tâm tổng thời gian chạy |

Quyết định bằng load test ([performance test](/posts/performance-test-load-stress-soak)): so p99, CPU và throughput.
:::

- **G1** là mặc định hợp lý: throughput tốt, ít CPU phụ, pause vài chục tới trăm ms là chấp nhận được với đa số API có SLO p99 vài trăm ms. Ít cần chỉnh ngoài heap size.
- **ZGC** đáng chuyển khi GC pause hiện rõ trong p99/p999 (thấy trong GC log khớp với latency spike), heap lớn (hàng chục GB) hoặc SLO chặt (giao dịch, trading, gateway). Cần dư CPU khoảng 10–20% và heap dư chỗ để GC theo kịp.
- **Parallel** cho job batch chỉ quan tâm tổng thời gian chạy.
- Quyết định bằng số: chạy load test với từng GC, so p99 latency, CPU và throughput, đừng đổi vì "nghe nói nhanh hơn".
::::

::::deep[Đọc GC log và những cờ nên bỏ]
| Phần | Nghĩa |
| --- | --- |
| `Pause Young (Normal)` | Minor GC; `Pause Young (Mixed)` dọn cả region old; `Pause Full` dừng toàn bộ, đáng lo |
| `219M->147M(512M)` | Heap dùng trước → sau GC (tổng heap đã commit). Con số **sau GC** của các lần mixed/full chính là lượng dữ liệu sống; nó tăng mãi qua nhiều giờ là dấu hiệu leak |
| `30.663ms` | Thời gian app bị dừng |

:::pitfall[`System.gc()` và các cờ chép từ blog cũ]{level=mid}
- `System.gc()` gọi Full GC (trừ khi có `-XX:+DisableExplicitGC`); gọi nó trong code production hầu như luôn sai.
- Cờ của CMS (`-XX:+UseConcMarkSweepGC`), `-XX:PermSize`, `-XX:+PrintGCDetails` không còn: JVM mới báo lỗi hoặc cảnh báo khi khởi động. Log GC hiện đại dùng `-Xlog:gc*`. `-XX:+ZGenerational` cũng thừa từ JDK 24.
- Đặt `-Xmn`, `SurvivorRatio`, `NewRatio` cho G1 thường làm hại: G1 tự chỉnh young theo `MaxGCPauseMillis`, cố định nó thì G1 mất công cụ chính để giữ pause.
:::
::::

::::deep[Chi tiết từng loại OOM và cách xử lý OOMKilled]
| Thông báo | Vùng | Nguyên nhân hay gặp | Hướng xử lý |
| --- | --- | --- | --- |
| `Java heap space` | heap | leak (cache không giới hạn, listener, ThreadLocal); nạp quá nhiều (query không phân trang, `readAllBytes` file lớn); heap quá nhỏ | heap dump, sửa code; chỉ tăng heap khi live set thật sự lớn |
| `GC overhead limit exceeded` | heap | GC chiếm >98% thời gian mà thu hồi <2% heap. Lâu nay chỉ Parallel GC ném lỗi này; G1 trên JDK 21 ném thẳng `Java heap space` (đã chạy lại trên 21.0.13). G1 có giới hạn này từ JDK 26 (JDK-8212084), được backport về bản vá 25.0.3 | như trên |
| `Metaspace` | metaspace | sinh class động không giới hạn (proxy, script), ClassLoader leak khi redeploy | `VM.classloader_stats`, tìm loader bị giữ |
| `Cannot reserve N bytes of direct buffer memory` | bộ nhớ native | Netty, NIO, client Kafka/gRPC giữ direct buffer; mặc định giới hạn bằng `-Xmx` | `-XX:MaxDirectMemorySize`, kiểm tra buffer có được trả lại pool không |
| `unable to create native thread` | OS | quá nhiều thread (pool không giới hạn), `ulimit -u` hoặc `pids.max` của container | giới hạn pool, dùng virtual thread cho I/O chờ, kiểm tra limit |
| `Requested array size exceeds VM limit` | heap | cấp phát mảng gần `Integer.MAX_VALUE` phần tử | sửa logic tính kích thước |

`OutOfMemoryError` là JVM tự báo khi một vùng nó quản lý cạn; có stack trace, có heap dump. `OOMKilled` (exit code 137) là kernel giết process vì **tổng RSS** vượt memory limit của container; không có stack trace, không có heap dump, log chỉ dừng đột ngột.

:::pitfall[Pod bị `OOMKilled` không phải `OutOfMemoryError`]{level=senior}
`OOMKilled` (exit code 137) là kernel giết process vì **tổng RSS** vượt memory limit: không stack trace, không heap dump. Heap bình thường mà vẫn bị thì heap + metaspace + thread stack + direct buffer + code cache đã vượt limit.
:::

Xử lý: giảm `MaxRAMPercentage` (75% thường hợp lý), giới hạn direct memory và số thread, bật Native Memory Tracking để thấy vùng nào lớn. Chi tiết và thí nghiệm ở [bộ nhớ ảo và JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm).
::::

::::deep[Thí nghiệm: tạo ba loại OOM và đọc heap dump]
Chương trình nhận tham số `heap`, `direct`, `meta` và gây đúng loại `OutOfMemoryError` tương ứng khi chạy với giới hạn nhỏ (`-Xmx64m`, `-XX:MaxDirectMemorySize=32m`, `-XX:MaxMetaspaceSize=24m`). Với `heap`, bật heap dump rồi tìm object có retained size lớn nhất.

```java
import java.nio.ByteBuffer;
import java.util.*;

public class Oom {
    static final Map<Integer, byte[]> CACHE = new HashMap<>();   // "cache" không giới hạn

    public static void main(String[] args) throws Throwable {
        switch (args[0]) {
            case "heap" -> {
                for (int i = 0; ; i++) CACHE.put(i, new byte[1024 * 1024]);
            }
            case "direct" -> {
                List<ByteBuffer> keep = new ArrayList<>();
                while (true) keep.add(ByteBuffer.allocateDirect(1024 * 1024));
            }
            case "meta" -> {
                // nạp lại cùng một bytecode bằng loader mới mỗi vòng: mỗi lần là một class mới
                byte[] b = Oom.class.getResourceAsStream("Oom$Holder.class").readAllBytes();
                List<Object> keep = new ArrayList<>();
                while (true) {
                    ClassLoader cl = new ClassLoader(null) {
                        { keep.add(defineClass("Oom$Holder", b, 0, b.length)); }
                    };
                    keep.add(cl);
                }
            }
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static class Holder { int a; void m() {} }
}
```

Kết quả trên JDK 21 (`Overhead` chỉ là vòng lặp `map.put(i, "v" + i)` không dừng):

```text
$ java -Xmx64m -XX:+HeapDumpOnOutOfMemoryError Oom heap
java.lang.OutOfMemoryError: Java heap space
Dumping heap to java_pid4182.hprof ...
$ java -XX:MaxDirectMemorySize=32m Oom direct
java.lang.OutOfMemoryError: Cannot reserve 1048576 bytes of direct buffer memory (allocated: 33554432, limit: 33554432)
$ java -XX:MaxMetaspaceSize=24m Oom meta
java.lang.OutOfMemoryError: Metaspace
$ java -Xmx32m -XX:+UseParallelGC Overhead
java.lang.OutOfMemoryError: GC overhead limit exceeded
```

Trong dump (khoảng 35 MB), Dominator Tree chỉ ra `Oom.CACHE` (một `HashMap`) giữ gần toàn bộ heap; Path to GC Roots đi qua class `Oom` vì `CACHE` là field `static`. Bài `meta` cho thấy vì sao giữ reference tới loader (hay tới class nó nạp) làm metaspace không bao giờ được dọn.
::::

::::deep[Thí nghiệm: so pause của bốn collector]
Chạy với `-Xms512m -Xmx512m` lần lượt `-XX:+UseSerialGC`, `ParallelGC`, `G1GC`, `ZGC`, mỗi cái 3 lần, ghi kèm `-Xlog:gc`.

```java
public class Churn {
    public static void main(String[] args) {
        int window = 120_000;                       // 120k mảng 1 KB còn sống
        byte[][] live = new byte[window][];
        long start = System.nanoTime(), maxGap = 0, last = start;
        for (long i = 0; i < 40_000_000L; i++) {
            byte[] garbage = new byte[64];           // rác sống rất ngắn
            garbage[0] = (byte) i;
            if (i % 8 == 0) live[(int) (i / 8 % window)] = new byte[1024];   // thay dần dữ liệu sống
            if ((i & 0xFFFF) == 0) {                 // cứ ~65k vòng đo khoảng cách thời gian một lần
                long now = System.nanoTime();
                maxGap = Math.max(maxGap, now - last);
                last = now;
            }
        }
        System.out.printf("elapsed=%d ms, maxGap=%.1f ms%n",
            (System.nanoTime() - start) / 1_000_000, maxGap / 1e6);
    }
}
```

```bash
for gc in UseSerialGC UseParallelGC UseG1GC UseZGC; do
  for r in 1 2 3; do java -Xms512m -Xmx512m -XX:+$gc Churn; done
done
java -Xms512m -Xmx512m -XX:+UseZGC -Xlog:gc+phases Churn | grep Pause
```

Mẫu log của ZGC (JDK 25) cho thấy pause đo bằng micro giây:

```text
[0.029s][info][gc,phases] GC(0) Y: Pause Mark Start (Major) 0.006ms
[0.031s][info][gc,phases] GC(0) Y: Pause Mark End 0.006ms
[0.031s][info][gc,phases] GC(0) Y: Pause Relocate Start 0.006ms
```

Vì sao số của bạn có thể khác:

- Số core: ZGC và G1 mark song song cần core rảnh.
- JDK: ZGC trên JDK 21 mặc định chưa generational.
- JIT có thể xoá cấp phát `garbage` nhờ escape analysis (nên phải ghi vào `garbage[0]`).
- Đo bằng vòng lặp không thay được JMH hay load test thật.
::::

::::deep[Chi tiết từng bước tìm leak và giá của heap dump]
1. **Xác nhận**: heap sau mỗi GC lớn dần qua nhiều giờ dù tải không đổi (dashboard hoặc GC log). Heap dùng nhiều nhưng sau GC trở về mức cũ thì không phải leak.
2. **Xem nhanh không dừng app**: `jcmd <pid> GC.class_histogram | head -20` hai lần cách nhau vài phút; class nào tăng số instance là nghi phạm.
3. **Heap dump**: `jcmd <pid> GC.heap_dump /dumps/app.hprof` (dừng app vài giây tới vài chục giây tuỳ heap; với pod chạy nhiều bản, lấy từ một bản đã rút khỏi load balancer). Hoặc file do `HeapDumpOnOutOfMemoryError` để lại.
4. **Phân tích**: MAT → Leak Suspects và Dominator Tree. **Shallow size** là kích thước của riêng object; **retained size** là phần sẽ được giải phóng nếu object đó mất, tức thứ cần nhìn. Chọn object lớn nhất → Path to GC Roots (bỏ weak/soft ref) để thấy chuỗi giữ nó, ví dụ `static CACHE → HashMap → 2 triệu entry`.
5. **Sửa và chứng minh**: giới hạn cache (Caffeine với `maximumSize`, TTL), gỡ listener, `remove()` ThreadLocal trong `finally`; chạy soak test vài giờ xem old sau GC đi ngang.

:::tradeoff[Heap dump trên production: dữ liệu quý nhưng có giá]{level=senior}
- **Được**: bằng chứng chắc chắn ai giữ bộ nhớ, thứ log và metric không cho được.
- **Mất**: JVM dừng trong lúc ghi (heap 8 GB có thể mất hàng chục giây), file lớn bằng heap đang dùng, và **chứa dữ liệu thật**: token, mật khẩu, thông tin cá nhân. Lưu dump như dữ liệu nhạy cảm (mã hoá, xoá sau khi xong, không gửi qua chat).
- Thay thế nhẹ hơn: `GC.class_histogram` (vài giây), Java Flight Recorder bật sẵn với overhead ~1% (`jcmd <pid> JFR.start`), có sự kiện Old Object Sample cho leak.
:::
::::

## 5. Làm việc với AI

**Ý chính:** AI đọc GC log nhanh nhưng hay đề xuất cờ JVM chép từ blog cũ; tự kiểm từng cờ với phiên bản JDK và memory limit của pod.

**Giao cho AI:** tóm tắt GC log thành bảng pause theo giờ, so hai lần `GC.class_histogram`, viết soak test, dịch cờ cũ sang `-Xlog`.

**Tự kiểm trong code AI viết:**

- [ ] Không còn cờ đã xoá hoặc thừa: `UseConcMarkSweepGC`, `PermSize`, `PrintGCDetails`, `ZGenerational`.
- [ ] Heap cộng phần ngoài heap nhỏ hơn limit của pod; dùng `MaxRAMPercentage` (~75%).
- [ ] Không đặt `-Xmn`, `NewRatio` khi chạy G1.
- [ ] Có `HeapDumpOnOutOfMemoryError` với `HeapDumpPath` trỏ vào volume ghi được, kèm `ExitOnOutOfMemoryError`.
- [ ] Đổi collector phải kèm số đo trước/sau (p99, CPU, throughput).
- [ ] Code sửa leak có giới hạn kích thước hoặc TTL; `ThreadLocal.remove()` nằm trong `finally`.

**Prompt mẫu:**

```text
Đây là GC log 6 giờ của một service Spring Boot (JDK 25, G1, pod limit 2 GiB) và hai lần GC.class_histogram cách nhau 10 phút.
1. Lập bảng theo giờ: pause p99, pause max, heap sau GC của các lần mixed/full.
2. Heap sau GC có tăng đều không? Nếu có, class nào trong histogram tăng tương ứng.
3. Liệt kê giả thuyết leak, xếp theo bằng chứng; chỉ ra số liệu nào bác bỏ từng giả thuyết.
Không đề xuất cờ JVM mới cho tới khi tôi đồng ý với chẩn đoán.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: duyệt cấu hình AI viết, chọn collector, đọc sự cố bộ nhớ.

### Bài 1: Duyệt cấu hình JVM AI đề xuất

Pod limit 2 GiB, JDK 25. AI viết bộ cờ dưới đây, mô tả "tối ưu cho container 2 GiB, pause thấp, có heap dump". Tìm lỗi và sửa.

```bash
java -Xms2g -Xmx2g -XX:+UseG1GC -Xmn512m -XX:MaxGCPauseMillis=50 \
     -XX:+ZGenerational -XX:+PrintGCDetails \
     -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
```

::::deep[Lời giải Bài 1]
- `-Xmx2g` bằng đúng limit: heap cộng metaspace, thread stack, direct buffer, code cache vượt 2 GiB, pod bị `OOMKilled` mà không có heap dump. Dùng `-XX:MaxRAMPercentage=75`.
- `-Xmn512m` với G1 tắt khả năng tự co giãn young, nên `MaxGCPauseMillis=50` không giữ được; bỏ `-Xmn`, đặt pause mục tiêu theo SLO thật (200 ms mặc định thường đủ).
- `-XX:+ZGenerational` thừa (đang dùng G1, và cờ obsolete từ JDK 24); `-XX:+PrintGCDetails` không còn, dùng `-Xlog:gc*:file=...`.
- Thiếu `HeapDumpPath` trỏ vào volume ghi được: dump mặc định ghi vào thư mục làm việc, thường là filesystem tạm của container và mất khi pod khởi động lại. Thiếu `-XX:+ExitOnOutOfMemoryError`.
- Chứng minh: chạy load test với limit 2 GiB, xem RSS (`kubectl top pod`) so với limit và pause p99 trong GC log trước/sau.
::::

### Bài 2: Chọn G1 hay ZGC

Gateway thanh toán: heap 24 GB, SLO p99 < 50 ms, CPU 45% trên 8 core; G1 mixed pause 60–90 ms khớp các cú vọt p99. AI đưa hai phương án: (A) giữ G1, hạ `MaxGCPauseMillis` xuống 30; (B) chuyển ZGC. Chọn, giải thích, và nêu điều gì làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
- Chọn **ZGC**. Pause của G1 tăng theo dữ liệu sống trong region được chọn. Hạ pause mục tiêu chỉ làm G1 dọn ít mỗi lần, GC dày hơn, throughput giảm, và với 24 GB dữ liệu sống vẫn khó dưới 30 ms. ZGC giữ pause dưới 1 ms gần như không phụ thuộc heap, và còn dư ~55% CPU cho GC song song.
- Chứng minh bằng load test: so p99, CPU, throughput và `Allocation Stall` trong log ZGC.
- Lựa chọn đổi khi: CPU đã ở 85–90% (ZGC tranh CPU với app), máy ít core, hoặc SLO là throughput của batch (khi đó Parallel). Nếu pause đến từ leak hay premature promotion, sửa code trước khi đổi collector.
::::

### Bài 3: Đọc một sự cố

Sau deploy bản có "cache tỉ giá trong bộ nhớ", old sau GC tăng từ 500 MB lên 1,6 GB trong 5 giờ dù tải đều. G1 log có `Pause Full` mỗi 3 phút; `java.util.HashMap$Node` trong histogram tăng từ 1,2 lên 1,9 triệu sau 10 phút. Chẩn đoán, việc làm trong 15 phút tới, sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: **memory leak** (heap sau GC tăng đều với tải đều, Full GC dày dần), nghi phạm là map của cache mới không giới hạn.
- 15 phút tới: chụp heap dump từ một instance đã rút khỏi load balancer (`jcmd <pid> GC.heap_dump`), rồi rollback hoặc restart để cứu traffic. Đừng tăng `-Xmx`: chỉ lùi giờ chết.
- Sửa gốc: MAT → Dominator Tree theo retained size → Path to GC Roots để xác nhận `static` map của cache giữ các entry. Thay bằng Caffeine với `maximumSize` và TTL, thêm soak test vài giờ xem old sau GC đi ngang, và alert khi old sau GC vượt 70% heap.
::::

## Ghi nhớ

- [ ] Rác là không còn đường từ GC root; leak là còn giữ tham chiếu không cần.
- [ ] G1 mặc định; ZGC khi pause hiện trong p99 và còn dư CPU; chọn bằng load test.
- [ ] Heap **sau GC** tăng mãi qua nhiều giờ là dấu hiệu leak.
- [ ] Đọc chữ sau dấu hai chấm của OOM; `OOMKilled` là kernel, không phải JVM.
- [ ] Đọc heap dump bằng MAT theo retained size.
- [ ] Duyệt cờ JVM AI đề xuất theo phiên bản JDK, memory limit và số đo trước/sau.

## Tham khảo

- OpenJDK: [JEP 490](https://openjdk.org/jeps/490), [JEP 519](https://openjdk.org/jeps/519), [JEP 521](https://openjdk.org/jeps/521), [JEP 522](https://openjdk.org/jeps/522), [JEP 523](https://openjdk.org/jeps/523), [JEP 534](https://openjdk.org/jeps/534)
- [JDK-8212084: G1 implement UseGCOverheadLimit](https://bugs.openjdk.org/browse/JDK-8212084); backport sang 25.0.3: [commit d3a008f](https://github.com/openjdk/jdk25u/commit/d3a008f108feaa6950b9972e5c8162e8ca47fd7c)
- [JDK 27 (OpenJDK)](https://openjdk.org/projects/jdk/27/): GA 15/9/2026, gồm JEP 523 và JEP 534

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
