---
title: "JVM bên trong: các vùng nhớ runtime, nạp class và ClassLoader"
description: "Một chương trình Java nằm ở đâu trong bộ nhớ khi chạy: heap, stack, metaspace, PC register, code cache; class được nạp, liên kết và khởi tạo thế nào; cây ClassLoader, parent delegation, vì sao cùng tên class mà khác kiểu, và ClassLoader leak."
date: 2026-11-19
area: java-core
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

:::summary
```mermaid
flowchart LR
  CLS[".class bytecode"] --> CL["ClassLoader: load, link, init"]
  CL --> META["Metaspace: metadata class"]
  CL --> MIRROR["Object Class trên heap: field static"]
  META --> T["Mỗi thread: PC + stack frame"]
  T --> HEAP["Heap: object, mảng"]
```

- Riêng mỗi thread: PC register, JVM stack, native stack. Dùng chung: heap, metaspace, code cache.
- Object và mảng trên heap; biến cục bộ trong frame; giá trị field `static` trong object `Class` trên **heap** (từ JDK 8).
- Class qua ba bước: loading, linking, initialization (`<clinit>`) ở lần dùng thật đầu tiên, chỉ một lần.
- Ba loader (bootstrap, platform, application) hỏi cha trước; class xác định bởi **tên + loader đã định nghĩa nó**.
- Static map, `ThreadLocal`, thread chưa dừng giữ class của loader con: metaspace phình sau mỗi redeploy.

**Đọc tiếp nếu:** bạn từng gặp `ClassCastException: Cannot cast X to X`, `Metaspace` OOM sau vài lần redeploy, hay `NoClassDefFoundError` lúc chạy.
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

## 1. Vấn đề

App chạy trên Tomcat, mỗi lần hot redeploy metaspace tăng khoảng **80 MB**; tới lần thứ 6 thì `OutOfMemoryError: Metaspace`. Cùng tuần, một plugin báo `ClassCastException: class com.shop.Order cannot be cast to class com.shop.Order`: cùng tên, khác loader.

## 2. Ý chính

| Vùng | Riêng hay chung | Chứa gì | Lỗi khi đầy |
| --- | --- | --- | --- |
| JVM stack | mỗi thread | frame: biến cục bộ, operand stack | `StackOverflowError` (mặc định `-Xss` 1 MB trên Linux x64) |
| Heap | chung | object, mảng, object `Class`, string pool | `Java heap space` |
| Metaspace | chung | metadata class: method, field, bytecode | `Metaspace` |

Từ JDK 8 PermGen bị bỏ. `static Map` phình to làm đầy **heap**; metaspace chỉ đầy khi quá nhiều class (proxy sinh động, loader rò khi redeploy).

Class được nạp lazy, khởi tạo ở lần dùng thật đầu tiên (`new`, gọi method `static`). JVM giữ lock khi chạy `<clinit>`, nên khởi tạo class thread-safe sẵn. `<clinit>` ném exception thì class hỏng vĩnh viễn trong loader đó.

### 2.1 Loader và các lỗi hay gặp

Mỗi loader hỏi cha trước khi tự tìm (**parent delegation**). Tomcat và hệ plugin có loader riêng, đôi khi tìm ở mình trước.

| Lỗi | Khi nào | Hay do |
| --- | --- | --- |
| `ClassNotFoundException` | nạp theo tên (`Class.forName`) không thấy | thiếu jar, sai tên, sai loader |
| `NoClassDefFoundError` | biên dịch có class, lúc chạy không nạp được | jar scope `provided`, hoặc `<clinit>` từng ném |
| `ClassCastException: X to X` | cùng tên, hai loader định nghĩa | jar bị nhân đôi ở app và ở thư mục chung |
| `Metaspace` OOM sau redeploy | loader cũ không được GC | static map, `ThreadLocal`, thread chưa dừng, JDBC driver chưa deregister |

Một loader và mọi class của nó chỉ được GC khi **không còn gì** trỏ tới bất kỳ class nào trong đó.

## 3. Trong Java

Chỗ mỗi thứ nằm, và một rò loader hay gặp.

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

