---
title: "Thực hành phần 2: chữa bài đệ quy, sắp xếp, SQL và ôn tập phỏng vấn backend"
description: "Lời giải của mình cho các bài đệ quy, sắp xếp, hai bộ bài SQL, cùng phần ôn tập Java Core, Spring Boot, thuật toán, database và web trước phỏng vấn."
date: 2026-11-17
area: database
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, left-join, group-by-having, normalization, sargable]
---

[Phần 1](/posts/pet-project-thuc-hanh) đi từ yêu cầu đến thiết kế một hệ thống đặt phòng. Các buổi thực hành còn một nửa nữa: **chữa bài tập** (đệ quy, sắp xếp, hai bộ câu hỏi SQL) và **ôn tập kiến thức nền** theo kiểu câu hỏi phỏng vấn — Java Core, Spring Boot, thuật toán, database, web. Bài này gom tất cả lại, kèm lời giải của mình và những chỗ mình thấy đáp án gốc chưa đúng.

Cách đọc gợi ý: phần ôn tập dùng như flashcard, phần bài tập thì tự làm trước rồi mới xem lời giải.

## 1. Ôn tập Java Core

Chi tiết hơn ở các bài [Java cơ bản](/posts/java-co-ban), [Lập trình hướng đối tượng](/posts/lap-trinh-huong-doi-tuong) và [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).

### JDK, JRE, JVM khác nhau thế nào?

```mermaid
flowchart LR
  subgraph JDK[JDK]
    direction LR
    T[javac, jar, jshell,<br/>jdb, jcmd, jlink...]
    subgraph JRE[JRE]
      L[Thư viện chuẩn<br/>java.base, java.sql...]
      subgraph JVM[JVM]
        C[Class loader → bytecode verifier →<br/>interpreter + JIT → GC]
      end
    end
  end
```

- **JVM** (Java Virtual Machine): chạy bytecode `.class`. Nạp class, kiểm tra bytecode, thông dịch rồi biên dịch JIT những đoạn chạy nhiều thành mã máy, quản lý bộ nhớ và GC. JVM là thứ khiến Java "viết một lần, chạy mọi nơi" — mỗi hệ điều hành có JVM riêng, bytecode thì giống nhau.
- **JRE** (Java Runtime Environment): JVM + thư viện chuẩn — đủ để *chạy* chương trình.
- **JDK** (Java Development Kit): JRE + công cụ phát triển (`javac`, `jar`, `jshell`, `jcmd`...) — đủ để *viết và build*.

:::til[Từ Java 11 không còn JRE riêng, dùng jlink để tạo runtime tối giản]{level=mid}
Cập nhật: từ Java 11, Oracle không còn phát hành JRE riêng. Cách hiện đại là dùng `jlink` tạo một runtime tối giản chỉ chứa các module ứng dụng cần, hoặc dùng image JDK/JRE của các bản phân phối (Temurin, Corretto) trong Docker.
:::

### OOP là gì? Bốn tính chất

OOP tổ chức chương trình thành các **object** — mỗi object gói **dữ liệu (trạng thái)** và **hành vi (method)** thao tác trên dữ liệu đó, và các object tương tác với nhau qua method.

| Tính chất | Ý chính | Trong Java |
| --- | --- | --- |
| **Đóng gói** (encapsulation) | Giấu trạng thái bên trong, chỉ cho thay đổi qua hành vi có kiểm soát | `private` field, method công khai giữ bất biến (invariant) |
| **Kế thừa** (inheritance) | Lớp con dùng lại và mở rộng lớp cha | `extends`; một lớp cha duy nhất |
| **Trừu tượng** (abstraction) | Dùng một thứ qua "cái nó làm được", không quan tâm "nó làm thế nào" | `interface`, `abstract class` |
| **Đa hình** (polymorphism) | Cùng một lời gọi, hành vi khác nhau tuỳ đối tượng thật | Override (runtime, dynamic dispatch); overload là đa hình lúc biên dịch |

Góc nhìn senior về đóng gói: getter/setter cho mọi field **không phải** là đóng gói — đó chỉ là public field đi đường vòng. Đóng gói thật là object tự bảo vệ bất biến của nó:

```java
public class Wallet {
    private BigDecimal balance = BigDecimal.ZERO;

    public void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be positive");
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException(balance, amount);
        balance = balance.subtract(amount);
    }

    public BigDecimal balance() { return balance; }   // không có setBalance()
}
```

Và về kế thừa: "ưu tiên composition hơn inheritance". Kế thừa tạo ràng buộc chặt giữa lớp con và chi tiết cài đặt của lớp cha (vấn đề *fragile base class*); chỉ dùng khi quan hệ thật sự là "is-a" và lớp cha được thiết kế để kế thừa.

### `==` và `equals()`

- `==` với kiểu nguyên thuỷ so sánh **giá trị**; với kiểu tham chiếu so sánh **hai biến có trỏ cùng một object không**.
- `equals()` là method của `Object`. **Mặc định nó chính là `==`.** Nó chỉ so sánh theo nội dung khi class override nó (như `String`, `Integer`, `LocalDate`, record).

:::pitfall[equals() mặc định chính là ==, và override equals thì phải override hashCode]{level=junior}
Slide nói "`equals()` so sánh giá trị" là chưa đủ: `equals()` của `Object` **mặc định chính là `==`**, chỉ so sánh theo nội dung khi class override nó (như `String`, `Integer`, `LocalDate`, record). Và khi override `equals` thì **bắt buộc override `hashCode`** cho nhất quán, nếu không `HashMap`/`HashSet` sẽ hoạt động sai.
:::

```java
String a = new String("hi"), b = new String("hi");
System.out.println(a == b);        // false — hai object khác nhau
System.out.println(a.equals(b));   // true  — String override equals

Integer x = 127, y = 127, p = 128, q = 128;
System.out.println(x == y);        // true  — Integer cache từ -128 đến 127
System.out.println(p == q);        // false — ngoài cache: hai object khác nhau. Luôn dùng equals với wrapper!

record Point(int x, int y) {}      // record tự sinh equals/hashCode theo các thành phần
System.out.println(new Point(1, 2).equals(new Point(1, 2)));   // true
```

### Access modifier

| Modifier | Cùng class | Cùng package | Lớp con (khác package) | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| (default / package-private) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (qua kế thừa) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

Từ Java 9, có thêm một tầng nữa: **module** (`module-info.java`) — class `public` trong package không được `exports` thì module khác vẫn không thấy.

### `final`

- **Biến `final`**: chỉ gán một lần. Với tham chiếu, *tham chiếu* không đổi được nhưng *object* bên trong vẫn có thể đổi (`final List<String> l` vẫn `l.add(...)` được).
- **Method `final`**: lớp con không override được.
- **Class `final`**: không kế thừa được (`String`, các wrapper, record ngầm định là final).

:::til[Field final được Java Memory Model đảm bảo hiển thị sau constructor]{level=senior}
Field `final` có đảm bảo trong Java Memory Model — sau khi constructor chạy xong, thread khác thấy đúng giá trị của nó mà không cần đồng bộ. Đây là nền tảng của object bất biến (immutable).
:::

