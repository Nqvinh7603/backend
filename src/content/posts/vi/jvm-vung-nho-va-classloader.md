---
title: "JVM bên trong: các vùng nhớ runtime, nạp class và ClassLoader"
description: "Một chương trình Java nằm ở đâu trong bộ nhớ khi chạy: heap, stack, metaspace, PC register, code cache; class được nạp, liên kết và khởi tạo thế nào; cây ClassLoader, parent delegation, vì sao cùng tên class mà khác kiểu, và ClassLoader leak."
date: 2026-11-19
area: java-core
level: senior
kind: concept
series: backend-advanced
tags: [jvm, classloader, metaspace, bytecode, class-loading]
---

Phỏng vấn senior Java gần như luôn hỏi "JVM chia bộ nhớ thế nào" và "ClassLoader hoạt động ra sao". Bài này trả lời bằng thí nghiệm trên JDK 21, đủ để bạn biết `StackOverflowError`, `Metaspace`, `ClassCastException: Cannot cast X to X` đến từ đâu. GC và các loại `OutOfMemoryError` nằm ở [bài tiếp theo](/posts/garbage-collector-g1-zgc-va-oom).

:::summary
- Riêng mỗi thread: PC register, JVM stack, native stack. Dùng chung: heap, metaspace, code cache.
- Object, mảng trên heap; biến cục bộ trong frame; field `static` trong object `Class` trên heap (từ JDK 8).
- Class qua ba bước: loading, linking (verify, prepare, resolve), initialization (`<clinit>`) ở lần dùng thật đầu tiên.
- Ba loader (bootstrap, platform, application), hỏi cha trước; class xác định bởi **tên + loader đã định nghĩa nó**.
- Bẫy số 1: static map, ThreadLocal, thread chưa dừng giữ class của loader con, metaspace phình sau mỗi redeploy.

**Hình dung:** JVM là xưởng: metaspace là tủ bản vẽ, heap là kho thành phẩm, mỗi thread là công nhân có bàn (stack) và tờ ghi đang làm tới đâu (PC). Hai người lấy cùng bản vẽ về hai tủ khác nhau thì thành hai sản phẩm khác nhau.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  SRC[".java"] -->|javac| CLS[".class bytecode"]
  CLS --> CL["ClassLoader: load, link, init"]
  CL --> META["Metaspace: metadata class"]
  CL --> MIRROR["Object Class trên heap: field static"]
  META --> EXE["Execution engine"]
  EXE --> INT["Interpreter"]
  EXE --> JIT["JIT C1/C2 → code cache"]
  EXE --> T["Mỗi thread: PC + stack frame"]
  T --> HEAP["Heap: object, mảng"]
  HEAP --> GC["GC dọn object không còn reachable"]
```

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

### Vòng đời một class
Class được nạp **lười**. `<clinit>` (gán `static`, khối `static {}`) chỉ chạy ở lần dùng thật đầu tiên, đúng một lần, dưới lock của JVM.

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

## 1. Các vùng nhớ runtime

**Ý chính:** ba vùng riêng cho mỗi thread, hai vùng dùng chung; HotSpot cài method area bằng metaspace và thêm code cache.

| Vùng | Riêng hay chung | Chứa gì | Lỗi khi đầy |
| --- | --- | --- | --- |
| PC register | mỗi thread | vị trí lệnh bytecode đang chạy (rỗng khi đang ở method native) | không có |
| JVM stack | mỗi thread | các frame: biến cục bộ, operand stack, địa chỉ trả về | `StackOverflowError` |
| Native method stack | mỗi thread | frame của code C/C++ (JNI) | `StackOverflowError` |
| Heap | chung | mọi object, mảng, object `Class`, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | chung | metadata class: method, field, bytecode, runtime constant pool | `OutOfMemoryError: Metaspace` |
| Code cache | chung | mã máy do JIT sinh ra | JIT tắt, app chậm hẳn (cảnh báo `CodeCache is full`) |

RSS thật còn gồm thread stack của OS, direct buffer, cấu trúc của GC: xem [JVM trong container](/posts/bo-nho-ao-page-cache-va-jvm).

```java
public class Booking {
    static int created = 0;                 // field static: nằm trong object Booking.class (heap)
    private final String code;              // field instance: nằm trong object Booking (heap)

