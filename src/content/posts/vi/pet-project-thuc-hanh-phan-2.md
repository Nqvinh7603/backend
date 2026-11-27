---
title: "Luyện phán đoán cho phỏng vấn backend: Java Core, Spring Boot và web"
description: "Câu trả lời học thuộc hỏng ở câu hỏi tiếp theo: bạn sẽ làm gì. Cách trả lời theo chỗ hỏng và bằng chứng, các mặc định nên chọn (equals, tham trị, interface, constructor injection, idempotency), bài tập duyệt code AI viết, chọn thiết kế và đọc sự cố."
date: 2026-11-17
area: java-core
level: junior
kind: practice
series: backend-fundamentals
tags: [pass-by-value, equals-hashcode, abstract-class-vs-interface, constructor-injection, https]
---

> Cụm bài **Thực hành backend**: [1. Yêu cầu và thiết kế dữ liệu](/posts/pet-project-thuc-hanh) · [2. API và chống overbooking](/posts/pet-project-api-va-trien-khai) · **3. Ôn tập phỏng vấn** · [4. Đệ quy và sắp xếp](/posts/bai-tap-de-quy-va-sap-xep) · [5. Bài tập SQL](/posts/bai-tap-sql-join-group-by) · [6. SQL trên database E-Learning](/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart LR
  D["Định nghĩa<br/>thuộc lòng"] --> F["Hỏng khi nào"]
  F --> E["Chứng minh bằng<br/>test, lệnh, số đo"]
  E --> Q["Mặc định và<br/>khi nào đổi"]
```

- Câu hỏi phỏng vấn tốt và sự cố production đều hỏi cùng một thứ: "chuyện này hỏng thì bạn làm gì".
- Trả lời bốn bước: một câu định nghĩa, chỗ hỏng, cách chứng minh, lựa chọn mặc định.
- `Integer` so bằng `==` đúng tới 127 rồi sai từ 128; override `equals` thì phải override `hashCode`.
- Java luôn truyền tham trị; overload chọn lúc biên dịch, override chọn lúc chạy.
- POST không idempotent: retry sau timeout là sinh bản ghi trùng nếu thiếu idempotency key.

**Đọc tiếp nếu:** bạn sắp phỏng vấn backend, hoặc hay nhờ AI soạn câu trả lời và muốn biết câu nào sẽ bị hỏi vặn.
:::

::::sheet
### JDK, JRE và JVM
Ba hộp lồng nhau: **JVM** chạy bytecode, **JRE** thêm thư viện chuẩn để chạy, **JDK** thêm công cụ để viết và build. Từ Java 11 Oracle chỉ phát hành JDK; Temurin vẫn có bản JRE, hoặc tự tạo runtime bằng `jlink`.

```mermaid
flowchart TD
  subgraph JDK["JDK: javac, jar, jshell"]
    subgraph JRE["JRE: thư viện chuẩn"]
      V["JVM: class loader, JIT, GC"]
    end
  end
```

### equals và hashCode
`==` với tham chiếu hỏi "cùng một object không". **`equals()` mặc định chính là `==`**, chỉ so nội dung khi class override nó.

```java
String a = new String("hi"), b = new String("hi");
a == b;        // false: hai object
a.equals(b);   // true: String override
Integer p = 128, q = 128;
p == q;        // false: ngoài cache -128..127
```

### Overload, override, tham trị
**Overload** chọn lúc biên dịch theo kiểu khai báo; **override** chọn lúc chạy theo kiểu thật. Java **luôn truyền tham trị**; với object, thứ được copy là tham chiếu.

| Câu hỏi | Đáp án ngắn |
| --- | --- |
| `Object o = "hi"; print(o)` | gọi bản `print(Object)` |
| Override đổi kiểu trả về? | được, nếu là kiểu con |
| Gán tham số sang object mới? | người gọi không thấy |

### Mặc định nên chọn gì
Chọn mặc định an toàn, chỉ đổi khi có **lý do cụ thể**.

- **Interface** cho hợp đồng; abstract class khi chung trạng thái
- **`ArrayList`**; hai đầu thì `ArrayDeque`
- **Constructor injection**: field `final`, test bằng `new`
- Path variable định danh, query param để lọc

### Web và kể dự án
HTTPS = HTTP trên **TLS**: mã hoá, toàn vẹn, xác thực server. Kể dự án theo **khung sáu ý**, dồn sức vào vấn đề đã giải và kết quả có số.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET | có | có |
| PUT, DELETE | không | có |
| POST | không | không |

### Ghi nhớ
- Override `equals` thì bắt buộc override `hashCode`.
- Getter/setter cho mọi field không phải đóng gói.
- Wrapper luôn so bằng `equals`, không `==`.
- Chỉ ghi lên CV con số tự đo được.
### Điểm phỏng vấn
- Java truyền tham trị hay tham chiếu? → Luôn tham trị, object thì copy tham chiếu.
- Vì sao constructor injection? → Dependency `final`, không bao giờ thiếu.
- ArrayList hay LinkedList? → Gần như luôn ArrayList, nhờ cache locality.
### Lỗi thường gặp
- Nói "Java không có con trỏ" để giải thích tham trị.
- Nói override phải cùng kiểu trả về, quên covariant return type.
- Ghi "p95 < 200 ms" mà không kể được cách đo.
::::

## 1. Vấn đề thật

Ứng viên trả lời "POST không idempotent" trong năm giây. Câu tiếp: "Gateway retry sau 2 giây timeout, 1,8% đơn đặt phòng bị trùng, bạn làm gì?" thì im lặng. Học thuộc dừng đúng chỗ người hỏi bắt đầu chấm điểm.

## 2. Vì sao học thuộc không đủ

**Ý chính:** mỗi kiến thức nền đều có một chỗ hỏng cụ thể; người phỏng vấn và sự cố production đều hỏi chỗ hỏng, không hỏi định nghĩa.

```mermaid
flowchart TD
  K["Kiến thức nền"] --> A["Định nghĩa: ai cũng thuộc"]
  K --> B["Chỗ hỏng: input nào làm sai"]
  B --> C["Bằng chứng: test đỏ, log, số đo"]
  C --> D["Quyết định: mặc định, khi nào đổi"]
```

Chỗ hỏng không riêng Java:

| Kiến thức | Chỗ hỏng | Ở ngôn ngữ khác |
| --- | --- | --- |
| `==` so danh tính, `equals` so nội dung | `Integer` 128 trở lên so bằng `==` ra `false` | Python `is` với số ngoài -5..256; JavaScript `===` với hai object |
| `equals` đi cùng `hashCode` | `HashSet` chứa hai phần tử "bằng nhau" | Python định nghĩa `__eq__` thì `__hash__` thành `None` |
| Truyền tham trị | gán lại tham số, người gọi không thấy | Go, Python, JavaScript cũng vậy |
| POST không idempotent | retry sau timeout tạo bản ghi trùng | mọi HTTP API, mọi gateway có retry |

## 3. Mô hình tư duy

**Ý chính:** trả lời theo bốn bước (một câu, chỗ hỏng, bằng chứng, mặc định) và luôn nói được khi nào bạn **đổi** mặc định.

Cột cuối là phần ghi điểm:

| Mặc định | Dùng khi | Không dùng khi (đổi sang) |
| --- | --- | --- |
| Interface cho hợp đồng | cần mock, một class đóng nhiều vai, nhiều nhà cung cấp | các lớp con chung trạng thái và khung thuật toán: abstract class |
| `ArrayList` | đọc theo index, duyệt tuần tự | thêm, bớt ở hai đầu: `ArrayDeque` |
| Constructor injection, field `final` | dependency bắt buộc | dependency tuỳ chọn: setter injection |
| Path variable `/users/1` | định danh một tài nguyên | lọc, sắp xếp, phân trang: query param |
| `PUT` với id do client tạo | thao tác cần retry an toàn | tạo mới mà server sinh id: `POST` kèm idempotency key |
| So wrapper bằng `equals` | mọi `Integer`, `Long` có thể null | biến kiểu nguyên thuỷ `int`: `==` là đúng |

::::deep[Kể dự án trên CV và khi phỏng vấn: khung sáu ý]
Dồn sức cho ý 5 (vấn đề, cách giải) và ý 6 (kết quả có số tự đo). Fresher thì kể pet project (ví dụ: [khách sạn](/posts/pet-project-thuc-hanh)).

1. Tên dự án → 2. vai trò → 3. quy mô team → 4. chức năng và người dùng → 5. **vấn đề và cách giải** (năng lực thật) → 6. **kết quả có số** ("làm xong" thành "làm tốt").

CV 3–4 dòng; bản nói ~60 giây, mỗi ý một hai câu, dừng ở ý 5 và 6 để được hỏi sâu.

*Các con số trong ví dụ dưới đây chỉ để minh hoạ, không phải kết quả đo thật.*

| # | Ý | Ví dụ (pet project khách sạn) | Vì sao người phỏng vấn cần |
| --- | --- | --- | --- |
| 1 | Tên dự án | Hotel Booking System | Để nhắc lại và hỏi tiếp cho dễ |
| 2 | Vai trò | Backend Developer | Cho biết bạn chịu trách nhiệm phần nào, câu hỏi sau sẽ xoáy vào đó |
| 3 | Quy mô team | 4 người (2 backend, 1 frontend, 1 tester), hoặc "làm một mình" | Cho biết phạm vi: tự làm hết hay phối hợp, review code, chia việc |
| 4 | Chức năng chính và người dùng | Nhân viên khách sạn quản lý phòng; khách du lịch tìm và đặt phòng | Cho biết bài toán nghiệp vụ, không chỉ công nghệ |
| 5 | Vấn đề gặp phải và cách giải | Hai khách đặt cùng một phòng cùng lúc gây overbooking; giải bằng transaction trong MySQL cộng update có điều kiện, xem [phần chống overbooking](/posts/pet-project-api-va-trien-khai) | Đây là phần thể hiện năng lực thật; người phỏng vấn đào sâu ở đây |
| 6 | Kết quả, có **con số đo được** | API đặt phòng p95 < 200 ms với 100 user đồng thời (đo bằng k6), 0 lượt đặt trùng trong test 1.000 request song song | Con số biến "làm xong" thành "làm tốt", và cho người phỏng vấn thứ để hỏi tiếp |

Bản viết trên CV:

> **Hotel Booking System** · Backend Developer · team 4 người · Java 21, Spring Boot, MySQL
> Hệ thống cho nhân viên khách sạn quản lý phòng và cho khách tìm, đặt phòng. Chống đặt trùng phòng khi nhiều người đặt cùng lúc bằng transaction và update có điều kiện; viết integration test với Testcontainers. API đặt phòng p95 < 200 ms ở 100 user đồng thời, 0 lượt overbooking trong test tải 1.000 request song song.

:::tradeoff[Liệt kê công nghệ hay kể vấn đề đã giải quyết]{level=junior}
- **Liệt kê công nghệ** ("Spring Boot, JPA, MySQL, Docker, Redis"): dễ viết, giúp lọt bộ lọc từ khoá của HR, nhưng không phân biệt bạn với người chỉ làm theo tutorial.
- **Kể vấn đề và cách giải** ("chống overbooking bằng update có điều kiện trong transaction"): khó viết hơn, nhưng cho thấy bạn hiểu *vì sao*. Nó còn dẫn buổi phỏng vấn về chỗ bạn mạnh nhất.
- Cách làm hợp lý: một dòng công nghệ ngắn cho bộ lọc, phần còn lại dành cho vấn đề, cách giải và kết quả có số.
:::

Mỗi con số, từ khoá trên CV đều bị hỏi tiếp:

- Isolation level nào, vì sao, để mặc định thì sao? ([transaction và locking](/posts/transaction-isolation-locking))
- Traffic tăng 10 lần thì nghẽn đâu trước? (connection pool, lock trên hàng phòng, query thiếu index)
- Phần nào bạn tự làm? Làm lại sẽ đổi gì?

:::pitfall[Con số trên CV mà không giải thích được cách đo thì phản tác dụng]{level=junior}
"API nhanh" không nói gì; "< 200 ms" mà không biết trung bình hay p95, đo bao nhiêu request, dữ liệu bao lớn còn tệ hơn: bị nghi cả phần còn lại.

Chỉ ghi số **tự đo**; ghi "Kafka", "Redis" thì nói được vì sao cần, hỏng thì sao; nói rõ "em" làm phần nào.
:::

**Kể về một dự án bạn đã làm** (junior). Trả lời theo khung sáu ý trong khoảng một phút, rồi để người phỏng vấn chọn chỗ hỏi sâu. Ví dụ: "Hotel Booking System, em làm backend trong team 4 người; hệ thống cho khách đặt phòng và nhân viên quản lý phòng. Khó nhất là hai người đặt cùng một phòng cùng lúc; em dùng transaction và update có điều kiện nên chỉ một người đặt được. API đặt phòng p95 dưới 200 ms ở 100 user đồng thời."

**CV ghi "API p95 < 200 ms". Bạn đo con số đó thế nào?** (mid). Nêu đủ điều kiện đo, và nói rõ chỉ số là percentile chứ không phải trung bình.

- Công cụ, kịch bản: k6, JMeter hoặc Gatling; bao nhiêu user đồng thời, bao lâu, tỷ lệ đọc/ghi.
- Dữ liệu, môi trường: bao nhiêu bản ghi; local hay staging, cấu hình.
- Chỉ số: p95/p99 (95% request nhanh hơn mức này); trung bình che mất request chậm.

Kể thêm nút thắt đã sửa (thêm index, tăng connection pool). Chỉ đo trên máy cá nhân thì nói thẳng: thành thật về giới hạn phép đo được đánh giá cao hơn con số đẹp.
::::

## 4. Trong Java

**Ý chính:** ba chỗ hỏng hay bị hỏi nhất nằm gọn trong vài dòng; chạy được chúng là trả lời được câu hỏi tiếp theo.

```java
Integer reserved = 200, requested = 200;
System.out.println(reserved == requested);      // false: ngoài cache -128..127
System.out.println(reserved.equals(requested)); // true

static void print(Object o) { System.out.println("Object"); }
static void print(String s) { System.out.println("String"); }
Object o = "hello";
print(o);            // "Object": overload chọn theo kiểu KHAI BÁO, lúc biên dịch

static void rename(List<String> names)  { names.add("B"); }            // sửa object chung
static void replace(List<String> names) { names = new ArrayList<>(); } // chỉ đổi bản copy
List<String> names = new ArrayList<>(List.of("A"));
rename(names); replace(names);
System.out.println(names);                      // [A, B]
```

Ngôn ngữ khác: Go so struct bằng `==` theo giá trị nhưng con trỏ theo địa chỉ; C# có `ReferenceEquals` và `Equals`; Node.js so object bằng `===` theo danh tính. Kết quả trong comment đã chạy trên JDK 21. Ôn từng chủ đề ở các mục gập dưới đây và ở [Java cơ bản](/posts/java-co-ban), [OOP](/posts/lap-trinh-huong-doi-tuong) và [Cấu trúc dữ liệu](/posts/cau-truc-du-lieu).

::::deep[JDK, JRE và JVM]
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

**JVM** chạy bytecode `.class` (nạp class, kiểm bytecode, thông dịch + JIT, GC); **JRE** thêm thư viện chuẩn, đủ để *chạy*; **JDK** thêm `javac`, `jar`, `jshell`, `jcmd`..., đủ để *viết và build*.

:::til[Từ Java 11 Oracle không phát hành JRE riêng, dùng jlink để tạo runtime tối giản]{level=mid}
Oracle chỉ còn phát hành JDK: dùng `jlink` tạo runtime chỉ chứa module cần, hoặc image Temurin, Corretto trong Docker. Eclipse Temurin vẫn phát hành bản JRE cho mọi phiên bản.
:::

JVM (Java Virtual Machine) chạy bytecode, mã trung gian trong file `.class`. JIT dịch đoạn chạy nhiều thành mã máy lúc chạy; GC dọn object hết dùng; JVM còn quản lý bộ nhớ. Mỗi hệ điều hành có JVM riêng, bytecode thì giống nhau: "viết một lần, chạy mọi nơi". JRE là Java Runtime Environment, JDK là Java Development Kit.
::::

::::deep[OOP: bốn tính chất, đóng gói thật (ví dụ Wallet) và composition hơn inheritance]
| Tính chất | Trong Java |
| --- | --- |
| **Đóng gói**: giấu trạng thái, đổi qua hành vi có kiểm soát | `private` field, method giữ bất biến |
| **Kế thừa**: dùng lại, mở rộng lớp cha | `extends`, một lớp cha |
| **Trừu tượng**: dùng qua "làm được gì" | `interface`, `abstract class` |
| **Đa hình**: cùng lời gọi, hành vi tuỳ object thật | Override (lúc chạy); overload (lúc biên dịch) |

OOP tổ chức chương trình thành các object tương tác qua method; mỗi object gói dữ liệu (trạng thái) và hành vi (method) trên dữ liệu đó. Hai ý ghi điểm: getter/setter cho mọi field **không phải** đóng gói, và ưu tiên composition hơn inheritance. Tên tiếng Anh: encapsulation, inheritance, abstraction, polymorphism. Invariant (bất biến) là điều kiện luôn phải đúng; override dùng dynamic dispatch (chọn method lúc chạy); abstraction là không quan tâm "làm thế nào".

Getter/setter cho mọi field chỉ là public field đi đường vòng. Đóng gói thật là object tự bảo vệ bất biến của nó:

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

Về kế thừa: nó buộc chặt lớp con vào chi tiết cài đặt của lớp cha (vấn đề *fragile base class*: sửa lớp cha làm hỏng lớp con). Chỉ dùng khi quan hệ thật sự là "is-a" và lớp cha được thiết kế để kế thừa. Còn lại, cho object giữ một object khác và gọi nó (composition).
::::

::::deep[`==`, `equals()` và `hashCode`]
:::pitfall[equals() mặc định chính là ==, và override equals thì phải override hashCode]{level=junior}
`==` với kiểu nguyên thuỷ so **giá trị**, với tham chiếu hỏi **có cùng object không**. "`equals()` so sánh giá trị" là chưa đủ: `equals()` của `Object` **mặc định chính là `==`**, chỉ so nội dung ở class đã override (`String`, `Integer`, `LocalDate`, record).

Override `equals` thì **bắt buộc override `hashCode`**, nếu không `HashMap`/`HashSet` chạy sai.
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
::::

::::deep[Access modifier, `final`, static và instance]
Rộng dần: `private` (cùng class) → (default / package-private) (cùng package) → `protected` (thêm lớp con khác package, qua kế thừa) → `public` (mọi nơi).

Từ Java 9 có tầng **module** (`module-info.java`): class `public` trong package không `exports` thì module khác không thấy.

| Modifier | Cùng class | Cùng package | Lớp con (khác package) | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| (default / package-private) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (qua kế thừa) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

`final` trên biến: gán một lần (object bên trong vẫn đổi); trên method: không override; trên class: không kế thừa. Java 17 có `sealed`: giới hạn *lớp nào* được kế thừa, mềm hơn `final`. Với biến tham chiếu `final`, *tham chiếu* không đổi được. Record ngầm định là final.

:::til[Field final được Java Memory Model đảm bảo hiển thị sau constructor]{level=senior}
Java Memory Model là bộ quy tắc về việc thread này thấy dữ liệu của thread kia lúc nào. Nó đảm bảo: sau khi constructor chạy xong, thread khác thấy đúng giá trị của field `final` mà không cần đồng bộ. Đây là nền tảng của object bất biến (immutable).
:::

| `final` trên | Nghĩa |
| --- | --- |
| Biến | Gán một lần; *object* bên trong vẫn đổi được (`final List<String> l` vẫn `l.add(...)`) |
| Method | Lớp con không override được |
| Class | Không kế thừa được (`String`, wrapper, record) |

Static thuộc class, không override được (chỉ method hiding); instance thuộc object, chọn theo kiểu thật lúc chạy. Trạng thái static thay đổi được thì khó mock, khó test: một lý do Spring dùng bean và DI.

| | Static | Instance |
| --- | --- | --- |
| Thuộc về | Class: `Math.max(a, b)` | Object: `order.total()`, có `this` |
| Override | Không (method hiding) | Có, theo kiểu thật |
| Dùng cho | Tiện ích, factory (`List.of`) | Hành vi theo trạng thái |
::::

::::deep[Overload và override, vấn đề kim cương, abstract class hay interface]
| | Overload | Override |
| --- | --- | --- |
| Tham số | **Khác** (số lượng, kiểu, thứ tự); chỉ khác kiểu trả về là **không** đủ | **Giống** |
| Chọn lúc | Biên dịch, theo kiểu khai báo | Chạy, theo kiểu thật |

:::pitfall[Method override không bắt buộc cùng kiểu trả về (covariant return type)]{level=junior}
Kiểu trả về được là kiểu con (*covariant return type*). Không giảm mức truy cập (`public` → `protected` là lỗi), không ném checked exception rộng hơn; luôn dùng `@Override`.
:::

```java
class Shape { Shape copy() { return new Shape(); } }
class Circle extends Shape {
    @Override Circle copy() { return new Circle(); }   // hợp lệ: covariant return type
}
```

Java không cho đa kế thừa class. `C extends A, B` mà cả `A`, `B` đều có `hello()` (hoặc cùng field): `C` dùng cái nào? Java chọn **một lớp cha, nhiều interface**. Đây là vấn đề kim cương (diamond problem); đa kế thừa *trạng thái* còn gây rắc rối về khởi tạo và bố cục bộ nhớ.

Từ Java 8 interface có `default` method, nên vấn đề kim cương về *hành vi* vẫn có thể xảy ra. Java bắt bạn tự giải quyết rõ ràng:

```java
interface Flyer  { default String move() { return "fly"; } }
interface Swimmer { default String move() { return "swim"; } }

class Duck implements Flyer, Swimmer {
    @Override public String move() {                    // bắt buộc override, nếu không sẽ lỗi biên dịch
        return Flyer.super.move() + " & " + Swimmer.super.move();
    }
}
```

:::tradeoff[Abstract class hay interface]{level=mid}
**Mặc định interface**: dễ mock, một class đóng nhiều vai. **Abstract class** khi chung trạng thái và khung thuật toán (*template method*): `AbstractPaymentProcessor` có sẵn validate → charge → log, lớp con chỉ cài `charge`. Java 17+: `sealed interface` + `record` cho tập kiểu đóng.
:::

| | Abstract class | Interface |
| --- | --- | --- |
| Trạng thái (field instance) | Có | Không (chỉ hằng `static final`) |
| Constructor | Có | Không |
| Method có thân | Có | `default`, `static`, `private` (Java 8/9+) |
| Một class dùng được | Một | Nhiều |
| Ý nghĩa | "là một": khung chung | "làm được": hợp đồng |
::::

::::deep[Java luôn truyền tham trị]
Tham số luôn nhận bản sao; với tham chiếu, thứ được copy là *giá trị của tham chiếu*: method **sửa được object**, nhưng **không làm biến của người gọi trỏ sang object khác**. Như đưa tờ photo địa chỉ nhà: sửa nhà được, sửa tờ photo thì tờ gốc vẫn vậy.

```java
static void rename(Person p) { p.setName("B"); }      // đổi object chung → người gọi thấy
static void replace(Person p) { p = new Person("C"); } // chỉ đổi bản copy của tham chiếu → người gọi không thấy

Person me = new Person("A");
rename(me);   System.out.println(me.getName());   // B
replace(me);  System.out.println(me.getName());   // vẫn B
```

"Java không có con trỏ" là lý do sai: tham chiếu *là* con trỏ (có cả `NullPointerException`), chỉ thiếu phép toán con trỏ.
::::

::::deep[Cấu trúc dữ liệu hay dùng: mảng, danh sách liên kết, stack, queue]
Index: mảng/`ArrayList` O(1), `LinkedList` O(n); stack là LIFO, queue là FIFO.

:::tradeoff[ArrayList, LinkedList, ArrayDeque hay mảng thuần]{level=mid}
`ArrayList` thắng `LinkedList` gần như mọi lúc nhờ cache locality; hai đầu dùng `ArrayDeque`; mảng thuần khi kích thước cố định, cần tốc độ tối đa, hoặc tránh boxing.
:::

| Cấu trúc | Đặc điểm / dùng cho |
| --- | --- |
| Mảng / `ArrayList` | Index O(1); chèn đầu/giữa O(n) |
| `LinkedList` | Index O(n); chèn O(1) nếu đã có node |
| Stack (LIFO) | Lời gọi hàm, undo, DFS, kiểm ngoặc |
| Queue (FIFO) | Hàng đợi tác vụ, BFS, buffer producer–consumer |

LIFO: vào sau ra trước; FIFO: vào trước ra trước. Mảng có bộ nhớ liên tục (contiguous), chèn đầu/giữa phải dời phần tử; với `LinkedList` tìm node vẫn O(n). Cache locality: dữ liệu nằm liền nhau nên CPU đọc nhanh. Boxing là bọc `int` thành `Integer`.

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
| Thêm/xoá cuối | O(1) khấu hao (tính trung bình trên nhiều lần thêm) | O(1) |
| Thêm/xoá đầu hoặc giữa | O(n) (dời phần tử) | O(1) *nếu đã có sẵn node*, tìm node vẫn O(n) |
| Bộ nhớ | Liền mạch, thân thiện cache CPU | Mỗi node thêm 2 con trỏ + header object, rải rác |
::::

::::deep[Spring Boot: IoC, ba cách DI và lấy tham số từ URL]
Spring tạo và nối object thay bạn (IoC); dependency đưa từ ngoài vào (DI), nên qua constructor ([IoC và DI](/posts/ioc-va-dependency-injection)).

**IoC**: không tự `new OrderService(new OrderRepository(...))`; Spring **container** tạo **bean**, lo vòng đời và nối chúng. **DI** có ba cách:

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

Constructor injection: field `final`, test bằng `new` không cần Spring; nhiều tham số quá là class ôm quá nhiều việc. Một constructor thì bỏ được `@Autowired`.

Layer Controller → Service → Repository: xem [phần 2](/posts/pet-project-api-va-trien-khai).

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

**Path variable** định danh *tài nguyên* (`/users/1`); **query param** để *lọc, sắp xếp, phân trang* (`?city=hanoi&page=2`). Thêm `@RequestBody`, `@RequestHeader`, `@CookieValue` ([REST API](/posts/thiet-ke-rest-api-spring-boot)).

Inversion of Control: code không tự tạo và nối object mà giao cho framework. Constructor injection giữ object luôn hợp lệ. Bean là object do Spring quản lý; container đọc cấu hình (annotation). Dependency bắt buộc hiện rõ khi dùng constructor.

DI: dependency được "tiêm" từ ngoài vào. Service lo nghiệp vụ và transaction. Lớp phụ trợ quanh Controller (HTTP) → Service → Repository (dữ liệu): DTO (object chở dữ liệu qua API), entity, mapper, exception handler, config. `@RequestBody` nhận JSON body.
::::

::::deep[Web: method HTTP, HTTPS và TLS bắt tay thế nào (TLS 1.3, HSTS)]
Method nào safe (không đổi dữ liệu), method nào idempotent (gọi nhiều lần vẫn một kết quả):

| Nhóm | Method |
| --- | --- |
| Safe và idempotent | GET, HEAD, OPTIONS |
| Idempotent, không safe | PUT (thay toàn bộ), DELETE |
| Không idempotent | POST; PATCH không đảm bảo |

| Method | Dùng để | Safe | Idempotent |
| --- | --- | --- | --- |
| GET | Đọc tài nguyên | ✓ | ✓ |
| POST | Tạo mới / thực hiện hành động | | |
| PUT | Thay thế toàn bộ tài nguyên | | ✓ |
| PATCH | Sửa một phần | | Không đảm bảo |
| DELETE | Xoá | | ✓ |
| HEAD / OPTIONS | Lấy header / hỏi khả năng (CORS preflight) | ✓ | ✓ |

HTTPS = HTTP trên **TLS**, như thư dán kín có niêm phong: **mã hoá**, **toàn vẹn**, **xác thực server** (chứng chỉ do CA ký chứng minh đúng là `example.com`). Cổng 80 và 443; HTTPS nay là bắt buộc. TLS không chữa lỗi ứng dụng: SQL injection hay lộ dữ liệu qua API vẫn đi trong kênh đã mã hoá.

- Mã hoá: người ở giữa không đọc được. Toàn vẹn: sửa gói tin là bị phát hiện. CA là tổ chức cấp chứng chỉ.
- Khi bắt tay (handshake), hai bên dùng mật mã bất đối xứng (trao đổi khoá ECDHE + chữ ký chứng chỉ) để thống nhất một khoá phiên.
- Sau đó dữ liệu được mã hoá đối xứng (AES-GCM, ChaCha20) vì nhanh hơn nhiều.
- TLS 1.3 rút bắt tay còn 1 round-trip (một lượt đi về).
- HTTP/2 trên trình duyệt chỉ chạy với TLS. Header HSTS bảo trình duyệt luôn dùng HTTPS cho tên miền đó.
::::

## 5. Làm việc với AI

**Ý chính:** AI soạn định nghĩa tốt; bạn tự kiểm chỗ hỏng, phiên bản và mọi con số.

**Giao cho AI:** đóng vai người phỏng vấn hỏi vặn, sinh test tham số hoá cho chỗ hỏng (127, 128, `null`), tóm tắt RFC hay tài liệu Spring, soạn nháp CV từ ghi chú.

**Tự kiểm trong code AI viết:**

- [ ] Mọi `Integer`, `Long`, `Boolean` so bằng `equals` hoặc `Objects.equals`, không `==`.
- [ ] Class nào override `equals` cũng override `hashCode` theo đúng các field đó (hoặc dùng `record`).
- [ ] Dependency bắt buộc nhận qua constructor, field `final`; không `@Autowired` trên field.
- [ ] Endpoint `POST` có thể bị retry thì có idempotency key và unique constraint ở database.
- [ ] Mỗi phiên bản Java, Spring được nhắc tới đã đối chiếu với release notes chính thức.
- [ ] Con số trên CV hay trong câu trả lời là số bạn tự đo, nói được công cụ và điều kiện đo.

**Prompt mẫu:**

```text
Bạn là người phỏng vấn backend. Hỏi tôi về equals/hashCode, truyền tham trị
và idempotency của HTTP, mỗi lần một câu.
Sau mỗi câu tôi trả lời, hỏi tiếp đúng một câu "nếu ... thì bạn làm gì"
về chỗ hỏng của nó. Chấm theo bốn ý: định nghĩa, chỗ hỏng, bằng chứng
(test, log, số đo), mặc định và khi nào đổi. Không đưa đáp án trước khi tôi trả lời.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán, không luyện học thuộc: duyệt bản AI viết, chọn thiết kế, đọc sự cố.

### Bài 1: Duyệt refactor `Integer` do AI viết

AI đổi `int qty` thành `Integer qty` để cho phép null, mô tả "chỉ refactor, hành vi không đổi, test vẫn xanh". Test dùng số lượng 2 và 5. Tìm lỗi, nêu test chứng minh, sửa.

```java
record Line(String sku, Integer qty) {}

boolean sameQuantity(Line ordered, Line shipped) {
    return ordered.qty() == shipped.qty();
}
```

::::deep[Lời giải Bài 1: cache Integer và test tham số hoá]
Lỗi: `==` trên hai `Integer` so danh tính. Từ -128 tới 127 `Integer.valueOf` trả object trong cache nên test xanh; từ 128 trở lên mỗi lần boxing ra object mới.

Kết quả chạy trên JDK 21 (hai `Line` tạo độc lập):

```text
2 ai=true fixed=true
127 ai=true fixed=true
128 ai=false fixed=true
200 ai=false fixed=true
null ai=true fixed=true
```

Sửa: `return Objects.equals(ordered.qty(), shipped.qty());`. Test chứng minh: `@ParameterizedTest` với 127, 128, 1000 và `null`. Mức cao hơn của cache chỉnh được bằng `-XX:AutoBoxCacheMax`, nên test xanh trên máy này có thể đỏ trên máy khác: lý do thêm để không dựa vào `==`.
::::

### Bài 2: Chọn giữa hai thiết kế thanh toán

Service có VNPay, MoMo, sắp thêm cổng thứ ba. AI đưa hai phương án: **A** là `abstract class AbstractPaymentProcessor` có sẵn validate → charge → log và `@Autowired private AuditLog`; **B** là `interface PaymentGateway { ChargeResult charge(Payment p); }` cộng một `PaymentFlow` nhận `List<PaymentGateway>` qua constructor. Chọn, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2: interface cộng composition, và khi nào template method thắng]
Chọn **B**. Mỗi cổng là một bean, thêm cổng là thêm một class; `PaymentFlow` test được bằng `new PaymentFlow(List.of(fakeGateway))` không cần Spring. Thứ tự validate → charge → log vẫn cố định vì nằm ở một chỗ là `PaymentFlow`.