- Java 17 có thêm `sealed` — giới hạn *những lớp nào* được kế thừa, mềm dẻo hơn `final`.

### Method static và method instance

| | Static | Instance |
| --- | --- | --- |
| Thuộc về | Class | Từng object |
| Gọi | `Math.max(a, b)` | `order.total()` |
| Truy cập `this`, field instance | Không | Có |
| Override | Không (chỉ bị "che" — method hiding) | Có, dispatch theo kiểu thực tế lúc chạy |
| Dùng cho | Hàm tiện ích thuần, factory method (`List.of`) | Hành vi phụ thuộc trạng thái object |

Lạm dụng static (trạng thái static có thể thay đổi, gọi static khắp nơi) làm code khó test vì không thay thế/mock được — đó là một lý do Spring dùng bean và DI.

### Overload và override

- **Overload**: nhiều method cùng tên trong một class (hoặc kế thừa) nhưng **khác danh sách tham số** (số lượng, kiểu, thứ tự). Kiểu trả về khác thôi thì **không** đủ. Compiler chọn method lúc biên dịch theo kiểu khai báo của đối số.
- **Override**: lớp con định nghĩa lại method của lớp cha **cùng tên và cùng danh sách tham số**. JVM chọn method lúc chạy theo kiểu thật của object.

:::pitfall[Method override không bắt buộc cùng kiểu trả về (covariant return type)]{level=junior}
Đính chính slide: kiểu trả về của method override **không bắt buộc giống hệt** — được phép là kiểu con (*covariant return type*). Các quy tắc khác: không được giảm mức truy cập (`public` → `protected` là lỗi), không được ném thêm checked exception rộng hơn, và luôn dùng `@Override` để compiler bắt lỗi gõ sai.
:::

```java
class Shape { Shape copy() { return new Shape(); } }
class Circle extends Shape {
    @Override Circle copy() { return new Circle(); }   // hợp lệ: covariant return type
}

static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);   // in "Object" — overload chọn theo kiểu KHAI BÁO lúc biên dịch, không theo kiểu thật
```

### Vì sao Java không cho đa kế thừa class?

Để tránh **vấn đề kim cương** (diamond problem): nếu `C extends A, B` và cả `A`, `B` đều có `hello()` (hoặc cùng field), `C` dùng cái nào? Đa kế thừa *trạng thái* còn gây rắc rối về khởi tạo và bố cục bộ nhớ. Java chọn: **một lớp cha, nhiều interface**.

Từ Java 8 interface có `default` method, nên vấn đề kim cương về *hành vi* vẫn có thể xảy ra — và Java bắt bạn tự giải quyết rõ ràng:

```java
interface Flyer  { default String move() { return "fly"; } }
interface Swimmer { default String move() { return "swim"; } }

class Duck implements Flyer, Swimmer {
    @Override public String move() {                    // bắt buộc override, nếu không sẽ lỗi biên dịch
        return Flyer.super.move() + " & " + Swimmer.super.move();
    }
}
```

### Abstract class hay interface?

| | Abstract class | Interface |
| --- | --- | --- |
| Trạng thái (field instance) | Có | Không (chỉ hằng `static final`) |
| Constructor | Có | Không |
| Method có thân | Có | `default`, `static`, `private` (Java 8/9+) |
| Một class dùng được | Một | Nhiều |
| Ý nghĩa | "là một" — một bộ khung chung cho họ class gần gũi | "làm được" — một năng lực / hợp đồng |

:::tradeoff[Abstract class hay interface]{level=mid}
Khi nào dùng: **mặc định chọn interface** để định nghĩa hợp đồng (dễ mock, một class có thể có nhiều vai trò). Dùng abstract class khi các lớp con thật sự chia sẻ trạng thái và một khung thuật toán chung (*template method*), ví dụ `AbstractPaymentProcessor` có sẵn bước validate → charge → log, lớp con chỉ cài bước `charge`. Java 17+: `sealed interface` + `record` là cách gọn để mô hình hoá một tập kiểu đóng.
:::

### Java truyền tham trị hay tham chiếu?

**Luôn luôn là tham trị (pass-by-value).** Với kiểu tham chiếu, cái được copy là *giá trị của tham chiếu* (địa chỉ object). Vì vậy method có thể **thay đổi object** qua bản copy đó, nhưng **không thể làm biến của người gọi trỏ sang object khác**.

```java
static void rename(Person p) { p.setName("B"); }      // đổi object chung → người gọi thấy
static void replace(Person p) { p = new Person("C"); } // chỉ đổi bản copy của tham chiếu → người gọi không thấy

Person me = new Person("A");
rename(me);   System.out.println(me.getName());   // B
replace(me);  System.out.println(me.getName());   // vẫn B
```

Lý do slide đưa ra ("Java không có con trỏ") chưa chính xác: tham chiếu Java về bản chất *là* con trỏ (có cả `NullPointerException`), chỉ là không có phép toán con trỏ. Lý do đúng là ngữ nghĩa của việc gọi method: tham số luôn nhận một bản sao.

### Các cấu trúc dữ liệu hay dùng; mảng và danh sách liên kết; stack và queue

| Interface | Cài đặt hay dùng | Ghi chú |
| --- | --- | --- |
| `List` | `ArrayList`, `LinkedList` | Có thứ tự, cho trùng |
| `Set` | `HashSet`, `LinkedHashSet`, `TreeSet` | Không trùng; Tree có sắp xếp |
| `Map` | `HashMap`, `LinkedHashMap`, `TreeMap`, `ConcurrentHashMap` | Key → value |
| `Queue` / `Deque` | `ArrayDeque`, `PriorityQueue`, `LinkedList` | FIFO, hai đầu, ưu tiên |
| Stack | `ArrayDeque` (push/pop) | Đừng dùng lớp `Stack` cũ (đồng bộ, kế thừa `Vector`) |

| Thao tác | Mảng / `ArrayList` | Danh sách liên kết / `LinkedList` |
| --- | --- | --- |
| Truy cập theo index | O(1) | O(n) |
| Thêm/xoá cuối | O(1) khấu hao | O(1) |
| Thêm/xoá đầu hoặc giữa | O(n) (dời phần tử) | O(1) *nếu đã có sẵn node*, tìm node vẫn O(n) |
| Bộ nhớ | Liền mạch, thân thiện cache CPU | Mỗi node thêm 2 con trỏ + header object, rải rác |

:::tradeoff[ArrayList, LinkedList, ArrayDeque hay mảng thuần]{level=mid}
Thực tế: `ArrayList` thắng `LinkedList` trong gần như mọi trường hợp nhờ cache locality; cần thêm/xoá hai đầu thì dùng `ArrayDeque`. Dùng mảng thuần khi kích thước cố định và cần hiệu năng tối đa (hoặc kiểu nguyên thuỷ, tránh boxing).
:::

**Stack** là LIFO (vào sau ra trước): lời gọi hàm, undo, duyệt DFS, kiểm tra ngoặc. **Queue** là FIFO (vào trước ra trước): hàng đợi tác vụ, BFS, buffer giữa producer và consumer.

## 2. Ôn tập Spring Boot