    Booking(String code) { this.code = code; created++; }

    static Booking open(String code) {
        int len = code.length();            // biến cục bộ: nằm trong frame của open() trên stack
        Booking b = new Booking(code);      // b (tham chiếu) trong frame, object trên heap
        return b;
    }
}
```

:::pitfall["Static nằm trong method area" là kiến thức cũ]{level=senior}
Từ JDK 8, PermGen bị bỏ: metadata class sang metaspace (native), còn **giá trị** field `static` nằm trong object `java.lang.Class` (class mirror) trên heap. Nên `static Map` phình to làm đầy **heap** (`Java heap space`); metaspace chỉ đầy khi quá nhiều class (proxy sinh động, redeploy rò loader).
:::

### Stack frame và PC register

Mỗi lần gọi method, JVM đẩy một frame lên stack của thread; PC register trỏ tới lệnh bytecode kế tiếp để thread quay lại đúng chỗ khi OS chuyển thread. Xem bytecode bằng `javap -c -p Room`:

```java
int total(int pricePerNight) {
    int sum = nights * pricePerNight;
    if (sum > 1000) sum -= 50;
    return sum;
}
```

```text
 0: aload_0                // slot 0 là this
 1: getfield  #7           // Field nights:I
 4: iload_1                // slot 1 là pricePerNight
 5: imul
 6: istore_2               // slot 2 là sum
 7: iload_2
 8: sipush    1000
11: if_icmple 17           // sum <= 1000 thì PC nhảy tới 17
14: iinc      2, -50
17: iload_2
18: ireturn
```

- Số bên trái là offset, đúng giá trị PC giữ; lệnh nhảy (`if_icmple`, `goto`) chỉ là gán PC.
- `StackOverflowError`: đệ quy quá sâu; kích thước đặt bằng `-Xss` (mặc định 1 MB trên Linux x64).

::::deep[Bytecode, stack và escape analysis]
- `this` là biến cục bộ slot 0 của method instance; method `static` không có slot đó, nên không có `this`.
- JVM là máy dùng stack: phép tính đẩy toán hạng lên operand stack rồi lấy xuống (`iload`, `imul`, `istore`).
- Với stack mặc định, hàm đệ quy nhỏ trong thí nghiệm sâu được vài chục nghìn tầng, tuỳ kích thước frame và method đã được JIT chưa.
- Đến JDK 7, field `static` nằm trong PermGen (vùng cố định thuộc heap). String pool chuyển vào heap từ JDK 7.
- **Escape analysis** của JIT C2 (xem object có thoát khỏi method không): object không thoát có thể bị tách thành biến cục bộ (scalar replacement), không cấp phát trên heap. Vì vậy vòng lặp `new byte[64]` triệu lần đôi khi không gây GC nào. "Object luôn nằm trên heap" đúng về ngữ nghĩa, không đúng về cài đặt; đừng dựa vào nó khi thiết kế, nhưng nhớ khi đọc benchmark.

| Lệnh | Dùng cho | Chọn method lúc nào |
| --- | --- | --- |
| `invokestatic` | method `static` | lúc liên kết, không có đa hình |
| `invokespecial` | constructor `<init>`, method `private` (trước JDK 11), `super.method()` | cố định theo class được ghi trong lệnh, không tra theo kiểu thật |
| `invokevirtual` | method instance của class | lúc chạy, theo kiểu thật của object (bảng vtable) |
| `invokeinterface` | method qua kiểu interface | lúc chạy, tra itable |
| `invokedynamic` | lambda, nối chuỗi (JDK 9+), `switch` theo pattern | lần đầu gọi một bootstrap method để quyết định, sau đó gắn cố định |

Từ JDK 11 (nestmates), method `private` gọi trong cùng class thường dùng `invokevirtual`, nhưng vẫn không bị override vì method `private` không có trong vtable. Chi tiết dynamic dispatch và chi phí của nó ở [kế thừa và đa hình](/posts/ke-thua-dong-goi-va-da-hinh).
::::

## 2. Vòng đời một class: loading, linking, initialization

**Ý chính:** JVM nạp class lười, chỉ khi cần, qua ba bước; bước chạy code của bạn (`<clinit>`) chỉ chạy một lần.

```mermaid
flowchart LR
  L["Loading: đọc bytes, tạo Class"] --> V["Verify: bytecode hợp lệ"]
  V --> P["Prepare: static = 0/null"]
  P --> R["Resolve: tên → địa chỉ (có thể lười)"]
  R --> I["Initialize: chạy clinit một lần"]