A có hai vấn đề: field injection trong lớp cha làm mọi lớp con khó test, và lớp con buộc chặt vào chi tiết lớp cha (fragile base class).

Lựa chọn đổi sang **A** khi các lớp con thật sự chung trạng thái (bộ đếm retry, client HTTP cấu hình chung) và cần ép thứ tự bước ngay trong kiểu. Khi đó để method khung là `final` và inject qua constructor. Nếu cổng do team khác hay plugin bên ngoài viết, B càng rõ ràng hơn vì họ chỉ phải cài một method.
::::

### Bài 3: Đọc sự cố đặt phòng trùng

Sau khi bật retry ở gateway (timeout 2 giây, retry 1 lần), một giờ dashboard ghi: 12.400 request `POST /bookings`, 3,1% timeout, 220 đơn trùng (cùng khách, cùng phòng, cùng ngày, cách nhau khoảng 2 giây). Log app không có lỗi nào. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3: POST không idempotent gặp retry]
Chẩn đoán: request đầu chạy chậm nhưng vẫn thành công; gateway hết 2 giây thì gửi lại, server tạo đơn thứ hai. Khoảng 2 giây giữa hai bản ghi và log sạch là dấu hiệu. POST không idempotent nên retry không an toàn.

Trong 15 phút: tắt retry cho `POST` ở gateway (giữ cho GET), viết query liệt kê đơn trùng để hoàn tiền hoặc huỷ, báo nhóm CSKH.