Chi tiết ở bài [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

**Inversion of Control (IoC)**: thay vì code của bạn tự tạo và nối các object (`new OrderService(new OrderRepository(...))`), bạn giao quyền đó cho framework. Spring **container** đọc cấu hình (annotation), tạo các **bean**, quản lý vòng đời và nối chúng lại với nhau.

**Dependency Injection (DI)** là cách hiện thực IoC: dependency được "tiêm" từ ngoài vào. Ba cách trong Spring:

```java
@Service
class OrderService {
    private final OrderRepository repo;              // 1. Constructor injection — nên dùng
    OrderService(OrderRepository repo) { this.repo = repo; }
}

@Service
class ReportService {
    private Mailer mailer;
    @Autowired void setMailer(Mailer mailer) { this.mailer = mailer; }   // 2. Setter — cho dependency tuỳ chọn
}

@Service
class LegacyService {
    @Autowired private AuditLog auditLog;           // 3. Field injection — không khuyến khích
}
```

Vì sao constructor injection: field có thể `final` (bất biến), dependency bắt buộc được thể hiện rõ, object luôn ở trạng thái hợp lệ, test được bằng `new` thường mà không cần Spring, và quá nhiều tham số constructor là tín hiệu class đang làm quá nhiều việc. Một constructor duy nhất thì không cần `@Autowired`.

**Các layer** (đã nói kỹ ở [phần 1](/posts/pet-project-thuc-hanh)): Controller (HTTP) → Service (nghiệp vụ, transaction) → Repository (dữ liệu), cộng với các lớp phụ trợ: DTO, entity, mapper, exception handler, config.

**Lấy tham số từ URL:**

```java
// GET /users?page=1&size=20
@GetMapping("/users")
List<UserDto> list(@RequestParam(defaultValue = "0") int page,
                   @RequestParam(defaultValue = "20") int size) { ... }

// GET /users/1
@GetMapping("/users/{id}")
UserDto get(@PathVariable long id) { ... }

// Nhiều query param → gom vào một object (record) nhờ data binding
record UserFilter(String city, Integer minAge) {}
@GetMapping("/users/search")
List<UserDto> search(UserFilter filter) { ... }
```

Quy ước: **path variable** định danh *tài nguyên* (`/users/1`), **query param** để *lọc, sắp xếp, phân trang* (`?city=hanoi&page=2`). Ngoài ra còn `@RequestBody` (JSON body), `@RequestHeader`, `@CookieValue`. Chi tiết REST ở bài [Web và REST API](/posts/web-va-rest-api).

## 3. Ôn tập thuật toán

Chi tiết ở bài [Thuật toán cơ bản](/posts/thuat-toan-co-ban).

**Các lớp độ phức tạp** (từ tốt đến tệ): O(1) hằng số — O(log n) logarit — O(n) tuyến tính — O(n log n) — O(n²) bình phương — O(2ⁿ) mũ — O(n!) giai thừa. Có độ phức tạp **thời gian** và **không gian**, và các trường hợp tốt nhất / trung bình / xấu nhất (Big-O thường nói về xấu nhất hoặc khấu hao).

| Thuật toán sắp xếp | Tốt nhất | Trung bình | Xấu nhất | Bộ nhớ thêm | Ổn định |
| --- | --- | --- | --- | --- | --- |
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | Không |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Có |
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Có |
| Quick sort | O(n log n) | O(n log n) | O(n²) | O(log n) | Không |
| Heap sort | O(n log n) | O(n log n) | O(n log n) | O(1) | Không |

:::til[Arrays.sort dùng Dual-Pivot Quicksort cho kiểu nguyên thuỷ và TimSort cho object]{level=mid}
Java thực tế: `Arrays.sort(int[])` dùng **Dual-Pivot Quicksort** (nhanh, không cần ổn định với số nguyên thuỷ); `Arrays.sort(Object[])` và `List.sort` dùng **TimSort** (ổn định, O(n) với dữ liệu gần như đã sắp).
:::

| Tìm kiếm | Độ phức tạp | Điều kiện |
| --- | --- | --- |
| Tuyến tính | O(n) | Không cần gì |
| Nhị phân | O(log n) | Dữ liệu đã sắp xếp, truy cập ngẫu nhiên O(1) |
| Bảng băm (`HashMap`) | O(1) trung bình | Xấu nhất O(log n) từ Java 8 (bucket chuyển thành cây) |
| Cây cân bằng (`TreeMap`) | O(log n) | Cần thứ tự / tìm theo khoảng |
| Duyệt đồ thị BFS/DFS | O(V + E) | |

## 4. Ôn tập web

**Các phương thức HTTP hay dùng:**

| Method | Dùng để | Safe | Idempotent |
| --- | --- | --- | --- |
| GET | Đọc tài nguyên | ✓ | ✓ |
| POST | Tạo mới / thực hiện hành động | | |
| PUT | Thay thế toàn bộ tài nguyên | | ✓ |
| PATCH | Sửa một phần | | Không đảm bảo |
| DELETE | Xoá | | ✓ |
| HEAD / OPTIONS | Lấy header / hỏi khả năng (CORS preflight) | ✓ | ✓ |

**HTTP và HTTPS:** HTTPS = HTTP chạy trên **TLS**. TLS mang lại ba thứ: **mã hoá** (người ở giữa không đọc được), **toàn vẹn** (không sửa được gói tin mà không bị phát hiện) và **xác thực server** (chứng chỉ do CA ký chứng minh bạn đang nói chuyện đúng với `example.com`). Khi bắt tay TLS, hai bên dùng mật mã bất đối xứng (trao đổi khoá ECDHE + chữ ký chứng chỉ) để thống nhất một khoá phiên, sau đó dùng mã hoá đối xứng (AES-GCM, ChaCha20) cho dữ liệu vì nhanh hơn nhiều. Cổng mặc định 80 và 443. TLS 1.3 rút bắt tay còn 1 round-trip. Ngày nay HTTPS là bắt buộc (HTTP/2 trên trình duyệt chỉ chạy với TLS, thêm header HSTS để trình duyệt luôn dùng HTTPS).

## 5. Ôn tập database

Chi tiết ở bài [Database](/posts/database).

**ERD** (Entity Relationship Diagram) mô tả dữ liệu bằng: **thực thể** (entity — sẽ thành bảng), **thuộc tính** (attribute — cột, trong đó có khoá chính), và **quan hệ** (relationship) kèm **lực lượng** (cardinality):

- **1–1**: một user có một hồ sơ. Cài đặt: khoá ngoại unique (hoặc dùng chung khoá chính).
- **1–N**: một khách hàng có nhiều đơn hàng. Cài đặt: khoá ngoại ở phía "nhiều".
- **N–M**: sinh viên và khoá học. Cài đặt: bảng nối có hai khoá ngoại.

**Các loại JOIN:**

```mermaid
flowchart LR
  I[INNER JOIN<br/>chỉ dòng khớp ở cả hai bảng]
  L[LEFT JOIN<br/>mọi dòng bảng trái + phần khớp bên phải, không khớp thì NULL]
  R[RIGHT JOIN<br/>ngược lại của LEFT]
  F[FULL OUTER JOIN<br/>tất cả hai bên - MySQL không có, giả lập bằng LEFT UNION RIGHT]
  C[CROSS JOIN<br/>tích Descartes]
  S[SELF JOIN<br/>bảng join với chính nó]
```

**GROUP BY, HAVING, hàm tổng hợp:** hàm tổng hợp (`COUNT`, `SUM`, `AVG`, `MIN`, `MAX`) gộp nhiều dòng thành một giá trị. `GROUP BY` chia dòng thành nhóm để tổng hợp theo từng nhóm. `WHERE` lọc **dòng trước** khi nhóm; `HAVING` lọc **nhóm sau** khi tổng hợp. Lưu ý `COUNT(*)` đếm dòng, `COUNT(col)` bỏ qua NULL — điều này quyết định kết quả của LEFT JOIN.

**Thứ tự thực thi logic của một câu SELECT:**

```mermaid
flowchart LR
  A[FROM / JOIN] --> B[WHERE] --> C[GROUP BY] --> D[HAVING] --> E[SELECT<br/>tính biểu thức, alias, window function] --> F[DISTINCT] --> G[ORDER BY] --> H[LIMIT / OFFSET]
```

Hệ quả: không dùng được alias của SELECT trong WHERE (alias chưa tồn tại); dùng được trong ORDER BY. MySQL nới lỏng cho phép alias trong HAVING, nhưng PostgreSQL và chuẩn SQL thì không. Đây là thứ tự *logic*; optimizer có thể thực thi khác miễn kết quả giống.

**Chuẩn hoá:**

- **1NF**: mỗi ô chứa một giá trị nguyên tử, không có nhóm lặp. Sai: cột `phones = "0901,0902"`. Đúng: bảng `user_phone(user_id, phone)`.
- **2NF**: đạt 1NF và mọi cột không khoá phụ thuộc vào **toàn bộ** khoá chính (chỉ có ý nghĩa với khoá ghép). Sai: `enrollment(student_id, course_id, course_title)` — `course_title` chỉ phụ thuộc `course_id`. Đúng: chuyển `course_title` về bảng `course`.
- **3NF**: đạt 2NF và không có **phụ thuộc bắc cầu** (cột không khoá phụ thuộc vào cột không khoá khác). Sai: `employee(id, dept_id, dept_name)` — `dept_name` phụ thuộc `dept_id`. Đúng: tách bảng `department`.

:::tradeoff[Chuẩn hoá hay phi chuẩn hoá có chủ đích]{level=senior}
Góc nhìn senior: chuẩn hoá để tránh dị thường khi cập nhật; **phi chuẩn hoá có chủ đích** (lưu sẵn tổng, snapshot giá trong đơn hàng, bảng đọc cho báo cáo) để đọc nhanh — miễn là biết ai chịu trách nhiệm giữ dữ liệu đồng bộ.
:::

## Bài tập

### Bài 1 — Đệ quy

**Đề (diễn đạt lại):** Dùng đệ quy để: (a) tính 2ⁿ, (b) tính xⁿ, (c) tính tổng 1 + 2 + ... + n, (d) tính tổng các số chẵn trong một mảng số nguyên, (e) kiểm tra mảng có đối xứng không, (f) đảo ngược một chuỗi.

Công thức chung của đệ quy: **điều kiện dừng** + **bước thu nhỏ bài toán** về chính nó với đầu vào nhỏ hơn.

```java
public final class RecursionDrills {

    // (a) 2^n = 2 * 2^(n-1); dừng khi n = 0. Dùng phép dịch bit cũng được: 1L << n (n < 63)
    static long powerOfTwo(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        return n == 0 ? 1 : 2 * powerOfTwo(n - 1);
    }

    // (b) Cách thẳng: x^n = x * x^(n-1) -> O(n) lời gọi, sâu n tầng
    static long powLinear(long x, int n) {
        return n == 0 ? 1 : x * powLinear(x, n - 1);
    }

    // (b) Cách tốt hơn: lũy thừa nhanh, x^n = (x^(n/2))^2 [* x nếu n lẻ] -> O(log n)
    static long pow(long x, int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        if (n == 0) return 1;
        long half = pow(x, n / 2);
        long sq = Math.multiplyExact(half, half);              // ném ArithmeticException nếu tràn
        return (n % 2 == 0) ? sq : Math.multiplyExact(sq, x);
    }

    // (c) S(n) = n + S(n-1); dừng khi n = 0. (Thực tế dùng công thức n(n+1)/2 — O(1))
    static long sum(int n) {
        return n <= 0 ? 0 : n + sum(n - 1);
    }

    // (d) Tổng số chẵn từ vị trí i đến cuối mảng
    static long sumEven(int[] a, int i) {
        if (i == a.length) return 0;
        int self = (a[i] % 2 == 0) ? a[i] : 0;                // a[i] % 2 == 0 đúng cả với số âm
        return self + sumEven(a, i + 1);
    }

    // (e) Đối xứng nếu hai đầu bằng nhau và phần giữa cũng đối xứng
    static boolean isSymmetric(int[] a, int left, int right) {
        if (left >= right) return true;
        return a[left] == a[right] && isSymmetric(a, left + 1, right - 1);
    }

    // (f) reverse(s) = reverse(s[1..]) + s[0] — dễ đọc nhưng O(n^2) vì tạo chuỗi mới mỗi tầng
    static String reverseNaive(String s) {
        return s.length() <= 1 ? s : reverseNaive(s.substring(1)) + s.charAt(0);
    }

    // (f) Phiên bản O(n): đảo trên mảng char bằng hai con trỏ
    static String reverse(String s) {
        char[] c = s.toCharArray();
        swap(c, 0, c.length - 1);
        return new String(c);
    }
    private static void swap(char[] c, int l, int r) {
        if (l >= r) return;
        char t = c[l]; c[l] = c[r]; c[r] = t;
        swap(c, l + 1, r - 1);
    }

    public static void main(String[] args) {
        System.out.println(powerOfTwo(10));                                 // 1024
        System.out.println(pow(3, 13));                                     // 1594323
        System.out.println(sum(100));                                       // 5050
        System.out.println(sumEven(new int[]{1, 2, 3, 4, -6}, 0));          // 0
        System.out.println(isSymmetric(new int[]{1, 2, 3, 2, 1}, 0, 4));    // true
        System.out.println(reverse("backend"));                             // dnekcab
    }
}
```

Những điều cần biết khi dùng đệ quy trong Java:

:::pitfall[Đệ quy sâu ném StackOverflowError và Java không tối ưu tail call]{level=mid}
Mỗi lời gọi chiếm một **stack frame**. Stack mặc định cỡ 512 KB–1 MB mỗi thread, nên đệ quy sâu vài chục nghìn tầng (`sum(100_000)`) sẽ ném `StackOverflowError`. Java **không** tối ưu đệ quy đuôi (tail-call) — viết dạng đệ quy đuôi cũng không cứu được.
:::

:::pitfall[long tràn số một cách im lặng]{level=junior}
`long` tràn số một cách im lặng: `powerOfTwo(64)` cho ra 0. Dùng `Math.multiplyExact` để phát hiện, hoặc `BigInteger` khi cần số lớn.
:::

:::tradeoff[Đệ quy hay vòng lặp]{level=mid}
Với dữ liệu thật, các bài toán tuyến tính đơn giản (tính tổng 1..n, tổng số chẵn trong mảng, kiểm tra mảng đối xứng) nên viết bằng vòng lặp; đệ quy đáng dùng khi cấu trúc dữ liệu vốn đệ quy (cây, đồ thị) hoặc chia để trị (merge sort, lũy thừa nhanh).
:::

- Đáp án mẫu trong slide gọi một hàm `pow2` chưa được định nghĩa — mình viết đủ ở trên.

### Bài 2 — Sắp xếp xen kẽ lớn nhất, nhỏ nhất

**Đề (diễn đạt lại):** Cho n số nguyên đôi một khác nhau (n ≤ 1000). In ra theo thứ tự: lớn nhất, nhỏ nhất, lớn nhì, nhỏ nhì, ... Ví dụ `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Lời giải:** sắp xếp tăng dần, rồi dùng hai con trỏ ở hai đầu, lần lượt lấy phải rồi trái cho đến khi gặp nhau.

```java
import java.io.*;
import java.util.*;

public class MaxMinOrder {

    static int[] arrange(int[] input) {
        int[] a = input.clone();          // không sửa mảng của người gọi
        Arrays.sort(a);
        int[] out = new int[a.length];
        int lo = 0, hi = a.length - 1, k = 0;
        while (lo <= hi) {
            out[k++] = a[hi--];
            if (lo <= hi) out[k++] = a[lo++];
        }
        return out;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);   // nhanh hơn Scanner khi input lớn
        st.nextToken();
        int n = (int) st.nval;
        int[] a = new int[n];
        for (int i = 0; i < n; i++) { st.nextToken(); a[i] = (int) st.nval; }

        StringJoiner sj = new StringJoiner(" ");
        for (int v : arrange(a)) sj.add(String.valueOf(v));
        System.out.println(sj);
    }
}
```

Độ phức tạp O(n log n) do sắp xếp, bộ nhớ O(n). Hai lỗi nhỏ trong đáp án gốc: gọi `sort(a)` mà không định nghĩa (phải là `Arrays.sort(a)`), và khi n chẵn thì không in xuống dòng ở cuối — với các hệ thống chấm bài nhiều bộ test, điều đó làm dính kết quả của các test liền nhau.

### Bài 3 — SQL trên cơ sở dữ liệu thư viện (15 câu)

Đề cho một database thư viện: sách, nhà xuất bản, thành viên (thẻ thư viện), nhân viên, và phiếu mượn. Mình đặt lại tên theo snake_case và **thêm cột `return_date`** — đề có câu hỏi "chưa trả" và "trả không trễ hạn" nhưng nếu không có ngày trả thì không trả lời đúng được.

```sql
publisher(pub_id PK, name, city)
book(book_id PK, title, pub_id FK, price, type)
member(card_no PK, name, address, phone)
employee(emp_id PK, name)
book_invoice(invoice_no PK, book_id FK, card_no FK, emp_id FK,
             date_out DATE, due_date DATE, return_date DATE NULL)  -- mỗi phiếu là một cuốn sách