```

| Kích hoạt khởi tạo | Không kích hoạt |
| --- | --- |
| `new`, gọi method `static`, đọc/ghi field `static` không phải hằng | Đọc hằng compile-time (`static final int X = 42`) |
| `Class.forName(name)` (mặc định có khởi tạo), reflection gọi method | `ClassLoader.loadClass`, `Class.forName(name, false, loader)` |
| Khởi tạo lớp con (cha trước); class chứa `main` | Khai báo mảng `Config[]` |

```text
1. đọc Config.CONST = 42          ← hằng: không khởi tạo
2. loadClass xong: Config         ← mới loading
3. forName(init=false) xong
  Config <clinit> chạy            ← lần đầu đọc field không phải hằng
4. đọc Config.value = 7
5. forName lần nữa: không in lại  ← <clinit> chỉ chạy một lần
```

JVM giữ lock khi chạy `<clinit>`, nên khởi tạo class thread-safe sẵn: nền của holder idiom cho singleton lười ([tạo object đúng cách](/posts/tao-object-static-factory-builder-singleton)). `<clinit>` ném exception thì class hỏng vĩnh viễn trong loader đó.

:::pitfall[`ClassNotFoundException` và `NoClassDefFoundError` không phải một]{level=mid}
| | `ClassNotFoundException` (checked) | `NoClassDefFoundError` (Error) |
| --- | --- | --- |
| Khi nào | Nạp theo tên (`Class.forName`, `loadClass`) không thấy | Biên dịch có class, lúc chạy không nạp được |
| Hay do | Thiếu jar, sai tên, sai loader | Jar thiếu lúc chạy (scope `provided`), hoặc `<clinit>` từng ném exception |

Điều tra: dòng `Caused by` đầu tiên, `mvn dependency:tree`, chạy với `-verbose:class` (hoặc `-Xlog:class+load`).
:::

::::deep[Chi tiết các bước nạp class]
- Loading: đọc bytecode, tạo metadata và object `Class`.
- Linking: verify bytecode an toàn, prepare cấp giá trị mặc định cho field `static`, resolve tham chiếu tượng trưng thành tham chiếu thật.
- Initialization: chạy `<clinit>` (các phép gán `static` và khối `static {}` theo thứ tự viết).
- Hằng compile-time được chép thẳng vào class dùng nó, nên đọc nó không chạm tới class gốc.
- Class hỏng do `<clinit>`: lần đầu thấy `ExceptionInInitializerError`, các lần sau thấy `NoClassDefFoundError: Could not initialize class`.
- `-verbose:class` cho thấy class được nạp từ jar nào; `mvn dependency:tree` cho biết jar nào mang class.
::::

## 3. Cây ClassLoader và parent delegation

**Ý chính:** ba loader dựng sẵn từ JDK 9, mỗi loader hỏi cha trước khi tự tìm, nên `java.lang.String` luôn chỉ có một bản của JDK.

```mermaid
flowchart BT
  APP["Application: classpath, -cp"] --> PLAT["Platform: java.sql, java.xml..."]
  PLAT --> BOOT["Bootstrap: java.base (null trong Java)"]
  CUSTOM["Loader tự viết / của Tomcat / Spring Boot"] --> APP
