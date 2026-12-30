---
title: "JVM bên trong: các vùng nhớ runtime, nạp class và ClassLoader"
description: "Mỗi lần deploy lại trên Tomcat, app để lại 80 MB không ai dọn, tới lần thứ sáu thì hết metaspace. Muốn tìm ra ai giữ chỗ đó, cần biết thứ gì nằm ở đâu trong bộ nhớ, class được nạp ra sao, và vì sao hai class trùng tên lại là hai kiểu khác nhau."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

:::summary
Biến cục bộ nằm trên stack của từng thread, object và giá trị của field `static` nằm trên heap, còn phần mô tả class nằm ở metaspace. Một class được nhận diện bằng tên cộng với ClassLoader đã nạp nó. ClassLoader cũ chỉ được dọn khi không còn gì trỏ tới, nên một thread quên tắt là đủ giữ lại cả app cũ.
:::

::::sheet
### Các vùng nhớ runtime
Mỗi thread có riêng một stack và một PC register ghi lệnh đang chạy. Mọi thread dùng chung heap, metaspace và code cache.

| Vùng | Chứa gì | Đầy thì |
| --- | --- | --- |
| Stack (mỗi thread) | frame: biến cục bộ, operand | `StackOverflowError` |
| Heap (chung) | object, mảng, object `Class` | `Java heap space` |
| Metaspace (native) | metadata class, bytecode | `OOM: Metaspace` |
| Code cache | mã máy do JIT sinh | JIT dừng, app chậm hẳn |

### Field static nằm trên heap
Từ JDK 8 không còn PermGen. Giá trị của field `static` nằm trong object `Class` trên heap, còn **metaspace** chỉ giữ phần mô tả class.

```java
class Booking {
  static int created;   // trong Booking.class, heap
  final String code;    // trong object Booking, heap
  void f() {
    int n = 1;          // trong frame, stack
  }
}
```

### Các bước nạp và khởi tạo class
JVM chỉ khởi tạo class ở lần dùng đầu tiên. Khi đó `<clinit>` (các dòng gán `static` và khối `static {}`) chạy đúng một lần, có lock của JVM.

```mermaid
flowchart TD
  L["Loading: đọc bytes, tạo Class"] --> V["Verify: bytecode hợp lệ"]
  V --> P["Prepare: static = 0/null"]
  P --> R["Resolve: tên → địa chỉ"]
  R --> I["Initialize: chạy clinit"]
```

### Cây ClassLoader và parent delegation
Với **parent delegation**, loader hỏi loader cha trước, cha không có mới tự nạp. Nhờ vậy cả JVM chỉ có một `java.lang.String` của JDK.

```mermaid
flowchart TD
  C["Loader riêng: Tomcat, Spring Boot"] --> A["Application: classpath"]
  A --> P["Platform: java.sql, java.xml"]
  P --> B["Bootstrap: java.base"]
```

### Các lỗi nạp class thường gặp
JVM nhận diện một class bằng tên và loader đã định nghĩa nó. Hai loader nạp cùng file `.class` sẽ tạo ra hai kiểu khác nhau.

| Lỗi | Nguyên nhân hay gặp |
| --- | --- |
| `X cannot be cast to X` | Hai loader nạp cùng class |
| `ClassNotFoundException` | Code nạp class theo tên mà không thấy |
| `NoClassDefFoundError` | Thiếu jar lúc chạy, hoặc `<clinit>` từng lỗi |

### ClassLoader leak khi redeploy
**ClassLoader leak** xảy ra khi còn tham chiếu tới class hoặc object của app cũ. Loader cũ không được dọn nên metaspace tăng sau mỗi lần redeploy.

- App không tắt thread hoặc thread pool của nó
- `ThreadLocal` còn giá trị trên thread của server
- JDBC driver còn đăng ký trong `DriverManager`
- Kiểm tra bằng `jcmd <pid> VM.classloader_stats` và heap dump

### Ghi nhớ
- Mỗi thread có stack riêng, còn heap và metaspace dùng chung.
- Một `static Map` tăng mãi sẽ làm đầy heap.
- Đọc hằng số biết lúc biên dịch không làm class khởi tạo.
- Khi tự viết loader, override `findClass` và giữ nguyên `loadClass`.
### Điểm phỏng vấn
- JVM chia bộ nhớ thế nào? → Mỗi thread có PC và stack, còn heap, metaspace, code cache dùng chung.
- Parent delegation để làm gì? → Class của JDK chỉ có một bản và app không thay được.
- Vì sao có lỗi `Order cannot be cast to Order`? → Hai ClassLoader cùng nạp class đó.
### Lỗi thường gặp
- Nói giá trị field `static` nằm ở metaspace, trong khi nó ở heap.
- Đọc file trong `<clinit>`, lỗi một lần là class không dùng được nữa.
- Đặt memory limit cho container theo `-Xmx` mà quên metaspace và stack.
::::