```

**Câu 1. Sách đã được mượn ít nhất một lần, kèm tên nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (SELECT 1 FROM book_invoice i WHERE i.book_id = b.book_id);
```

`EXISTS` dừng ngay khi tìm thấy một phiếu và không tạo dòng trùng; cách `JOIN ... DISTINCT title` sẽ gộp nhầm hai cuốn khác nhau nhưng trùng tên.

**Câu 2. Số sách mỗi nhà xuất bản đã xuất bản** (kể cả nhà xuất bản chưa có sách nào).

```sql
SELECT p.pub_id, p.name, COUNT(b.book_id) AS total_books
FROM publisher p
LEFT JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name;
```

:::pitfall[COUNT(*) sau LEFT JOIN đếm cả dòng không khớp thành 1]{level=mid}
Khi đếm qua `LEFT JOIN` (ví dụ số sách của mỗi nhà xuất bản), dùng `COUNT(b.book_id)` chứ không phải `COUNT(*)` — nhà xuất bản không có sách vẫn có một dòng (bên phải NULL), `COUNT(*)` sẽ đếm thành 1.
:::

**Câu 3. Sách có giá cao hơn giá trung bình, kèm nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE b.price > (SELECT AVG(price) FROM book);
```

**Câu 4. Mọi thành viên và số sách họ đã mượn** (kể cả người chưa mượn).

```sql
SELECT m.card_no, m.name, COUNT(i.invoice_no) AS total_borrowed
FROM member m
LEFT JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no, m.name;
```

**Câu 5. Sách đắt nhất và rẻ nhất, kèm nhà xuất bản** (lấy hết nếu có nhiều cuốn đồng giá).

```sql
SELECT title, publisher, price
FROM (
  SELECT b.title, p.name AS publisher, b.price,
         RANK() OVER (ORDER BY b.price DESC) AS r_desc,
         RANK() OVER (ORDER BY b.price ASC)  AS r_asc
  FROM book b JOIN publisher p ON p.pub_id = b.pub_id
) t
WHERE r_desc = 1 OR r_asc = 1;
```

:::tradeoff[Lấy giá trị lớn nhất và nhỏ nhất: window function hay hai subquery]{level=mid}
Lấy các dòng có giá lớn nhất và nhỏ nhất (giữ cả các dòng đồng giá): cách dùng hai subquery `price = (SELECT MAX(...)) OR price = (SELECT MIN(...))` cũng đúng; window function `RANK() OVER (ORDER BY price ...)` (MySQL 8+) chỉ quét bảng một lần.
:::

**Câu 6. Tổng số sách mà tất cả các nhà xuất bản đã xuất bản.** Đề gốc ghi câu này gần như trùng câu 2; mình hiểu là *một con số tổng*:

```sql
SELECT COUNT(*) AS total_books FROM book WHERE pub_id IS NOT NULL;
```

**Câu 7. Sách có ít nhất một lần mượn được trả đúng hạn, kèm nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE EXISTS (
  SELECT 1 FROM book_invoice i
  WHERE i.book_id = b.book_id
    AND i.return_date IS NOT NULL
    AND i.return_date <= i.due_date
);
```