```

Kết quả chạy thật trên JDK 21:

```text
String      -> null          // bootstrap hiện ra là null
java.sql    -> platform
Main        -> app
app parent  -> platform
```

Logic trong `ClassLoader.loadClass` (rút gọn):

```java
protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
    synchronized (getClassLoadingLock(name)) {
        Class<?> c = findLoadedClass(name);              // 1. đã nạp rồi thì trả luôn
        if (c == null) {
            try {
                c = (parent != null) ? parent.loadClass(name, false)
                                     : findBootstrapClassOrNull(name);   // 2. hỏi cha
            } catch (ClassNotFoundException ignored) { }
            if (c == null) c = findClass(name);          // 3. cha không có: tự tìm
        }
        return c;
    }
}
```

Viết loader riêng thì **override `findClass`** (đọc bytes từ đâu cũng được rồi gọi `defineClass`), không override `loadClass`, để giữ delegation.

| Vì sao cần delegation | Ví dụ |
| --- | --- |
| An toàn | App không thay được `java.lang.String` hay `System`; định nghĩa class trong `java.*` ném `SecurityException: Prohibited package name: java.lang` |
| Một bản duy nhất | Mọi loader thấy cùng `Object`, `String`, nên object truyền qua lại vẫn cùng kiểu |

:::pitfall[Cùng tên, cùng bytecode nhưng khác loader là khác kiểu]{level=senior}
JVM nhận diện class bằng cặp **(tên đầy đủ, loader đã định nghĩa nó)**. Hai loader cùng nạp `Greeter.class` từ một thư mục:

```text
same name   -> true
same class  -> false
a.hello     -> hello #1
a.hello     -> hello #2
b.hello     -> hello #1        // field static riêng: hai "singleton" khác nhau
isInstance  -> false
cast        -> Cannot cast Greeter to Greeter
```

`ClassCastException: X cannot be cast to X` hoặc `LinkageError: loader constraint violation` nghĩa là một class bị nạp hai lần. Hay gặp với Spring Boot DevTools, plugin nạp jar riêng, app server có jar trùng.
:::

Không phải loader nào cũng hỏi cha trước: Tomcat cho mỗi web app một loader **child-first** (tìm `WEB-INF/lib` trước) để hai app dùng hai phiên bản thư viện; Spring Boot fat jar dùng `LaunchedClassLoader` đọc jar trong `BOOT-INF/lib`.

::::deep[ClassLoader leak: vì sao metaspace phình sau mỗi lần redeploy]
Một class chỉ được dỡ (unload) khi loader của nó không còn reachable; mà loader còn reachable chừng nào **bất kỳ** class, object hay `Class` nào nó nạp còn được giữ. Chỉ cần một đường dây từ GC root tới một object của app cũ là toàn bộ class của app cũ ở lại metaspace.

Các đường dây hay gặp khi redeploy trên app server hoặc reload plugin:

- Thread do app tạo mà không dừng (scheduler, thread pool): thread là GC root, `contextClassLoader` của nó trỏ về loader cũ.
- `ThreadLocal` trên thread của server giữ object của app (thread sống qua nhiều lần deploy).
- Đăng ký vào thứ do loader cha giữ: JDBC driver trong `DriverManager`, listener trong thư viện dùng chung, `Runtime.addShutdownHook`.
- Cache `static` trong thư viện dùng chung giữ object của app.

Triệu chứng: sau vài lần redeploy, `OutOfMemoryError: Metaspace`. Kiểm tra bằng `jcmd <pid> VM.classloader_stats` (số loader và số class mỗi loader) hoặc heap dump: tìm nhiều instance loader của app (ví dụ `ParallelWebappClassLoader`) và xem "path to GC roots". Với service chạy trong container, mỗi lần deploy là một JVM mới nên vấn đề này ít gặp hơn; nó quay lại với code sinh class động không giới hạn (proxy, script engine, `Groovy`).

Thêm: loader bootstrap viết bằng C++, nạp `java.base`; platform nạp các module như `java.sql`; application nạp classpath. DevTools dùng restart classloader cho code của bạn, thư viện nằm ở loader khác. Loader child-first của Tomcat vẫn để class của JDK và Servlet API cho cha. Loader riêng đọc bytes từ file, jar, mạng hay dữ liệu mã hoá đều được.
::::

## 4. Execution engine: interpreter, JIT và code cache

**Ý chính:** bytecode được thông dịch trước; method nóng được JIT biên dịch ra mã máy, cất trong code cache.

| Điểm | Chi tiết |
| --- | --- |
| Tiered compilation | C1 biên dịch nhanh, ít tối ưu; method rất nóng được C2 biên dịch lại theo số liệu đã thu |
| Deoptimize | Giả định sai (kiểu mới xuất hiện) thì quay về thông dịch rồi biên dịch lại |
| Warm-up | Service vừa khởi động chậm hơn; benchmark dùng JMH ([Java cơ bản](/posts/java-co-ban)) |
| Code cache đầy | JIT dừng, app chậm hẳn không exception; tăng `-XX:ReservedCodeCacheSize` |

:::tradeoff[Vì sao Java đi qua bytecode thay vì biên dịch thẳng ra mã máy]{level=mid}
| | Bytecode + JIT | GraalVM native image (AOT) |
| --- | --- | --- |
| Được | `.class` chạy mọi OS/CPU, verify trước khi chạy, nhiều ngôn ngữ (Kotlin, Scala, Groovy), tối ưu theo hành vi thật | Khởi động vài chục ms |
| Mất | Khởi động chậm, tốn RAM lúc warm-up | Khai báo trước mọi chỗ dùng reflection, mất tối ưu theo hành vi thật |
| Hợp với | Service chạy lâu | CLI, serverless |
:::

::::deep[JIT tối ưu được gì]
- C2 dùng số liệu đã thu: kiểu thật hay gặp, nhánh hay đi.
- Nhờ số liệu lúc chạy, JIT làm được điều compiler tĩnh không dám: inline method ảo khi chỉ thấy một kiểu thật, bỏ kiểm tra thừa.
- Code cache dễ đầy với app rất lớn, nhiều code sinh động. Ảnh hưởng của warm-up tới deploy và autoscale có ở câu hỏi JIT trong [Java cơ bản](/posts/java-co-ban).
- Verify bytecode là lớp bảo vệ đầu tiên của JVM.
::::

## Bài tập

### Bài 1: hai loader, hai kiểu

**Đề:** viết `DirLoader extends ClassLoader` đọc file `.class` từ một thư mục. Dùng hai instance để nạp cùng `Greeter` (có field `static int counter` và method `hello()` tăng counter). Rồi chứng minh: hai `Class` khác nhau, field `static` tách biệt, object của loader này không cast được sang kiểu của loader kia.

::::deep[Lời giải Bài 1]
Cha của loader là platform loader, không phải app loader; nếu không, app loader (thấy cùng thư mục qua classpath) sẽ nạp `Greeter` trước và cả hai loader nhận chung một class.

```java
// plugin/Greeter.java (biên dịch riêng: javac -d plugin plugin/Greeter.java)
public class Greeter {
    public static int counter = 0;
    public String hello() { counter++; return "hello #" + counter; }
}
```

```java
import java.nio.file.*;

