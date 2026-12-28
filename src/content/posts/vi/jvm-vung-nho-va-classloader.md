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
Mỗi thread có riêng **PC register** (đang chạy tới lệnh nào) và **stack**; mọi thread dùng chung **heap**, metaspace và code cache.

| Vùng | Chứa gì | Đầy thì |
| --- | --- | --- |
| Stack (mỗi thread) | frame: biến cục bộ, operand | `StackOverflowError` |
| Heap (chung) | object, mảng, object `Class` | `Java heap space` |
| Metaspace (native) | metadata class, bytecode | `OOM: Metaspace` |
| Code cache | mã máy do JIT sinh | JIT dừng, app chậm hẳn |

### Field static nằm ở đâu
Từ JDK 8, PermGen bị bỏ: **giá trị** field `static` nằm trong object `Class` (class mirror) trên **heap**, metaspace chỉ giữ metadata.

```java
class Booking {
  static int created;   // trong Booking.class, heap
  final String code;    // trong object Booking, heap
  void f() {
    int n = 1;          // trong frame, stack
  }
}
```

### Lifecycle của một class
Class được nạp **lazy**. `<clinit>` (gán `static`, khối `static {}`) chỉ chạy ở lần dùng thật đầu tiên, đúng một lần, dưới lock của JVM.

```mermaid
flowchart TD
  L["Loading: đọc bytes, tạo Class"] --> V["Verify: bytecode hợp lệ"]
  V --> P["Prepare: static = 0/null"]
  P --> R["Resolve: tên → địa chỉ"]
  R --> I["Initialize: chạy clinit"]
```

### Cây ClassLoader
**Parent delegation**: hỏi loader cha trước, cha không có mới tự nạp. Nhờ vậy `java.lang.String` luôn là bản của JDK và chỉ có một bản.

```mermaid
flowchart TD
  C["Loader riêng: Tomcat, Spring Boot"] --> A["Application: classpath"]
  A --> P["Platform: java.sql, java.xml"]
  P --> B["Bootstrap: java.base"]
```

### Đọc lỗi nạp class
Một class được xác định bởi **tên + loader đã định nghĩa nó**. Hai loader nạp cùng file `.class` cho ra hai kiểu khác nhau.

| Lỗi | Nguyên nhân hay gặp |
| --- | --- |
| `X cannot be cast to X` | Hai loader nạp cùng class |
| `ClassNotFoundException` | Chủ động nạp theo tên, không thấy |
| `NoClassDefFoundError` | Thiếu jar lúc chạy, hoặc `<clinit>` từng lỗi |

### ClassLoader leak khi redeploy
Loader chỉ được dỡ khi **không còn gì** trỏ tới class hay object nó nạp. Một đường dây sót lại là metaspace phình sau mỗi lần redeploy.

- Thread, thread pool của app không dừng
- `ThreadLocal` trên thread của server
- JDBC driver còn đăng ký trong `DriverManager`
- Kiểm tra: `jcmd <pid> VM.classloader_stats`, heap dump

### Ghi nhớ
- Riêng mỗi thread: PC, stack. Chung: heap, metaspace, code cache.
- Static collection phình làm đầy heap, không phải metaspace.
- Đọc hằng `static final` không kích hoạt khởi tạo class.
- Loader tự viết: override `findClass`, không override `loadClass`.
### Điểm phỏng vấn
- JVM chia bộ nhớ thế nào? → Thread: PC, stack; chung: heap, metaspace, code cache.
- Parent delegation để làm gì? → Class lõi chỉ một bản, app không thay được.
- `Order cannot be cast to Order`? → Class bị hai ClassLoader khác nhau nạp.
### Lỗi thường gặp
- Nói "static nằm trong method area": đó là mô hình trước JDK 8.
- Để `<clinit>` đọc file, mở connection; lỗi thành `NoClassDefFoundError` mãi.
- Đặt memory limit container chỉ theo `-Xmx`, quên metaspace và stack.
::::

Team chạy app trên Tomcat và deploy lại mà không khởi động lại server. Mỗi lần như vậy, bộ nhớ tăng thêm khoảng 80 MB rồi ở nguyên đó. Lần thứ sáu thì cả server dừng với `OutOfMemoryError: Metaspace`. Có người tăng `-Xmx`, và lần sau nó vẫn chết đúng như cũ.

`-Xmx` chỉ chỉnh heap, trong khi chỗ đầy là chỗ khác. Muốn biết phải sửa gì thì xem thứ gì nằm ở đâu đã.

## Chỗ ở của từng thứ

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

Mỗi thread có một stack riêng. Gọi `open` thì thêm một ô (frame) chứa biến cục bộ, hàm trả về thì ô đó mất. Đệ quy không dừng làm stack đầy và ném `StackOverflowError`. Mặc định trên Linux x64 mỗi stack được 1 MB.

Mọi object nằm trên heap, dùng chung cho tất cả các thread. Field `static` cũng vậy: từ JDK 8, giá trị của nó nằm trong object `Booking.class`, và object này ở trên heap. Vì thế một `static Map` phình mãi sẽ làm đầy heap.

Metaspace giữ phần mô tả: class có những method nào, field nào, bytecode ra sao. Số class của một app bình thường gần như đứng yên sau khi khởi động, nên metaspace cũng đứng yên. Nó tăng hoài thì có nghĩa là class cứ được nạp thêm mà không được dọn. Deploy lại là một cách làm ra chuyện đó.

## Class nạp muộn, và chỉ khởi tạo một lần