Đính chính: đáp án gốc so `due_date >= date_out` — điều kiện này gần như luôn đúng (hạn trả luôn sau ngày mượn) nên không nói gì về việc trễ hạn. "Không trễ" phải so **ngày trả thực tế** với hạn trả.

**Câu 8. Thành viên đã mượn sách và số sách đã mượn, giảm dần.**

```sql
SELECT m.*, COUNT(*) AS total_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
GROUP BY m.card_no
ORDER BY total_borrowed DESC;
```

Đính chính: đáp án gốc dùng `LEFT JOIN` (lấy cả người chưa mượn, trái với đề) và thiếu `ORDER BY`. `SELECT m.*` với `GROUP BY m.card_no` hợp lệ trong MySQL vì các cột phụ thuộc hàm vào khoá chính.

**Câu 9. Nhà xuất bản có từ hai sách trở lên.**

```sql
SELECT p.pub_id, p.name, COUNT(*) AS total_books
FROM publisher p
JOIN book b ON b.pub_id = p.pub_id
GROUP BY p.pub_id, p.name
HAVING COUNT(*) >= 2;
```

**Câu 10. Thành viên đã mượn sách thể loại "crime story" ít nhất hai lần.**

```sql
SELECT m.card_no, m.name, COUNT(*) AS crime_borrowed
FROM member m
JOIN book_invoice i ON i.card_no = m.card_no
JOIN book b         ON b.book_id = i.book_id
WHERE b.type = 'crime story'
GROUP BY m.card_no, m.name
HAVING COUNT(*) >= 2;
```