Team chạy app trên Tomcat và deploy lại mà không khởi động lại server. Mỗi lần như vậy, bộ nhớ tăng thêm khoảng 80 MB rồi ở nguyên đó. Lần thứ sáu thì cả server dừng với `OutOfMemoryError: Metaspace`. Có người tăng `-Xmx`, và lần sau server vẫn dừng với đúng lỗi đó, vì `-Xmx` chỉ chỉnh kích thước heap.

## Stack, heap và metaspace chứa những gì

**Biến cục bộ nằm trên stack, object nằm trên heap, phần mô tả class nằm ở metaspace. Mỗi vùng đầy thì báo một lỗi khác nhau.**

```java
public class Booking {
    static int created = 0;                 // giá trị nằm trong object Booking.class (heap)
    private final String code;              // field instance: trong object Booking (heap)

    static Booking open(String code) {
        int len = code.length();            // biến cục bộ: trong frame trên stack
        return new Booking(code);           // tham chiếu trong frame, object trên heap
    }
    Booking(String code) { this.code = code; created++; }
}
```

| Vùng | Chứa gì | Khi nào đầy |
| --- | --- | --- |
| Stack, mỗi thread một cái, mặc định 1 MB trên Linux x64 | Mỗi lần gọi hàm một frame, hàm trả về thì frame mất | Đệ quy không dừng, ném `StackOverflowError` |
| Heap, dùng chung | Mọi object, cả giá trị field `static` (từ JDK 8) | Ví dụ một `static Map` phình mãi |
| Metaspace | Method, field, bytecode của class | Class được nạp thêm mà không được dọn |

Số class của một app bình thường gần như đứng yên sau khi khởi động. Metaspace tăng mãi là bất thường, và deploy lại nhiều lần có thể gây ra.

## Thời điểm khởi tạo class và lỗi NoClassDefFoundError

**Khối `static { }` và các dòng gán `static` chạy đúng một lần, khi class được dùng lần đầu. Ném lỗi ở đó thì class hỏng luôn, JVM không thử lại.**

Vì vậy đừng đọc file hay mở kết nối trong đó. Hai thread cùng dùng class lúc đó thì một thread khởi tạo, thread kia chờ.

| Lỗi | Nghĩa |
| --- | --- |
| `ExceptionInInitializerError` | Lần đầu khởi tạo ném lỗi, có kèm nguyên nhân |
| `NoClassDefFoundError: Could not initialize class` | Các lần sau đó. Đừng đi tìm jar, hãy tìm lần lỗi đầu tiên trong log |
| `NoClassDefFoundError` không có chữ "initialize" | Biên dịch có class, lúc chạy thì không, thường do jar để scope `provided` |
| `ClassNotFoundException` | Code chủ động tìm class theo tên mà không thấy |

## Lỗi ClassCastException khi hai ClassLoader nạp cùng class

**Với JVM, một class được nhận ra bằng tên và ClassLoader đã nạp nó. Cùng một file nạp hai lần là hai kiểu khác nhau, không ép qua lại được.**

Vì vậy mới có câu lỗi `class com.shop.Order cannot be cast to class com.shop.Order`: `Order.class` nằm ở cả app lẫn thư mục chung của server. Chạy với `-Xlog:class+load` để xem từng class tới từ jar nào, rồi bỏ bớt một bản.

| Loader | Tìm class ở đâu trước |
| --- | --- |
| Thông thường | Hỏi loader cha trước, nên cả JVM chỉ có một `java.lang.String` |
| Của từng app trong Tomcat, hệ plugin | Trong app trước, để hai app dùng hai version thư viện khác nhau |

## ClassLoader leak khi deploy lại trên Tomcat

**Deploy lại là bỏ loader cũ, tạo loader mới. Chỉ một tham chiếu còn sót tới object của app là đủ giữ lại loader cũ và mọi class của nó.**

```java
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // class của app
// Thread của Tomcat sống qua redeploy -> giữ PriceFormatter -> giữ loader cũ -> metaspace không giảm
// Sửa: FMT.remove() trong finally của mỗi request
```

Tìm tham chiếu đang giữ loader cũ:

1. Chạy `jcmd <pid> VM.classloader_stats` sau vài lần deploy lại. Nhiều loader của webapp cùng tồn tại là đang bị leak.
2. Lấy heap dump, mở bằng Eclipse MAT, chọn loader cũ và xem Path to GC Roots.
3. Ngoài `ThreadLocal`, hãy xem thread app tự tạo mà không tắt, và JDBC driver còn đăng ký trong `DriverManager`.

Nếu được chọn, mình bỏ kiểu deploy đè này và mỗi lần deploy là một container mới. Process cũ dừng thì hệ điều hành thu hồi toàn bộ bộ nhớ.

Phần [garbage collector](https://steelreed.com/posts/garbage-collector-g1-zgc-va-oom/) nói kỹ hơn về GC root và cách đọc heap dump.

## Bài tập

### Bài 1: Tìm nguyên nhân lỗi NoClassDefFoundError

Log production, lần đầu gọi `PricingRules`: `ExceptionInInitializerError`, caused by `NumberFormatException: For input string: ""`. Mọi lần sau: `NoClassDefFoundError: Could not initialize class PricingRules`. AI đọc dòng sau và đề xuất thêm jar thiếu vào classpath. Bạn trả lời sao, và sửa ở đâu?

::::deep[Lời giải Bài 1]
Không thiếu jar nào. Class có đó, nhưng đoạn khởi tạo của nó từng ném lỗi nên JVM không cho dùng nữa. Dòng đầu tiên chỉ ra chỗ hỏng, kiểu như `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` với biến môi trường để rỗng.

Điền biến môi trường rồi khởi động lại là chạy. Để lần sau biết sớm, đưa giá trị này vào `@ConfigurationProperties` có `@Validated`: thiếu là app không khởi động, kèm câu báo rõ ràng, thay vì đợi tới khách đầu tiên.
::::

### Bài 2: Tìm thread đang giữ ClassLoader cũ

`VM.classloader_stats` cho thấy 6 `ParallelWebappClassLoader`. Trong heap dump, loader cũ bị giữ bởi `Thread "pool-3-thread-1"` qua một `ThreadLocal`. Tên thread này nói gì, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
`pool-3-thread-1` là tên mặc định khi gọi `Executors.new...`, còn thread của Tomcat tên là `http-nio-...`. Vậy app đã tự tạo executor và không tắt nó khi bị gỡ ra. Thread sống tiếp, giữ object của app cũ, kéo theo cả loader.

Trong 15 phút đầu, khởi động lại hẳn Tomcat để lấy lại metaspace.

Sửa gốc: tắt executor trong `@PreDestroy`, hoặc khai nó thành bean để Spring tắt giùm. Thêm `ThreadLocal.remove()` trong `finally`. Đặt tên cho thread pool nữa, để lần sau đọc dump biết ngay thread do phần nào của app tạo ra.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| runtime data area | /ˈrʌn.taɪm ˈdeɪ.tə ˈer.i.ə/ | vùng nhớ lúc chạy | "The JVM spec defines per-thread and shared runtime data areas." |
| stack frame | /stæk freɪm/ | khung của một lần gọi method | "Each method call pushes a frame with locals and an operand stack." |
| metaspace | /ˈmet.ə.speɪs/ | vùng metadata class (native) | "Metaspace replaced PermGen in Java 8 and lives in native memory." |
| class mirror | /klæs ˈmɪr.ɚ/ | object `Class` đại diện class | "Static fields are stored in the class mirror on the heap." |
| parent delegation | /ˈper.ənt ˌdel.əˈɡeɪ.ʃən/ | hỏi loader cha trước | "Parent delegation guarantees a single java.lang.String." |
| defining loader | /dɪˈfaɪ.nɪŋ ˈloʊ.dɚ/ | loader đã định nghĩa class | "A class is identified by its name plus its defining loader." |
| static initializer | /ˈstæt.ɪk ɪˈnɪʃ.əl.aɪ.zɚ/ | khối khởi tạo static | "The static initializer runs once, under a lock held by the JVM." |
| tiered compilation | /tɪrd ˌkɑːm.pəˈleɪ.ʃən/ | biên dịch nhiều tầng C1/C2 | "Tiered compilation starts with C1 and promotes hot methods to C2." |
| deoptimization | /diːˌɑːp.tə.məˈzeɪ.ʃən/ | bỏ code đã tối ưu, quay về thông dịch | "A new subtype can trigger deoptimization of an inlined call." |
| classloader leak | /ˈklæsˌloʊ.dɚ liːk/ | rò loader làm class không được dỡ | "A thread that outlives the app is a classic classloader leak." |