// Rò loader khi redeploy: một thread sống lâu giữ class của app
static final ThreadLocal<PriceFormatter> FMT = ThreadLocal.withInitial(PriceFormatter::new);   // PriceFormatter: class của app
// Thread của Tomcat sống qua redeploy -> giữ PriceFormatter -> giữ loader cũ -> metaspace không giảm
// Sửa: FMT.remove() trong finally của mỗi request, hoặc không dùng ThreadLocal cho class của app
```

Xem class nạp từ jar nào bằng `-Xlog:class+load`. Ngôn ngữ khác: .NET có `AssemblyLoadContext` với bài toán unload tương tự; Node.js cache module theo đường dẫn.

::::deep[Tìm loader rò và đọc bytecode]
- Sau vài lần redeploy, `jcmd <pid> VM.classloader_stats` cho thấy số loader và metaspace của mỗi loader. Heap dump → MAT → tìm `WebappClassLoader` cũ → Path to GC Roots để thấy ai giữ nó.
- Thủ phạm hay gặp: `static` map trong class của JDK hay thư viện dùng chung chứa object của app, `ThreadLocal` trên thread pool của server, thread do app tạo nhưng không dừng khi undeploy, JDBC driver tự đăng ký vào `DriverManager`.
- Bytecode của method có offset ở bên trái, đúng giá trị PC giữ; lệnh nhảy (`if_icmple`, `goto`) chỉ là gán PC. `this` là biến cục bộ slot 0 của method instance.
- **Escape analysis** của JIT có thể bỏ cấp phát cho object không thoát khỏi method: "object luôn trên heap" đúng về ngữ nghĩa, không luôn đúng về cài đặt. Nhớ điều này khi đọc benchmark.
- RSS thật còn gồm thread stack của OS, direct buffer, cấu trúc của GC: xem [bộ nhớ ảo và JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm).
::::

## 4. Làm việc với AI

**Giao cho AI:** đọc `-Xlog:class+load` để chỉ ra class nạp từ jar nào, đọc `mvn dependency:tree` tìm jar trùng, giải thích bytecode từ `javap`.

**Tự kiểm trong code AI viết:**

- [ ] Không có `static` map không giới hạn giữ object theo request.
- [ ] Mọi `ThreadLocal.set` có `remove()` trong `finally`.
- [ ] Thread và executor do app tạo được dừng khi shutdown.
- [ ] Không có jar trùng ở hai tầng loader (app và thư mục chung của server).

## 5. Bài tập

### Bài 1: Đọc `NoClassDefFoundError`

Log production: lần đầu gọi `PricingRules` thấy `ExceptionInInitializerError` caused by `NumberFormatException: For input string: ""`; mọi lần sau là `NoClassDefFoundError: Could not initialize class PricingRules`. AI đề xuất "thêm jar thiếu vào classpath". Bạn có đồng ý không?

::::deep[Lời giải Bài 1]
Không. Jar không thiếu: `NoClassDefFoundError: Could not initialize class` nghĩa là `<clinit>` của `PricingRules` đã từng ném exception, và class đó hỏng vĩnh viễn trong loader. Gốc là dòng đầu: `static final int MAX = Integer.parseInt(System.getenv("PRICING_MAX"))` với biến môi trường rỗng.

Sửa: validate cấu hình lúc khởi động với thông báo rõ (Spring `@ConfigurationProperties` + `@Validated`), không parse trong `static`. Muốn thấy gốc lỗi thì luôn tìm lần **đầu tiên** trong log.
::::

### Bài 2: Đọc sự cố metaspace sau redeploy

Mỗi lần redeploy trên Tomcat, metaspace tăng 80 MB và không giảm. `VM.classloader_stats` cho thấy 6 `ParallelWebappClassLoader`. Heap dump: loader cũ bị giữ bởi `Thread "pool-3-thread-1"` qua `ThreadLocal`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** app tạo executor `pool-3` nhưng không tắt khi undeploy; thread đó sống tiếp, giữ `ThreadLocal` chứa object của app, nên loader cũ và mọi class của nó không được GC.
- **15 phút:** restart cả Tomcat (thay vì redeploy) để giải phóng metaspace.
- **Sửa gốc:** tắt executor trong `@PreDestroy` hoặc dùng bean Spring được context quản lý; `ThreadLocal.remove()` trong `finally`. Tốt hơn: deploy bằng container mới thay vì hot redeploy.
::::

## Tóm tắt

- Stack riêng mỗi thread; heap, metaspace, code cache dùng chung.
- Giá trị field `static` nằm trên heap; metaspace chứa metadata class.
- `<clinit>` chạy một lần, thread-safe; ném exception thì class hỏng vĩnh viễn.
- Class xác định bởi tên + loader; cùng tên khác loader là hai kiểu khác nhau.
- Loader chỉ được GC khi không còn gì trỏ tới class của nó.

Đọc thêm: [Garbage collector: G1, ZGC và OutOfMemoryError](/posts/garbage-collector-g1-zgc-va-oom).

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

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