Đáp án gốc viết `LEFT JOIN` rồi lọc `WHERE b.type = ...` — điều kiện trên bảng bên phải biến LEFT JOIN thành INNER JOIN, nên viết thẳng INNER JOIN cho rõ ý. Và `HAVING alias >= 2` chỉ chạy trên MySQL; viết `HAVING COUNT(*) >= 2` thì chạy mọi nơi.

**Câu 11. Sách đang được mượn chưa trả, ngày mượn và số ngày quá hạn.**

```sql
SELECT b.title, i.date_out, i.due_date,
       GREATEST(DATEDIFF(CURRENT_DATE, i.due_date), 0) AS days_overdue
FROM book_invoice i
JOIN book b ON b.book_id = i.book_id
WHERE i.return_date IS NULL;
```

Đính chính: đáp án gốc chỉ lọc `due_date < NOW()` mà không kiểm tra **chưa trả**, nên sách đã trả từ lâu vẫn hiện là "quá hạn". `GREATEST(..., 0)` để sách chưa đến hạn có số ngày quá hạn bằng 0 thay vì số âm.

**Câu 12. Sách chưa trả và quá hạn hơn 7 ngày, kèm nhà xuất bản.**

```sql
SELECT b.title, p.name AS publisher, DATEDIFF(CURRENT_DATE, i.due_date) AS days_overdue
FROM book_invoice i
JOIN book b      ON b.book_id = i.book_id
JOIN publisher p ON p.pub_id = b.pub_id
WHERE i.return_date IS NULL
  AND i.due_date < CURRENT_DATE - INTERVAL 7 DAY;
```

:::pitfall[Bọc cột trong hàm khiến điều kiện non-sargable, không dùng được index]{level=mid}
Viết điều kiện dưới dạng `due_date < (hằng số)` thay vì `DATEDIFF(NOW(), due_date) > 7` để MySQL dùng được index trên `due_date` (biểu thức bọc cột là *non-sargable*).
:::

**Câu 13. Hôm nay mỗi nhân viên lập bao nhiêu phiếu** (kể cả nhân viên chưa lập phiếu nào).

```sql
SELECT e.emp_id, e.name, COUNT(i.invoice_no) AS invoices_today
FROM employee e
LEFT JOIN book_invoice i
       ON i.emp_id = e.emp_id
      AND i.date_out >= CURRENT_DATE
      AND i.date_out <  CURRENT_DATE + INTERVAL 1 DAY
GROUP BY e.emp_id, e.name;
```

:::pitfall[Điều kiện trên bảng bên phải đặt trong WHERE biến LEFT JOIN thành INNER JOIN]{level=mid}
Bẫy LEFT JOIN kinh điển: đặt điều kiện lọc bảng bên phải (ví dụ ngày lập phiếu) trong `WHERE` khiến các dòng bên trái không khớp (cột bên phải NULL) bị loại — kết quả không bao giờ có số 0. Điều kiện lọc bảng bên phải phải nằm trong `ON`. Dùng khoảng `[hôm nay, ngày mai)` thay vì `DATE(date_out) = CURDATE()` để dùng được index (và đúng cả khi `date_out` là DATETIME).
:::

**Câu 14. Sách của nhà xuất bản ở Hà Nội đã được mượn, kèm số lần mượn.**

```sql
SELECT b.book_id, b.title, COUNT(*) AS times_borrowed
FROM book b
JOIN publisher p    ON p.pub_id = b.pub_id
JOIN book_invoice i ON i.book_id = b.book_id
WHERE p.city = 'Hanoi'
GROUP BY b.book_id, b.title;
```

**Câu 15. Sách của nhà xuất bản ở Hà Nội có giá thấp hơn giá trung bình.**

```sql
SELECT b.title, b.price
FROM book b
JOIN publisher p ON p.pub_id = b.pub_id
WHERE p.city = 'Hanoi'
  AND b.price < (SELECT AVG(price) FROM book);
```

Đề mơ hồ: "trung bình của tất cả sách" hay "trung bình của sách Hà Nội"? Mình theo nghĩa đen (tất cả sách). Nếu là trung bình của sách Hà Nội, subquery phải lọc thêm `city = 'Hanoi'`. Gặp chỗ mơ hồ như vậy trong công việc thì hỏi lại, đừng đoán.

### Bài 4 — SQL trên nền tảng học trực tuyến (9 câu)

Đề cho một database học trực tuyến (sơ đồ trong slide là ảnh, nên mình tự dựng schema tương đương): người dùng có vai trò học viên/giáo viên và trạng thái tài khoản; khoá học do giáo viên dạy; khoá học có chương, chương có bài học; học viên đăng ký khoá học, hoàn thành bài học và chấm điểm khoá học.

```sql
app_user(id PK, username UK, full_name, role ENUM('STUDENT','TEACHER'), status ENUM('ACTIVE','INACTIVE'))
course(id PK, title, teacher_id FK -> app_user, status)
chapter(id PK, course_id FK, title, position)
lesson(id PK, chapter_id FK, title, position)
enrollment(student_id FK, course_id FK, enrolled_at, PRIMARY KEY (student_id, course_id))
lesson_completion(student_id FK, lesson_id FK, completed_at, PRIMARY KEY (student_id, lesson_id))
course_rating(student_id FK, course_id FK, stars TINYINT, created_at, PRIMARY KEY (student_id, course_id))
```

**Câu 1. Top 5 khoá học có điểm đánh giá cao nhất.**

```sql
SELECT c.id, c.title, ROUND(AVG(r.stars), 2) AS avg_stars, COUNT(*) AS ratings
FROM course c
JOIN course_rating r ON r.course_id = c.id
GROUP BY c.id, c.title
HAVING COUNT(*) >= 10                -- tránh khoá có đúng 1 đánh giá 5 sao đứng đầu
ORDER BY avg_stars DESC, ratings DESC
LIMIT 5;
```

:::tradeoff[Xếp hạng theo điểm trung bình: ngưỡng số lượt hay trung bình có trọng số]{level=mid}
Xếp top khoá học theo điểm đánh giá trung bình thì khoá chỉ có đúng một đánh giá 5 sao sẽ đứng đầu. Đặt ngưỡng tối thiểu số lượt đánh giá (`HAVING COUNT(*) >= 10`) là một quyết định sản phẩm; các nền tảng thật thường dùng trung bình có trọng số (Bayesian average) để cân bằng điểm và số lượt.
:::

**Câu 2. Top 5 học viên tham gia nhiều khoá nhất.**