JVM không nạp hết class lúc khởi động. Một class chỉ được khởi tạo khi có người dùng thật lần đầu, như `new` hoặc gọi method `static`. Lúc đó các dòng gán `static` và khối `static { }` mới chạy, đúng một lần, và JVM lo luôn chuyện hai thread cùng tới.

Đừng để việc dễ hỏng trong đó. Nếu đoạn khởi tạo ném lỗi, class bị đánh dấu hỏng luôn, JVM không thử lại. Lần gọi đầu bạn thấy `ExceptionInInitializerError` kèm nguyên nhân. Từ lần thứ hai chỉ còn `NoClassDefFoundError: Could not initialize class`, nghe như thiếu file jar, và nhiều người đi tìm jar cả buổi. Hãy tìm lần lỗi đầu tiên trong log.

Còn khi đúng là thiếu thì có hai câu gần giống nhau. `ClassNotFoundException` là code chủ động đi tìm một class theo tên mà không thấy. `NoClassDefFoundError` không kèm chữ "initialize" là lúc biên dịch có class đó, tới lúc chạy thì không, thường do jar để scope `provided`.

## Order không ép được sang Order

Cùng tuần đó, một plugin báo `class com.shop.Order cannot be cast to class com.shop.Order`. Đọc hai lần vẫn thấy cùng một tên.

Người đi nạp class gọi là ClassLoader, và một JVM có nhiều cái, xếp thành cây. Khi cần một class, loader hỏi loader cha trước, cha không có mới tự tìm. Nhờ vậy `java.lang.String` trong cả JVM chỉ có một bản, app của bạn không thay được. Tomcat và các hệ plugin thêm loader riêng cho từng app để hai app dùng hai version thư viện khác nhau, và loader này tìm trong app trước.

Với JVM, danh tính của một class gồm tên và loader đã nạp nó. Cùng một file `Order.class` nằm ở cả app lẫn thư mục chung của server thì có thể được nạp hai lần, thành hai kiểu không liên quan gì tới nhau. Chạy với `-Xlog:class+load` để xem từng class tới từ jar nào, rồi bỏ bớt một bản.

## Ai còn giữ app cũ

Quay lại Tomcat. Deploy lại nghĩa là bỏ loader cũ, tạo loader mới. Loader cũ cùng mọi class của nó chỉ được dọn khi không còn gì trỏ tới bất cứ thứ gì trong đó. Chỉ cần sót một đường:

```java
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // class của app
// Thread của Tomcat sống qua redeploy -> giữ PriceFormatter -> giữ loader cũ -> metaspace không giảm
// Sửa: FMT.remove() trong finally của mỗi request
```

`PriceFormatter` chỉ là một object nhỏ. Nhưng object nào cũng biết class của mình, class biết loader, loader giữ mọi class của app. Thế là 80 MB nằm lại.

Để tìm thủ phạm, chạy `jcmd <pid> VM.classloader_stats` sau vài lần deploy lại. Thấy nhiều loader của webapp cùng sống là đúng bệnh. Sau đó lấy heap dump, mở bằng Eclipse MAT, chọn loader cũ và xem Path to GC Roots. Ngoài `ThreadLocal`, hay gặp nhất là thread do app tự tạo mà không tắt, và JDBC driver còn đăng ký trong `DriverManager`.

Nếu được chọn, mình bỏ hẳn kiểu deploy đè này và mỗi lần deploy là một container mới. Process cũ chết thì chẳng còn gì để rò.

Phần [garbage collector](https://steelreed.com/posts/garbage-collector-g1-zgc-va-oom/) nói kỹ hơn về GC root và cách đọc heap dump.

## Bài tập

### Bài 1: Thiếu jar hay không

Log production, lần đầu gọi `PricingRules`: `ExceptionInInitializerError`, caused by `NumberFormatException: For input string: ""`. Mọi lần sau: `NoClassDefFoundError: Could not initialize class PricingRules`. AI đọc dòng sau và đề xuất thêm jar thiếu vào classpath. Bạn trả lời sao, và sửa ở đâu?

::::deep[Lời giải Bài 1]
Không thiếu jar nào. Class có đó, nhưng đoạn khởi tạo của nó từng ném lỗi nên JVM không cho dùng nữa. Dòng đầu tiên chỉ ra chỗ hỏng, kiểu như `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` với biến môi trường để rỗng.

Điền biến môi trường rồi khởi động lại là chạy. Để lần sau biết sớm, đưa giá trị này vào `@ConfigurationProperties` có `@Validated`: thiếu là app không khởi động, kèm câu báo rõ ràng, thay vì đợi tới khách đầu tiên.
::::

### Bài 2: Sáu loader cùng sống

`VM.classloader_stats` cho thấy 6 `ParallelWebappClassLoader`. Trong heap dump, loader cũ bị giữ bởi `Thread "pool-3-thread-1"` qua một `ThreadLocal`. Tên thread này nói gì, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
`pool-3-thread-1` là tên mặc định khi gọi `Executors.new...`, còn thread của Tomcat tên là `http-nio-...`. Vậy app đã tự tạo executor và không tắt nó khi bị gỡ ra. Thread sống tiếp, giữ object của app cũ, kéo theo cả loader.

Trong 15 phút đầu, khởi động lại hẳn Tomcat để lấy lại metaspace.

Sửa gốc: tắt executor trong `@PreDestroy`, hoặc khai nó thành bean để Spring tắt giùm. Thêm `ThreadLocal.remove()` trong `finally`. Và đặt tên cho thread pool, lần sau đọc dump là biết ngay của ai.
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