Sửa gốc:

- Client gửi header `Idempotency-Key` (UUID mỗi lần bấm); server lưu key cùng kết quả, gặp lại key thì trả kết quả cũ. Header này đang là Internet-Draft của IETF, chưa thành RFC, nhưng nhiều API thanh toán đã dùng cách tương tự.
- Unique constraint ở database làm lưới an toàn cuối, kèm logic chống overbooking ở [phần 2](/posts/pet-project-api-va-trien-khai).
- Tìm vì sao request đầu chậm hơn 2 giây (lock trên hàng phòng, query thiếu index); xem thêm [idempotency trong hệ phân tán](/posts/idempotency-trong-he-thong-phan-tan).
::::

## Ghi nhớ

- [ ] Trả lời một câu hỏi nền theo bốn bước: định nghĩa, chỗ hỏng, bằng chứng, mặc định.
- [ ] `equals` mặc định là `==`; luôn đi cùng `hashCode`; wrapper so bằng `equals`.
- [ ] `print(o)` với `Object o = "hello"` gọi `print(Object)`: overload chọn lúc biên dịch.
- [ ] Java truyền tham trị: `rename` thấy, `replace` không thấy.
- [ ] Giải thích được vì sao retry POST sinh bản ghi trùng và sửa bằng idempotency key.
- [ ] Kể dự án 60 giây theo sáu ý; giải thích được cách đo mọi con số.
- [ ] Bắt AI hỏi vặn câu trả lời của mình, và kiểm mọi phiên bản, con số nó đưa ra.