```sql
SELECT u.id, u.full_name, COUNT(*) AS courses
FROM app_user u
JOIN enrollment e ON e.student_id = u.id
WHERE u.role = 'STUDENT'
GROUP BY u.id, u.full_name
ORDER BY courses DESC
LIMIT 5;
```

`LIMIT 5` cắt ngang nếu người thứ 5 và thứ 6 bằng điểm. Muốn giữ cả các trường hợp đồng hạng, dùng `DENSE_RANK() OVER (ORDER BY COUNT(*) DESC)` rồi lọc `rank <= 5`.

**Câu 3. Top 5 khoá học có nhiều chương và bài học nhất.**

```sql
SELECT c.id, c.title,
       COUNT(DISTINCT ch.id) AS chapters,
       COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson  l  ON l.chapter_id = ch.id
GROUP BY c.id, c.title
ORDER BY lessons DESC, chapters DESC
LIMIT 5;
```

:::pitfall[Fan-out khi join xuống bảng con làm COUNT bị nhân lên]{level=mid}
Bẫy *fan-out*: khi join `course → chapter → lesson`, mỗi chương lặp lại theo số bài, nên đếm chương phải dùng `COUNT(DISTINCT ch.id)`.
:::

**Câu 4. 5 bài học mà một học viên hoàn thành gần nhất.**

```sql
SELECT l.id, l.title, c.title AS course, lc.completed_at
FROM lesson_completion lc
JOIN lesson  l  ON l.id = lc.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
JOIN course  c  ON c.id = ch.course_id
WHERE lc.student_id = :studentId
ORDER BY lc.completed_at DESC
LIMIT 5;
-- Index gợi ý: (student_id, completed_at) để không phải sort cả lịch sử
```

**Câu 5. Trong một khoá học cụ thể, mỗi học viên đã hoàn thành bao nhiêu bài ở từng chương** (tên học viên, tên khoá, tên chương, số bài đã xong).

```sql
SELECT u.full_name, c.title AS course, ch.title AS chapter,
       COUNT(lc.lesson_id) AS completed_lessons
FROM enrollment e
JOIN app_user u ON u.id = e.student_id
JOIN course   c ON c.id = e.course_id
JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson l ON l.chapter_id = ch.id
LEFT JOIN lesson_completion lc ON lc.lesson_id = l.id AND lc.student_id = e.student_id
WHERE c.id = :courseId
GROUP BY u.id, u.full_name, c.title, ch.id, ch.title, ch.position
ORDER BY u.full_name, ch.position;
```

Xuất phát từ `enrollment` và LEFT JOIN xuống completion để học viên chưa học chương nào vẫn hiện số 0.

**Câu 6. Các khoá học có học viên bị khoá tài khoản, và những học viên đó.**

```sql
SELECT c.id AS course_id, c.title,
       COUNT(*) AS inactive_students,
       GROUP_CONCAT(u.username ORDER BY u.username) AS usernames
FROM enrollment e
JOIN app_user u ON u.id = e.student_id AND u.status = 'INACTIVE'
JOIN course   c ON c.id = e.course_id
GROUP BY c.id, c.title;
```

Đề gốc hơi mơ hồ (và gần trùng câu 8); mình hiểu là "nhóm theo khoá học, liệt kê học viên bị khoá".

**Câu 7. Top 5 giáo viên đang dạy nhiều khoá nhất.**

```sql
SELECT u.id, u.full_name, COUNT(*) AS active_courses
FROM app_user u
JOIN course c ON c.teacher_id = u.id AND c.status = 'ACTIVE'
WHERE u.role = 'TEACHER'
GROUP BY u.id, u.full_name
ORDER BY active_courses DESC
LIMIT 5;
```

**Câu 8. Học viên bị khoá tài khoản đã đăng ký khoá học: username và tên khoá.**

```sql
SELECT u.username, c.title AS course
FROM app_user u
JOIN enrollment e ON e.student_id = u.id
JOIN course     c ON c.id = e.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.title;
```

**Câu 9. Tỉ lệ phần trăm bài đã hoàn thành của mỗi học viên trong mỗi khoá.**

```sql
WITH course_size AS (
  SELECT ch.course_id, COUNT(l.id) AS total_lessons
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  GROUP BY ch.course_id
),
done AS (
  SELECT lc.student_id, ch.course_id, COUNT(*) AS completed
  FROM lesson_completion lc
  JOIN lesson  l  ON l.id = lc.lesson_id
  JOIN chapter ch ON ch.id = l.chapter_id
  GROUP BY lc.student_id, ch.course_id
)
SELECT u.full_name, c.title,
       COALESCE(d.completed, 0) AS completed,
       cs.total_lessons,
       ROUND(100.0 * COALESCE(d.completed, 0) / NULLIF(cs.total_lessons, 0), 2) AS percent_done
FROM enrollment e
JOIN app_user u     ON u.id = e.student_id
JOIN course   c     ON c.id = e.course_id
LEFT JOIN course_size cs ON cs.course_id = e.course_id
LEFT JOIN done d    ON d.student_id = e.student_id AND d.course_id = e.course_id
ORDER BY c.title, percent_done DESC;
```

Tính tổng và phần đã xong ở hai CTE riêng rồi mới ghép, để tránh fan-out khiến số đếm bị nhân lên. `NULLIF(..., 0)` chống chia cho 0 với khoá chưa có bài nào; `100.0` để ra số thập phân thay vì chia nguyên. Ở hệ thống thật, tiến độ thường được lưu sẵn (bảng `enrollment_progress` cập nhật mỗi khi hoàn thành bài) thay vì tính lại bằng query nặng mỗi lần mở trang.

## Câu hỏi phỏng vấn

### Junior

:::interview[Khi override equals() thì phải làm gì thêm, vì sao?]{level=junior}

Phải override `hashCode()` sao cho hai object `equals` nhau có cùng hash code. `HashMap`/`HashSet` tìm bucket bằng hashCode trước rồi mới so equals; nếu hai object bằng nhau nhưng hash khác nhau, map sẽ coi chúng là hai key khác nhau. Record và Lombok `@EqualsAndHashCode` sinh cả hai cho bạn.
:::

:::interview[WHERE và HAVING khác nhau thế nào?]{level=junior}

WHERE lọc từng dòng trước khi GROUP BY và không dùng được hàm tổng hợp. HAVING lọc các nhóm sau khi tổng hợp, nên dùng được `COUNT(*) >= 2`. Lọc được ở WHERE thì nên lọc ở WHERE — ít dòng hơn để nhóm.
:::

:::interview[@PathVariable và @RequestParam dùng khi nào?]{level=junior}

PathVariable cho phần định danh tài nguyên trong đường dẫn (`/users/1`). RequestParam cho query string, thường là lọc, sắp xếp, phân trang, có thể tuỳ chọn với giá trị mặc định (`?page=2&size=20`).
:::

:::interview[Java truyền tham trị hay tham chiếu?]{level=junior}

Luôn tham trị. Với object, giá trị được copy là tham chiếu, nên method sửa được nội dung object nhưng gán tham số sang object mới thì người gọi không thấy.
:::

### Mid