public class Main {
    static class DirLoader extends ClassLoader {
        private final Path dir;
        DirLoader(Path dir, ClassLoader parent) { super(parent); this.dir = dir; }

        @Override
        protected Class<?> findClass(String name) throws ClassNotFoundException {
            try {
                byte[] b = Files.readAllBytes(dir.resolve(name.replace('.', '/') + ".class"));
                return defineClass(name, b, 0, b.length);
            } catch (java.io.IOException e) {
                throw new ClassNotFoundException(name, e);
            }
        }
    }

    public static void main(String[] args) throws Exception {
        Path dir = Path.of(args[0]);
        ClassLoader a = new DirLoader(dir, ClassLoader.getPlatformClassLoader());
        ClassLoader b = new DirLoader(dir, ClassLoader.getPlatformClassLoader());
        Class<?> ga = a.loadClass("Greeter");
        Class<?> gb = b.loadClass("Greeter");
        System.out.println("same class  -> " + (ga == gb));
        Object oa = ga.getDeclaredConstructor().newInstance();
        Object ob = gb.getDeclaredConstructor().newInstance();
        System.out.println("a.hello     -> " + ga.getMethod("hello").invoke(oa));
        System.out.println("a.hello     -> " + ga.getMethod("hello").invoke(oa));
        System.out.println("b.hello     -> " + gb.getMethod("hello").invoke(ob));
        System.out.println("isInstance  -> " + ga.isInstance(ob));
        try {
            ga.cast(ob);
        } catch (ClassCastException e) {
            System.out.println("cast        -> " + e.getMessage());
        }
    }
}
```

Chạy `javac -d app Main.java && java -cp app Main plugin` (JDK 21):

```text
same class  -> false
a.hello     -> hello #1
a.hello     -> hello #2
b.hello     -> hello #1
isInstance  -> false
cast        -> Cannot cast Greeter to Greeter
```

Đây cũng là cách plugin system và app server cô lập phiên bản thư viện, và cũng là lý do một "singleton" có thể có hai bản trong cùng JVM.
::::

### Bài 2: đoán thứ tự khởi tạo

**Đề:** với class lồng `Config` có khối `static { println("Config <clinit> chạy") }`, hằng `static final int CONST = 42` và `static int value = 7`, đoán dòng nào in ra trước dòng "Config <clinit> chạy": đọc `Config.CONST`, `loader.loadClass("Init$Config")`, `Class.forName("Init$Config", false, loader)`, đọc `Config.value`, gọi `Class.forName("Init$Config")` lần hai.

::::deep[Lời giải Bài 2]
Ba thao tác đầu không khởi tạo: hằng compile-time được chép thẳng vào `Init`, `loadClass` và `forName(..., false, ...)` chỉ nạp. Lần đọc `Config.value` (field không phải hằng) kích hoạt `<clinit>`. `forName` lần sau thấy class đã khởi tạo nên không chạy lại.

```java
public class Init {
    static class Config {
        static { System.out.println("  Config <clinit> chạy"); }
        static final int CONST = 42;
        static int value = 7;
    }