Thuật toán ở [phần 4](/posts/bai-tap-de-quy-va-sap-xep), database ở [phần 5](/posts/bai-tap-sql-join-group-by). Đọc thêm cho thời AI: [Duyệt code AI viết](/posts/duyet-code-ai-viet).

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
| dynamic dispatch | /daɪˈnæm.ɪk dɪˈspætʃ/ | chọn method lúc chạy | "Overriding relies on dynamic dispatch, so the runtime type decides which method runs." |
| idempotency key | /ˌaɪdemˈpoʊtənsi kiː/ | khoá chống xử lý trùng | "The client sends an idempotency key so a retried POST returns the first result." |
| failure mode | /ˈfeɪljər moʊd/ | cách một thứ hỏng | "Before choosing a default, I ask what its failure mode is." |

## Tham khảo

- [Oracle: Significant Changes in JDK 11](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-11.html) (Oracle ngừng phát hành JRE và Server JRE riêng)
- [Eclipse Temurin trên Docker Hub](https://hub.docker.com/_/eclipse-temurin) (image JRE cho mọi phiên bản; khuyến nghị `jlink`)
- [Spring Framework: Using `@Autowired`](https://docs.spring.io/spring-framework/reference/core/beans/annotation-config/autowired.html) (một constructor thì không cần `@Autowired`)
- [RFC 9110: HTTP Semantics, §9.2 Common Method Properties](https://www.rfc-editor.org/rfc/rfc9110#section-9.2) (safe, idempotent)
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- [RFC 8446: TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446)
- [Python: Data model, `__hash__`](https://docs.python.org/3/reference/datamodel.html#object.__hash__) và [cache số nguyên -5..256](https://docs.python.org/3/c-api/long.html#c.PyLong_FromLong)