:::interview[Vì sao đặt điều kiện lọc bảng bên phải trong WHERE lại làm hỏng LEFT JOIN?]{level=mid}

LEFT JOIN giữ dòng bên trái không khớp bằng cách điền NULL cho bên phải. WHERE chạy sau JOIN, và điều kiện như `i.date_out = today` với NULL cho kết quả unknown nên dòng đó bị loại — LEFT JOIN trở thành INNER JOIN. Muốn giữ dòng không khớp (để đếm ra 0), đặt điều kiện vào mệnh đề ON.
:::

:::interview[Vì sao nên dùng constructor injection?]{level=mid}

Dependency có thể `final`, object không bao giờ ở trạng thái thiếu dependency, phụ thuộc bắt buộc hiện rõ trong chữ ký, test bằng `new` mà không cần container, và vòng phụ thuộc bị phát hiện ngay lúc khởi động. Constructor quá dài là tín hiệu class vi phạm single responsibility.
:::

:::interview[Abstract class và interface — khi nào chọn cái nào sau Java 8?]{level=mid}

Interface cho hợp đồng/năng lực, một class thực hiện được nhiều interface, có default method để tiến hoá API mà không phá các implementation cũ. Abstract class khi cần chia sẻ trạng thái, constructor, hoặc một khung thuật toán chung (template method) cho một họ class gần gũi. Mặc định chọn interface; Java 17 có thêm sealed interface để giới hạn tập implementation.
:::

:::interview[ArrayList hay LinkedList?]{level=mid}

Gần như luôn là ArrayList: truy cập O(1), bộ nhớ liền mạch nên thân thiện cache CPU, thêm cuối O(1) khấu hao. LinkedList chỉ có lợi thế lý thuyết khi chèn/xoá ở giữa mà đã có sẵn iterator tại vị trí đó, nhưng tốn bộ nhớ hơn nhiều và duyệt chậm. Cần hàng đợi hai đầu thì dùng ArrayDeque.
:::

:::interview[HTTPS bảo vệ được gì và không bảo vệ được gì?]{level=mid}

Bảo vệ: tính bí mật và toàn vẹn của dữ liệu trên đường truyền, và xác thực server qua chứng chỉ. Không bảo vệ: dữ liệu khi đã đến server (lưu trữ, log), lỗi của chính ứng dụng (SQL injection, phân quyền sai), và metadata như địa chỉ IP, tên miền (SNI vẫn lộ trừ khi dùng ECH).
:::

### Senior

:::interview[Một hàm đệ quy chạy đúng với test nhưng sập trên production với StackOverflowError. Bạn xử lý thế nào?]{level=senior}

Nguyên nhân thường là độ sâu đệ quy tỉ lệ với kích thước dữ liệu thật (danh sách dài, cây suy biến thành đường thẳng, dữ liệu vòng lặp không có điều kiện dừng). Java không tối ưu tail call, nên giải pháp đúng là chuyển sang vòng lặp với stack/queue tường minh (`ArrayDeque`), hoặc đổi thuật toán để độ sâu là O(log n). Tăng `-Xss` chỉ là chữa cháy. Kèm theo: test với dữ liệu kích thước production và phát hiện chu trình bằng tập visited.
:::

:::interview[Khi nào bạn chủ động phi chuẩn hoá dữ liệu?]{level=senior}

Khi một truy vấn đọc quan trọng phải join nhiều bảng hoặc tổng hợp lại liên tục (tiến độ khoá học, số bình luận, tổng đơn hàng), hoặc khi dữ liệu cần được "đóng băng" theo thời điểm (giá trong đơn hàng, địa chỉ giao hàng). Điều kiện: biết rõ nguồn sự thật, cơ chế đồng bộ (cùng transaction, event, job đối soát) và chấp nhận được độ trễ hoặc chi phí ghi tăng thêm.
:::

:::interview[Một query báo cáo dùng DATE(created_at) = CURDATE() chạy ngày càng chậm. Vì sao, sửa thế nào?]{level=senior}

Bọc cột trong hàm khiến biểu thức non-sargable: MySQL không dùng được B-tree index trên `created_at` mà phải quét toàn bộ, nên chậm dần khi bảng lớn. Viết lại thành khoảng `created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY`, kiểm tra bằng `EXPLAIN`. Cách khác là functional index (MySQL 8.0.13+) hoặc generated column có index, nhưng viết lại điều kiện là đơn giản nhất.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| base case | /beɪs keɪs/ | điều kiện dừng của đệ quy | "Every recursive function needs a base case, or it never stops." |
| stack overflow | /stæk ˈoʊvərfloʊ/ | tràn stack | "Deep recursion on a long list caused a stack overflow in production." |
| tail call | /teɪl kɔːl/ | lời gọi đuôi | "The JVM doesn't optimise tail calls, so I convert deep recursion into a loop." |
| two pointers | /tuː ˈpɔɪntərz/ | kỹ thuật hai con trỏ | "After sorting, I walk two pointers inward from both ends." |
| covariant return type | /koʊˈveriənt rɪˈtɜːrn taɪp/ | kiểu trả về hiệp biến | "An overriding method may return a subtype; that's a covariant return type." |
| diamond problem | /ˈdaɪmənd ˈprɑːbləm/ | vấn đề kim cương | "Java avoids the diamond problem by allowing only one superclass." |
| pass-by-value | /pæs baɪ ˈvæljuː/ | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference is copied." |
| invariant | /ɪnˈveriənt/ | bất biến | "Encapsulation means the object protects its own invariants." |
| aggregate function | /ˈæɡrɪɡət ˈfʌŋkʃn/ | hàm tổng hợp | "COUNT and AVG are aggregate functions, so I filter on them in HAVING." |
| correlated subquery | /ˈkɔːrəleɪtɪd ˈsʌbkwɪri/ | truy vấn con tương quan | "An EXISTS correlated subquery avoids duplicate rows from the join." |
| fan-out | /ˈfæn aʊt/ | nhân bản dòng khi join | "Joining down to lessons fans out the chapters, so I count distinct ids." |
| sargable | /ˈsɑːrɡəbl/ | dùng được index khi lọc | "Wrapping the column in DATE() makes the predicate non-sargable." |
| window function | /ˈwɪndoʊ ˈfʌŋkʃn/ | hàm cửa sổ | "I used DENSE_RANK as a window function to keep ties in the top five." |
| normalization | /ˌnɔːrmələˈzeɪʃn/ | chuẩn hoá dữ liệu | "Normalization removes update anomalies; denormalization trades them for read speed." |
| transitive dependency | /ˈtrænsətɪv dɪˈpendənsi/ | phụ thuộc bắc cầu | "Department name depends on department id, which is a transitive dependency." |
| constructor injection | /kənˈstrʌktər ɪnˈdʒekʃn/ | tiêm qua constructor | "I prefer constructor injection because the dependencies can be final." |
| idempotent | /ˌaɪdemˈpoʊtənt/ | gọi nhiều lần cùng kết quả | "PUT and DELETE are idempotent, but POST is not." |
| handshake | /ˈhændʃeɪk/ | bắt tay (TLS) | "During the TLS handshake, the client verifies the server's certificate." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