    public static void main(String[] args) throws Exception {
        System.out.println("1. đọc Config.CONST = " + Config.CONST);
        ClassLoader cl = Init.class.getClassLoader();
        Class<?> c = cl.loadClass("Init$Config");
        System.out.println("2. loadClass xong: " + c.getSimpleName());
        Class.forName("Init$Config", false, cl);
        System.out.println("3. forName(init=false) xong");
        System.out.println("4. đọc Config.value = " + Config.value);
        Class.forName("Init$Config");
        System.out.println("5. forName lần nữa: không in lại");
    }
}
```

Kết quả chạy đúng như bảng ở mục 2. Bài học khi làm thư viện: đừng để `<clinit>` làm việc nặng hay dễ lỗi (đọc file, mở connection); lỗi ở đó biến thành `NoClassDefFoundError` khó đọc ở mọi lần dùng sau.
::::

## Ghi nhớ

- [ ] Kể được vùng nào riêng cho thread, vùng nào chung, đầy thì ra lỗi gì.
- [ ] Giải thích vì sao field `static` và string pool nằm trên heap từ JDK 7/8.
- [ ] Biết thao tác nào kích hoạt khởi tạo class và vì sao nó thread-safe.
- [ ] Vẽ được cây ClassLoader và nói được vì sao có parent delegation.
- [ ] Chẩn đoán được `X cannot be cast to X`.
- [ ] Tìm được nguyên nhân metaspace phình sau redeploy.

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
