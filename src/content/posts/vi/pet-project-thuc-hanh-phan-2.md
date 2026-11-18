---
title: "Ôn tập phỏng vấn backend: Java Core, Spring Boot và web"
description: "Ôn nhanh các câu hỏi nền tảng trước phỏng vấn: JDK/JRE/JVM, bốn tính chất OOP, == và equals, final, overload và override, truyền tham trị, cấu trúc dữ liệu, IoC/DI, tham số URL và HTTPS."
date: 2026-11-17
area: java-core
level: junior
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · **3. Ôn tập phỏng vấn** · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

Các buổi thực hành của khoá, ngoài pet project đặt phòng ở [phần 1](/posts/pet-project-thuc-hanh) và [phần 2](/posts/pet-project-api-va-trien-khai), còn một buổi **ôn tập kiến thức nền** theo kiểu câu hỏi phỏng vấn. Bài này gom phần ôn Java Core, Spring Boot và web, kèm những chỗ mình thấy đáp án gốc chưa đúng. Phần ôn thuật toán đi cùng bài tập đệ quy, sắp xếp ở [phần 4](/posts/bai-tap-de-quy-va-sap-xep); phần ôn database đi cùng hai bộ bài SQL ở [phần 5](/posts/bai-tap-sql-join-group-by).

Cách đọc gợi ý: dùng như flashcard, tự trả lời từng tiêu đề trước rồi mới đọc phần giải thích.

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

**Các layer** (đã nói kỹ ở [phần 2](/posts/pet-project-api-va-trien-khai)): Controller (HTTP) → Service (nghiệp vụ, transaction) → Repository (dữ liệu), cộng với các lớp phụ trợ: DTO, entity, mapper, exception handler, config.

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

Quy ước: **path variable** định danh *tài nguyên* (`/users/1`), **query param** để *lọc, sắp xếp, phân trang* (`?city=hanoi&page=2`). Ngoài ra còn `@RequestBody` (JSON body), `@RequestHeader`, `@CookieValue`. Chi tiết REST ở bài [Web và REST API](/posts/thiet-ke-rest-api-spring-boot).

## 3. Ôn tập web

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

## Câu hỏi phỏng vấn

### Junior

:::interview[Khi override equals() thì phải làm gì thêm, vì sao?]{level=junior}

Phải override `hashCode()` sao cho hai object `equals` nhau có cùng hash code. `HashMap`/`HashSet` tìm bucket bằng hashCode trước rồi mới so equals; nếu hai object bằng nhau nhưng hash khác nhau, map sẽ coi chúng là hai key khác nhau. Record và Lombok `@EqualsAndHashCode` sinh cả hai cho bạn.
:::

:::interview[@PathVariable và @RequestParam dùng khi nào?]{level=junior}

PathVariable cho phần định danh tài nguyên trong đường dẫn (`/users/1`). RequestParam cho query string, thường là lọc, sắp xếp, phân trang, có thể tuỳ chọn với giá trị mặc định (`?page=2&size=20`).
:::

:::interview[Java truyền tham trị hay tham chiếu?]{level=junior}

Luôn tham trị. Với object, giá trị được copy là tham chiếu, nên method sửa được nội dung object nhưng gán tham số sang object mới thì người gọi không thấy.
:::

### Mid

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

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| covariant return type | /koʊˈveriənt rɪˈtɜːrn taɪp/ | kiểu trả về hiệp biến | "An overriding method may return a subtype; that's a covariant return type." |
| diamond problem | /ˈdaɪmənd ˈprɑːbləm/ | vấn đề kim cương | "Java avoids the diamond problem by allowing only one superclass." |
| pass-by-value | /pæs baɪ ˈvæljuː/ | truyền tham trị | "Java is strictly pass-by-value; for objects, the reference is copied." |
| invariant | /ɪnˈveriənt/ | bất biến | "Encapsulation means the object protects its own invariants." |
| constructor injection | /kənˈstrʌktər ɪnˈdʒekʃn/ | tiêm qua constructor | "I prefer constructor injection because the dependencies can be final." |
| idempotent | /ˌaɪdemˈpoʊtənt/ | gọi nhiều lần cùng kết quả | "PUT and DELETE are idempotent, but POST is not." |
| handshake | /ˈhændʃeɪk/ | bắt tay (TLS) | "During the TLS handshake, the client verifies the server's certificate." |
| dependency injection | /dɪˈpen.dən.si ɪnˈdʒek.ʃən/ | tiêm phụ thuộc | "With dependency injection, the container hands each bean the collaborators it needs." |
| encapsulation | /ɪnˌkæp.sjəˈleɪ.ʃən/ | đóng gói | "Encapsulation isn't getters and setters; it's the object guarding its own state." |
| dynamic dispatch | /daɪˈnæm.ɪk dɪˈspætʃ/ | chọn method lúc chạy | "Overriding relies on dynamic dispatch, so the runtime type decides which method runs." |

## Phụ lục: Kể về dự án trên CV và khi phỏng vấn

Câu "Bạn kể về một dự án đã làm đi" gần như luôn xuất hiện, và với fresher thì pet project chính là dự án đó. Khoá học đưa ra một khung sáu ý trên whiteboard; mình viết lại kèm ví dụ bằng chính [pet project đặt phòng khách sạn](/posts/pet-project-thuc-hanh) của cụm bài này.

### Khung sáu ý

| # | Ý | Ví dụ (pet project khách sạn) | Vì sao người phỏng vấn cần |
| --- | --- | --- | --- |
| 1 | Tên dự án | Hotel Booking System | Để nhắc lại và hỏi tiếp cho dễ |
| 2 | Vai trò | Backend Developer | Cho biết bạn chịu trách nhiệm phần nào, câu hỏi sau sẽ xoáy vào đó |
| 3 | Quy mô team | 4 người (2 backend, 1 frontend, 1 tester), hoặc "làm một mình" | Cho biết phạm vi: tự làm hết hay phối hợp, review code, chia việc |
| 4 | Chức năng chính và người dùng | Nhân viên khách sạn quản lý phòng; khách du lịch tìm và đặt phòng | Cho biết bài toán nghiệp vụ, không chỉ công nghệ |
| 5 | Vấn đề gặp phải và cách giải | Hai khách đặt cùng một phòng cùng lúc gây overbooking; giải bằng transaction trong MySQL cộng update có điều kiện, xem [phần chống overbooking](/posts/pet-project-api-va-trien-khai) | Đây là phần thể hiện năng lực thật; người phỏng vấn đào sâu ở đây |
| 6 | Kết quả, có **con số đo được** | API đặt phòng p95 < 200 ms với 100 user đồng thời (đo bằng k6), 0 lượt đặt trùng trong test 1.000 request song song | Con số biến "làm xong" thành "làm tốt", và cho người phỏng vấn thứ để hỏi tiếp |

*Các con số trong bảng và đoạn mẫu dưới đây chỉ là ví dụ minh hoạ, không phải kết quả đo thật. Trên CV, chỉ ghi số bạn đã tự đo và giải thích được cách đo.*

Bản viết trên CV (3–4 dòng là đủ):

> **Hotel Booking System** · Backend Developer · team 4 người · Java 21, Spring Boot, MySQL
> Hệ thống cho nhân viên khách sạn quản lý phòng và cho khách tìm, đặt phòng. Chống đặt trùng phòng khi nhiều người đặt cùng lúc bằng transaction và update có điều kiện; viết integration test với Testcontainers. API đặt phòng p95 < 200 ms ở 100 user đồng thời, 0 lượt overbooking trong test tải 1.000 request song song.

Bản nói (khoảng 60 giây) đi đúng thứ tự sáu ý, mỗi ý một hai câu, dừng lại ở ý 5 và 6 để người phỏng vấn chọn chỗ hỏi sâu.

### Chuẩn bị cho câu hỏi đào sâu

Mỗi con số và mỗi từ khoá trên CV là một lời mời hỏi tiếp. Chuẩn bị sẵn câu trả lời cho ít nhất các câu sau:

- "Bạn dùng isolation level nào, vì sao? Nếu để mặc định thì chuyện gì xảy ra?" (ôn ở [transaction, isolation level và locking](/posts/transaction-isolation-locking)).
- "200 ms đo thế nào: trung bình hay p95/p99? Tải bao nhiêu user, dữ liệu bao nhiêu bản ghi, đo bằng công cụ gì, máy cấu hình ra sao?"
- "Nếu traffic tăng 10 lần thì chỗ nào nghẽn trước?" (connection pool, lock trên hàng phòng, query tìm kiếm thiếu index).
- "Phần nào bạn tự làm, phần nào của người khác?" và "Nếu làm lại bạn sẽ đổi gì?"

:::pitfall[Con số trên CV mà không giải thích được cách đo thì phản tác dụng]{level=junior}
Viết "API nhanh", "tối ưu hiệu năng" không nói được gì; nhưng viết "< 200 ms" mà khi bị hỏi không biết đó là trung bình hay p95, đo với bao nhiêu request, trên dữ liệu bao lớn thì còn tệ hơn: người phỏng vấn sẽ nghi cả phần còn lại. Chỉ ghi con số bạn **tự đo** được và kể lại được điều kiện đo. Tương tự với từ khoá: ghi "Kafka", "Redis" thì phải trả lời được vì sao cần nó và nó hỏng thì hệ thống ra sao. Thêm một lỗi hay gặp nữa: kể toàn "bọn em đã làm"; hãy nói rõ "em" làm phần nào.
:::

:::tradeoff[Liệt kê công nghệ hay kể vấn đề đã giải quyết]{level=junior}
- **Liệt kê công nghệ** ("Spring Boot, JPA, MySQL, Docker, Redis"): dễ viết, giúp lọt bộ lọc từ khoá của HR, nhưng không phân biệt bạn với người chỉ làm theo tutorial.
- **Kể vấn đề và cách giải** ("chống overbooking bằng update có điều kiện trong transaction"): khó viết hơn, nhưng cho thấy bạn hiểu *vì sao*, và dẫn dắt buổi phỏng vấn về chỗ bạn mạnh nhất.
- Cách làm hợp lý: một dòng công nghệ ngắn cho bộ lọc, phần còn lại dành cho vấn đề, cách giải và kết quả có số.
:::

:::interview[Kể về một dự án bạn đã làm.]{level=junior}
Trả lời theo khung: tên dự án; vai trò (Backend Developer); team bao nhiêu người và bạn phụ trách phần nào; hệ thống làm gì, cho ai; vấn đề khó nhất và cách giải; kết quả có số đo. Ví dụ: "Hotel Booking System, em làm backend trong team 4 người. Hệ thống cho khách đặt phòng và nhân viên quản lý phòng. Khó nhất là hai người đặt cùng một phòng cùng lúc; em dùng transaction và update có điều kiện nên chỉ một người đặt được. API đặt phòng p95 dưới 200 ms ở 100 user đồng thời." Giữ trong khoảng một phút rồi để người phỏng vấn chọn chỗ hỏi sâu.
:::

:::interview[CV ghi "API p95 < 200 ms". Bạn đo con số đó thế nào?]{level=mid}
Nêu đủ điều kiện đo: công cụ (k6, JMeter, Gatling), kịch bản (bao nhiêu user đồng thời, bao lâu, tỷ lệ đọc/ghi), dữ liệu (bao nhiêu bản ghi trong bảng), môi trường (máy local hay staging, cấu hình), và chỉ số là percentile (p95/p99) chứ không phải trung bình, vì trung bình che mất các request chậm. Nói thêm nút thắt đã thấy và đã sửa gì (ví dụ thêm index, tăng connection pool). Nếu chỉ đo trên máy cá nhân thì nói thẳng như vậy; thành thật về giới hạn của phép đo được đánh giá cao hơn một con số đẹp.
:::

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
