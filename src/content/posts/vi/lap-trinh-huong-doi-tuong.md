---
title: "Class, object và ranh giới truy cập: giữ object luôn hợp lệ"
description: "Vì sao dữ liệu sai lọt vào khi ai cũng sửa được field: object, constructor giữ invariant, static là trạng thái dùng chung, access modifier là kích thước ranh giới; cách duyệt class do AI viết."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> Cụm bài **Lập trình hướng đối tượng**: **1. Class, object, access modifier** · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>kiểm tra invariant"]
  C --> O["Object hợp lệ"]
  O --> M["Chỉ đổi qua method<br/>có kiểm tra"]
  M --> O
```

- Object gồm trạng thái, hành vi và định danh; class là khuôn để tạo ra nó.
- Constructor làm object hợp lệ ngay khi sinh ra; viết constructor nào là mất default constructor.
- `static` là một bản dùng chung cho cả class; static có thể thay đổi là biến toàn cục trá hình.
- Access modifier quyết định bao nhiêu chỗ sửa được trạng thái; bắt đầu từ `private`.
- `protected` mở cho cả package, không chỉ lớp con.

**Đọc tiếp nếu:** bạn từng gặp dữ liệu sai mà không biết dòng nào gán, hoặc sắp duyệt class AI sinh có getter/setter cho mọi field.
:::

::::sheet
### Class và object
**Class** là khuôn (field + method), **object** là một instance đúc từ khuôn bằng `new`. Mỗi object có trạng thái, hành vi và định danh riêng.

| Thành phần | Trong code | Ví dụ |
| --- | --- | --- |
| Trạng thái | field | tên, tuổi |
| Hành vi | method | ăn, kêu |
| Định danh | tham chiếu | hai con chó cùng tên vẫn khác |

### Constructor làm object hợp lệ
**Constructor** trùng tên class, không có kiểu trả về, chỉ chạy qua `new`. Nó kiểm tra **invariant** (ràng buộc luôn đúng, ví dụ tuổi ≥ 0) ngay lúc sinh ra.

```java
Animal(String name) {
    this(name, 0);       // constructor chaining
}
Animal(String name, int age) {
    if (age < 0) throw new IllegalArgumentException();
    this.name = name;    // this.name là field
    this.age = age;
}
```

### static thuộc về class
Thành viên **`static`** chỉ có một bản dùng chung cho mọi instance và không có `this`. Dùng khi giá trị không phụ thuộc trạng thái từng object.

```mermaid
flowchart TD
  C["class Animal: static count = 3"]
  A1["dog1: Mực"] -.->|chung| C
  A2["dog2: Vàng"] -.->|chung| C
  A3["dog3: Đốm"] -.->|chung| C
```

### Package và import
**Package** nhóm class liên quan và tạo namespace, nên `java.util.Date` và `java.sql.Date` không đụng nhau. Class ở package khác phải `import`.

- Tên chữ thường, tên miền đảo ngược: `com.company.module`
- Thư mục phải khớp tên package
- `java.lang` luôn được import sẵn
- Chia theo tính năng thường dễ bảo trì hơn theo tầng

### Bốn mức truy cập
Bắt đầu từ **`private`** và chỉ mở khi thật cần, vì thứ đã `public` thành hợp đồng với bên ngoài.

| Modifier | Ai thấy được |
| --- | --- |
| `private` | chỉ trong class |
| default | cùng package |
| `protected` | cùng package + lớp con |
| `public` | mọi nơi |

### Ghi nhớ
- Viết bất kỳ constructor nào là mất default constructor.
- `static` mutable là biến toàn cục trá hình.
- Class top-level chỉ được `public` hoặc default.
- Constructor gọi setter chỉ an toàn khi class `final`.
### Điểm phỏng vấn
- Class khác object thế nào? → Class là khuôn, object là instance tạo bằng `new`.
- Vì sao `main` là static? → JVM gọi nó khi chưa có object nào.
- Static mutable state trong Spring hại gì? → Race condition, khó test, rò bộ nhớ.
### Lỗi thường gặp
- Viết `void Animal()` tưởng constructor, thực ra là method thường.
- Nghĩ `protected` chỉ mở cho lớp con: nó mở cả package.
- Quên constructor không tham số mà JPA, Jackson cần.
::::

## 1. Vấn đề thật

Class `Order` có field `public int quantity` và 23 chỗ trong code gán thẳng vào nó. Một job import gán `quantity = -3`; 41 đơn âm số lượng lọt vào hoá đơn. Không test nào bắt được, vì không có một chỗ duy nhất để test.

## 2. Vì sao dữ liệu sai lọt vào

**Ý chính:** dữ liệu hợp lệ hay không phụ thuộc vào **số chỗ được sửa nó**; mỗi chỗ thêm vào là một chỗ có thể quên kiểm tra.

```mermaid
flowchart LR
  subgraph Mo["Field public"]
    A1["Job import"] --> F1["quantity"]
    A2["Controller"] --> F1
    A3["Admin tool"] --> F1
  end
  subgraph Dong["Field private"]
    B1["Job import"] --> M["addItems()<br/>kiểm tra > 0"]
    B2["Controller"] --> M
    M --> F2["quantity"]
  end
```

Một **object** gói ba thứ: **trạng thái** (dữ liệu), **hành vi** (thao tác trên dữ liệu đó) và **định danh** (hai đơn cùng nội dung vẫn là hai đơn). Ý tưởng cốt lõi: chính object giữ các ràng buộc luôn đúng của nó, gọi là **invariant** (ví dụ "số lượng > 0").

Ý này không riêng Java. Go dùng chữ thường cho field không export và hàm `NewOrder` kiểm tra đầu vào; TypeScript có `private` và `#field`; Python dùng quy ước `_field`; database dùng `CHECK` constraint.

| Công cụ | Trả lời câu hỏi | Lỗi khi dùng sai |
| --- | --- | --- |
| **Constructor** | object có hợp lệ ngay lúc sinh ra không | object nửa vời, chờ ai đó gọi setter cho đủ |
| **Access modifier** | bao nhiêu chỗ đọc, sửa được | 23 chỗ gán, không chỗ nào kiểm tra |
| **`static`** | dữ liệu thuộc từng object hay cả class | biến toàn cục: rò dữ liệu giữa request, giữa test |
| **Package** | nhóm class nào được biết chi tiết của nhau | mọi thứ `public` vì "để package khác dùng được" |

## 3. Mô hình tư duy

**Ý chính:** với mỗi trạng thái, hỏi ai được sửa nó và quy tắc kiểm tra nằm ở đâu; rồi mở ranh giới hẹp nhất mà đủ.

Thứ tự chọn: `private` → package-private → `protected` → `public`. Mở rộng ra luôn dễ; thu hẹp lại thứ đã `public` là phá code người khác.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Field `private` + method có kiểm tra | mặc định cho mọi trạng thái | DTO chỉ chở dữ liệu qua biên (dùng `record`) |
| Package-private (không ghi gì) | chi tiết dùng chung trong một tính năng | thứ module khác cần gọi |
| `protected` | điểm mở rộng có chủ đích cho lớp con | "để test truy cập được" |
| `public` | hợp đồng bạn sẵn sàng giữ lâu dài | method phụ, field |
| `static` không trạng thái | hàm tiện ích, hằng số, factory method | cần mock hoặc thay theo môi trường |
| `static` có thể thay đổi | gần như không bao giờ | cache, bộ đếm trong Spring (dùng bean) |

## 4. Trong Java

**Ý chính:** constructor kiểm tra invariant, field `private`, trạng thái chỉ đổi qua method có kiểm tra; `static` chỉ cho thứ thật sự thuộc về cả class.

```java
public final class Order {
    private static int created = 0;             // một bản cho cả class

    private final String id;                    // trạng thái riêng từng object
    private int quantity;

    public Order(String id, int quantity) {     // object hợp lệ ngay khi sinh ra
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;                           // this.id là field, id là tham số
        this.quantity = quantity;
        created++;                              // chưa thread-safe
    }

    public Order(String id) { this(id, 1); }   // constructor chaining

    public void addItems(int more) {            // đổi trạng thái qua hành vi
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }

    public int quantity() { return quantity; }
    static int created() { return created; }    // package-private
}
```

Cú pháp nền (khai báo biến, method) ở [Java cơ bản](/posts/java-co-ban). Ngôn ngữ khác: Go dùng chữ hoa/thường để export và hàm `NewX` thay constructor; C# có `private`, `internal`, `protected`, `public` gần giống Java; TypeScript kiểm `private` lúc biên dịch, `#field` mới chặn lúc chạy.

::::deep[Object và class: định danh, `==` và Java 25]
**Ý chính:** class là bản thiết kế (field + method); object là một **instance** tạo từ class bằng `new`.

| Object có | Trong code | Ví dụ |
| --- | --- | --- |
| **Trạng thái (state)** | field | tên, tuổi, cân nặng |
| **Hành vi (behavior)** | method | ăn, kêu, ngủ |
| **Định danh (identity)** | tham chiếu | hai con chó cùng tên, cùng tuổi vẫn là hai object; vì thế `==` khác `equals` |

```java
class Animal {
    String name;          // field: trạng thái
    int age;

    void eat() {          // method: hành vi
        System.out.println(name + " đang ăn");
    }
}
```

Một class tạo ra bao nhiêu object cũng được, như một khuôn đúc ra hàng triệu cái bánh. Hay gặp câu "mọi thứ trong Java đều nằm trong class". Chính xác hơn: mọi code nằm trong một **kiểu** (type): class, interface, enum, record. Từ Java 25 (JEP 512), compact source file cho viết `void main()` không cần khai báo class, nhưng compiler vẫn ngầm tạo một class `final` ở unnamed package.
::::

::::deep[Constructor: `this`, chaining, default constructor và `new` chạy những gì]
Constructor chỉ để khởi tạo: trùng tên class, không có kiểu trả về (kể cả `void`), chỉ chạy qua `new`.

```java
class Animal {
    private final String name;
    private int age;

    Animal(String name) {             // overload constructor
        this(name, 0);                // gọi constructor khác: constructor chaining
    }

    Animal(String name, int age) {
        if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        this.name = name;             // this.name là field, name là tham số
        this.age = age;
    }

    void showInfo() {
        System.out.printf("Tên: %s - Tuổi: %d%n", name, age);
    }
}

Animal dog = new Animal("Mực", 2);    // khai báo + tạo
Animal cat;                           // chỉ khai báo, cat chưa trỏ vào đâu
cat = new Animal("Mướp");             // tạo sau
dog.showInfo();                       // truy cập qua dấu chấm
```

| Quy tắc | Vì sao quan trọng |
| --- | --- |
| `this` | Phân biệt field với tham số trùng tên |
| **Constructor chaining** `this(...)` | Nhiều constructor, kiểm tra dữ liệu chỉ viết một chỗ |
| *Default constructor* | Không viết constructor nào thì compiler tự thêm; viết một cái là nó biến mất (JPA, Jackson cần) |
| **Invariant** | Ràng buộc luôn đúng (tuổi ≥ 0): constructor kiểm tra, đừng chờ setter |

- Viết `void Animal()` là ra một method thường, không phải constructor, bug khá khó thấy.
- Constructor chỉ được gọi qua `new`, hoặc `this(...)`/`super(...)` từ constructor khác. Một class có thể có nhiều constructor khác danh sách tham số.
- Đừng để object nửa vời rồi trông chờ ai đó gọi setter cho đủ.
- `new` làm theo thứ tự: cấp phát vùng nhớ trên heap (vùng nhớ chứa object), gán giá trị mặc định cho field. Sau đó chạy khối khởi tạo và `super(...)`, chạy thân constructor, rồi trả về tham chiếu.
- Constructor gọi setter để dùng chung kiểm tra chỉ an toàn khi class `final`: lớp con override setter thì constructor gọi bản của lớp con khi lớp con chưa khởi tạo xong (xem [phần 4](/posts/abstract-class-va-interface)).
::::

::::deep[`static`: thuộc về class, không thuộc về object]
Thành viên `static` chỉ có một bản dùng chung, không có `this`; dùng khi nó không phụ thuộc trạng thái từng object.

```mermaid
flowchart TB
  C["class Animal<br/>static int count = 3"]
  A1["dog1<br/>name=Mực"]
  A2["dog2<br/>name=Vàng"]
  A3["dog3<br/>name=Đốm"]
  A1 -. chung .-> C
  A2 -. chung .-> C
  A3 -. chung .-> C
```

Gọi qua `ClassName.variable`, `ClassName.method()`; method static không truy cập được field của instance. Đừng tăng `Animal.count++` từ bên ngoài, để class tự đếm trong constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // chưa thread-safe
    }

    static int count() { return count; }
}
```

:::tradeoff[Thành viên static hay thành viên instance]{level=junior}
**Câu hỏi quyết định:** *giá trị hoặc hành vi này có phụ thuộc trạng thái của từng object không?*

- `name`, `age` khác nhau theo từng con vật: field của instance.
- Hàm tiện ích không trạng thái (`Math.max`, `List.of`, `Integer.parseInt`), hằng số (`static final`), factory method (`Order.create(...)`): static.
:::

:::pitfall[Trạng thái static có thể thay đổi thực chất là biến toàn cục]{level=mid}
`static Map cache` khó test, không thread-safe, và rò bộ nhớ nếu cứ lớn dần. Trong Spring, để container quản lý singleton bean.
:::

- Thành viên static cũng có access modifier như mọi thành viên khác.
- Vì sao `main` là static: JVM gọi nó khi chưa có object nào.
- Tăng `Animal.count++` ở bên ngoài sau mỗi lần `new` dễ quên và lộ chi tiết nội bộ.
- `count++` trong constructor không thread-safe: hai thread cùng `new` có thể mất một lượt đếm. Cần `AtomicInteger` (xem [race condition](/posts/race-condition-volatile-deadlock)).
- Factory method là method tạo object thay cho `new`.
- Ví dụ hay gặp là `static double chuVi(Circle c)` nhận vào một hình tròn. Chạy được, nhưng hướng đối tượng hơn là để hình tròn tự tính: `circle.perimeter()`, đúng ý đóng gói ở [phần 3](/posts/ke-thua-dong-goi-va-da-hinh). Và dùng `Math.PI` thay cho `3.14`.
- Static mutable state khó test vì không mock được và dữ liệu rò giữa các test.
::::

::::deep[Package và import: namespace, quy tắc file, `import static`]
Package nhóm class liên quan và tạo **namespace**, nên `java.util.Date` và `java.sql.Date` không đụng nhau; class ở package khác phải `import`.

```java
// File: src/main/java/com/vinhnq/shape/Circle.java
package com.vinhnq.shape;

public class Circle { ... }
```

```java
// File ở package khác
package com.vinhnq.app;

import com.vinhnq.shape.Circle;       // import một class
import java.util.*;                   // import cả package (không gồm package con)

public class App {
    Circle c = new Circle(2);
}
```

Cùng package thì không cần import; `java.lang` (`String`, `Math`...) luôn import sẵn. Tên package chữ thường, tên miền đảo ngược (`com.company.project.module`); package `Shape` viết hoa là sai quy ước.

- Lệnh `package` phải là lệnh đầu tiên của file (chỉ comment được đứng trước). Mỗi file thuộc đúng một package.
- Thư mục phải khớp tên package: `com.vinhnq.shape.Circle` nằm ở `.../com/vinhnq/shape/Circle.java`. Compiler và IDE dựa vào quy ước này để tìm class.
- `import static` nhập thành viên static để gọi không cần tên class: `import static java.lang.Math.PI;` rồi viết `PI * r * r`. Hợp với hằng và assertion trong test (`assertThat(...)`); lạm dụng thì người đọc không biết method đến từ đâu.

:::tradeoff[Chia package theo tính năng hay theo tầng]{level=mid}
Chia theo tính năng (`order`, `payment`) thường dễ bảo trì hơn theo tầng (`controller`, `service`, `repository`), vì nhiều class được để package-private. Cách chia package thể hiện kiến trúc.
:::
::::

::::deep[Access modifier: bảng đầy đủ, hai bẫy của `protected`, module]
| Modifier | Trong class | Cùng package | Subclass ở package khác | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

:::pitfall[`protected` còn mở quyền truy cập cho cả package]{level=junior}
`protected` cho truy cập từ cùng package, không chỉ từ lớp con. Nhiều người không để ý.
:::

:::pitfall[`protected` ở package khác chỉ dùng được qua tham chiếu kiểu lớp con]{level=mid}
Lớp con ở package khác đọc được field `protected` của lớp cha qua `this` (hoặc biến có kiểu chính lớp con), nhưng **không** qua biến kiểu lớp cha:

```java
package test;
class Sub extends model.Emp {
    void f(model.Emp other) {
        System.out.println(this.department);   // OK
        System.out.println(other.department);  // lỗi: department has protected access in Emp
    }
}
```

Lý do: `protected` cho lớp con quyền với phần "của chính nó" trong cây kế thừa, không phải quyền đọc mọi object của lớp cha (JLS §6.6.2). Trong cùng package thì không có giới hạn này, vì `protected` bao gồm quyền package.
:::

- Class top-level chỉ được là `public` hoặc default; nested class (class lồng trong class khác) dùng được cả bốn.
- Method `private` chỉ gọi được từ trong class khai báo nó.
- Đổi thứ đã `public` là phải lo tương thích ngược.
- Từ Java 9 (JEP 261), module system (`module-info.java`) thêm một tầng: package `public` mà không được `exports` thì module khác vẫn không dùng được.
- Access modifier áp cho field, method, constructor.
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh class rất nhanh nhưng mặc định mở hết (getter/setter mọi field, constructor rỗng); việc của bạn là thu ranh giới lại.

**Giao cho AI:** sinh khung class, `record` cho DTO, test cho từng invariant (giá trị biên, `null`), đổi field public thành private kèm sửa mọi chỗ gọi bằng refactor của IDE.

**Tự kiểm trong code AI viết:**

- [ ] Không có field `public` có thể thay đổi; mọi field có thể `final` đều là `final`.
- [ ] Constructor kiểm tra invariant; không có object hợp lệ "sau khi gọi đủ setter".
- [ ] Trạng thái có quy tắc (số dư, trạng thái đơn) không có setter, chỉ đổi qua method nghiệp vụ.
- [ ] Không có `static` có thể thay đổi trong bean Spring: `grep -n "static [^f].*=" src/main`.
- [ ] Constructor không tham số chỉ có khi JPA hoặc Jackson cần, và để `protected`.
- [ ] Method phụ, class nội bộ của tính năng là `private` hoặc package-private, không `public`.
- [ ] Constructor gọi method override được thì class phải `final`.

**Prompt mẫu:**

```text
Viết class Order cho Java 21: field id (String), quantity (int > 0).
Quy ước: field private final khi có thể, constructor kiểm tra invariant và ném
IllegalArgumentException, không setter; đổi quantity chỉ qua addItems(int).
Không dùng static có thể thay đổi. Kèm test JUnit 5 cho giá trị 0, -1, 1 và null id.
Liệt kê mọi thành viên public và lý do nó phải public.
```

## 6. Bài tập thời AI

**Ý chính:** luyện nhìn ranh giới: ai sửa được trạng thái, trạng thái sống bao lâu, dùng chung với ai.

### Bài 1: Duyệt một "cache đơn giản" AI viết

AI thêm cache giỏ hàng vào service, mô tả PR: "Bean là singleton nên thread-safe, không cần Redis". Tìm các lỗi, nêu test chứng minh, đề xuất cách sửa.

```java
@Service
public class CartService {
    private static final Map<String, Cart> CARTS = new HashMap<>();

    public Cart cartOf(String userId) {
        return CARTS.computeIfAbsent(userId, id -> new Cart());
    }
}
```

::::deep[Lời giải Bài 1]
- **Singleton không có nghĩa là thread-safe.** Một bean xử lý nhiều request cùng lúc trên nhiều thread; `HashMap` sửa đồng thời có thể mất phần tử hoặc hỏng cấu trúc. Test: 16 thread gọi `cartOf` với 10.000 user khác nhau, kiểm `CARTS.size()`.
- **`static` sống lâu hơn bean.** Hai Spring context trong cùng JVM test (ví dụ hai `@SpringBootTest` khác cấu hình) dùng chung map; giỏ hàng của test này lọt sang test kia.
- **Không giới hạn kích thước:** mỗi user một entry, không bao giờ xoá, nên heap tăng dần tới `OutOfMemoryError`.
- **Nhiều instance:** chạy 3 pod thì mỗi pod một map; request sau rơi vào pod khác là mất giỏ.
- Sửa: giỏ hàng là dữ liệu nghiệp vụ, lưu ở Redis hoặc database. Nếu chỉ cần cache cục bộ: field instance (không `static`) dùng cache có giới hạn và TTL (Caffeine), hoặc tối thiểu `ConcurrentHashMap` có cơ chế xoá.
::::

### Bài 2: Chọn giữa hai thiết kế

AI đưa hai phương án cho trạng thái đơn hàng. (A) `Order` có `setStatus(Status)`, còn `OrderService` tự kiểm "đã thanh toán mới được giao". (B) `Order` có `pay()` và `ship()`, không có setter; `ship()` ném lỗi nếu chưa `pay()`. Chọn một, giải thích; nêu khi nào phương án còn lại hợp lý.

::::deep[Lời giải Bài 2]
Chọn **B**. Quy tắc "chưa trả tiền thì không giao" nằm ở một chỗ, trong object; mọi đường gọi (service, job, admin tool, code AI viết sau này) đều phải đi qua nó. Với A, mỗi chỗ mới gọi `setStatus` là một chỗ có thể quên kiểm, đúng tình huống 23 chỗ gán ở mục 1.

A hợp lý khi object chỉ là **DTO** chở dữ liệu qua biên (form, JSON) và không có quy tắc nào cần giữ; khi đó dùng `record` còn tốt hơn setter. Nếu luồng trạng thái phức tạp (nhiều trạng thái, nhiều chuyển đổi), B có thể tách thành state machine, nhưng vẫn giữ nguyên ý: không ai đặt trạng thái tuỳ ý từ ngoài.
::::

### Bài 3: Đọc sự cố: test chập chờn

CI đỏ khoảng 1 trong 5 lần chạy. `InvoiceNumberTest` chạy riêng thì luôn xanh; chạy cả bộ (JUnit bật chạy song song) thì báo `expected: <INV-1> but was: <INV-3>`. Class liên quan có `private static int next = 1;` và `static String nextNumber() { return "INV-" + next++; }`. Chẩn đoán, việc làm trong 15 phút, cách sửa gốc.

::::deep[Lời giải Bài 3]
- **Chẩn đoán:** `next` là trạng thái `static` có thể thay đổi, dùng chung cho mọi test trong cùng JVM. Test khác chạy trước (hoặc song song) đã tăng nó lên; `next++` còn không thread-safe nên đôi khi trùng số.
- **15 phút:** xác nhận bằng cách chạy test đó sau một test khác gọi `nextNumber()`; tạm tắt chạy song song cho class này để CI xanh trở lại, ghi rõ là tạm.
- **Sửa gốc:** biến bộ sinh số thành bean (`InvoiceNumberGenerator`) có trạng thái instance, tiêm vào nơi dùng; test tạo instance mới cho mỗi lần chạy. Trên production, số hoá đơn phải lấy từ database (sequence) vì nhiều instance đều cấp số.
::::

::::deep[Bài luyện cú pháp: Circle và đề Student]
Code đã chạy thử trên JDK 21.

**Class `Circle`: bán kính, chu vi, diện tích**

```java
public final class Circle {
    private final double radius;

    public Circle(double radius) {
        if (radius < 0) throw new IllegalArgumentException("radius must be >= 0");
        this.radius = radius;
    }

    public double perimeter() { return 2 * Math.PI * radius; }
    public double area() { return Math.PI * radius * radius; }

    public static void main(String[] args) {
        Circle c = new Circle(5.5);
        System.out.printf("Chu vi: %.2f, diện tích: %.2f%n", c.perimeter(), c.area()); // 34.56, 95.03
    }
}
```

Hành vi nằm trong object (đóng gói), object bất biến, dữ liệu kiểm tra ngay trong constructor.

**Class `Student`.** Yêu cầu: sinh viên có họ tên, địa chỉ, email, số điện thoại, mã sinh viên (gồm chữ và số). Hành động: đi học, làm bài tập, nộp học phí, làm bài kiểm tra, in thông tin. Có constructor có và không có tham số, getter và setter. Tạo vài sinh viên rồi gọi các hành động.

::::

::::deep[Lời giải Bài 2: class Student]
```java
public class Student {
    private static final Pattern CODE = Pattern.compile("[A-Z]\\d{2}[A-Z]{4}\\d{3}");   // ví dụ B22DCCN175
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private String code;
    private String fullName;
    private String address;
    private String email;
    private String phone;
    private boolean tuitionPaid;

    public Student() { }    // đề yêu cầu có; framework như Jackson/JPA cũng cần constructor này

    public Student(String code, String fullName, String address, String email, String phone) {
        setCode(code);
        setFullName(fullName);
        this.address = address;
        setEmail(email);
        this.phone = phone;
    }

    public void attendClass(String subject) { System.out.println(fullName + " đi học môn " + subject); }
    public void doHomework(String title)    { System.out.println(fullName + " làm bài: " + title); }
    public void takeExam(String subject)    { System.out.println(fullName + " kiểm tra môn " + subject); }

    public void payTuition(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("Số tiền phải > 0");
        tuitionPaid = true;
        System.out.println(fullName + " đã nộp " + amount);
    }

    public String getCode() { return code; }
    public void setCode(String code) {
        if (code == null || !CODE.matcher(code).matches())
            throw new IllegalArgumentException("Mã sinh viên không hợp lệ: " + code);
        this.code = code;
    }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) throw new IllegalArgumentException("Thiếu họ tên");
        this.fullName = fullName.strip();
    }
    public String getEmail() { return email; }
    public void setEmail(String email) {
        if (email == null || !EMAIL.matcher(email).matches())
            throw new IllegalArgumentException("Email không hợp lệ: " + email);
        this.email = email;
    }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isTuitionPaid() { return tuitionPaid; }   // không có setter: chỉ đổi qua payTuition

    @Override public String toString() {
        return "Student[%s, %s, %s, %s, %s, đã nộp học phí=%b]"
                .formatted(code, fullName, address, email, phone, tuitionPaid);
    }

    public static void main(String[] args) {
        Student s = new Student("B22DCCN175", "Nguyễn Văn A", "Hà Nội", "a@example.com", "0900000000");
        s.attendClass("Java");
        s.doHomework("OOP");
        s.payTuition(new BigDecimal("15000000"));
        s.takeExam("Java");
        System.out.println(s);
    }
}
```

Đề bắt có setter cho mọi field, nhưng mình vẫn đặt kiểm tra dữ liệu trong setter. `tuitionPaid` không cho đặt từ ngoài, vì trạng thái đó chỉ đổi qua hành vi `payTuition`. Đó là đóng gói thật sự, không chỉ là getter/setter.
::::

::::deep[Lab 04: đề và bảng thử access modifier]
**Lab 04: class `Employee` đóng gói trong package `model`.** Tạo package `lab04` với hai package con: `model` chứa class `Employee`, package còn lại chứa `main`. `Employee` có các field `private`: tên, tuổi, phòng ban, lương, công ty. Class có một constructor nhận 4 tham số (không có công ty), getter/setter, một method in thông tin và một method tăng lương 15% khi đầu vào hợp lệ. Trong `main`, tạo hai nhân viên, in thông tin, tăng lương rồi in lại.

Kèm bài thử access modifier: từ một package khác, truy cập lần lượt field `private`, default, `protected`, `public` để xem dòng nào biên dịch được.

Kết quả bài thử access modifier, từ class `Main` ở package `lab04.app` (khác package, không phải lớp con) truy cập field của một `Employee` khai báo đủ bốn mức:

| Field | Biên dịch được? | Thông báo của `javac` |
| --- | --- | --- |
| `private String name` | Không | `name has private access in Employee` |
| `int age` (default) | Không | `age is not public in Employee; cannot be accessed from outside package` |
| `protected String department` | Không | `department has protected access in Employee` |
| `public double salary` | Có | |

::::

::::deep[Lời giải Lab 04: Employee, Main và output]
Hai file, biên dịch bằng `javac -d out $(find src -name '*.java')` rồi chạy `java -cp out lab04.app.Main`.

```java
// src/lab04/model/Employee.java
package lab04.model;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public final class Employee {
    public static final String DEFAULT_COMPANY = "ABC Corporation";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private String name;
    private int age;
    private String department;
    private BigDecimal salary;
    private String company;

    public Employee(String name, int age, String department, BigDecimal salary) {
        this(name, age, department, salary, DEFAULT_COMPANY);
    }

    public Employee(String name, int age, String department, BigDecimal salary, String company) {
        setName(name);
        setAge(age);
        setDepartment(department);
        if (salary == null || salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
        this.salary = salary;
        setCompany(company);
    }

    /** Tăng lương theo phần trăm, ví dụ raiseSalary(15) là +15%. */
    public void raiseSalary(double percent) {
        if (percent <= 0) throw new IllegalArgumentException("percent must be > 0, got " + percent);
        BigDecimal factor = BigDecimal.ONE.add(BigDecimal.valueOf(percent).divide(HUNDRED));
        salary = salary.multiply(factor).setScale(2, RoundingMode.HALF_UP);
    }

    public void showInfo() {
        System.out.printf("Name: %s%nAge: %d%nDepartment: %s%nSalary: %s%nCompany: %s%n-------------------------%n",
                name, age, department, salary.toPlainString(), company);
    }

    public String getName() { return name; }
    public void setName(String name) {
        if (name == null || name.isBlank()) throw new IllegalArgumentException("name is required");
        this.name = name.strip();
    }
    public int getAge() { return age; }
    public void setAge(int age) {
        if (age < 18 || age > 70) throw new IllegalArgumentException("age out of range: " + age);
        this.age = age;
    }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = Objects.requireNonNull(department, "department"); }
    public BigDecimal getSalary() { return salary; }   // không có setSalary: lương chỉ đổi qua raiseSalary
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = Objects.requireNonNull(company, "company"); }
}
```

```java
// src/lab04/app/Main.java
package lab04.app;

import java.math.BigDecimal;
import java.util.List;
import lab04.model.Employee;

public class Main {
    public static void main(String[] args) {
        List<Employee> staff = List.of(
                new Employee("Lan", 25, "Sales", new BigDecimal("8000")),
                new Employee("Minh", 30, "IT", new BigDecimal("10000")));

        System.out.println("== BEFORE RAISE ==");
        staff.forEach(Employee::showInfo);

        staff.forEach(e -> e.raiseSalary(15));

        System.out.println("== AFTER RAISE ==");
        staff.forEach(Employee::showInfo);

        try {
            staff.get(0).raiseSalary(-5);
        } catch (IllegalArgumentException ex) {
            System.out.println("Rejected: " + ex.getMessage());
        }
        // staff.get(0).name;     // lỗi biên dịch: name has private access in lab04.model.Employee
        // staff.get(0).salary;   // lỗi biên dịch tương tự
    }
}
```

```text
== BEFORE RAISE ==
Name: Lan
Age: 25
Department: Sales
Salary: 8000
Company: ABC Corporation
-------------------------
Name: Minh
Age: 30
Department: IT
Salary: 10000
Company: ABC Corporation
-------------------------
== AFTER RAISE ==
Name: Lan
...
Salary: 9200.00
...
Name: Minh
...
Salary: 11500.00
...
Rejected: percent must be > 0, got -5.0
```

Vì sao viết vậy:

- **Constructor chaining cho công ty mặc định:** đề cho constructor 4 tham số nhưng class có 5 field, output mẫu cho mọi người ở "ABC Corporation". Constructor 4 tham số gọi `this(..., DEFAULT_COMPANY)`. Nếu giá trị **luôn** giống nhau cho mọi object thì nên là hằng `static final`; ở đây công ty có thể khác sau này, nên vẫn là field instance có giá trị mặc định.
- **Đổi tên tham số:** đề đặt `raiseSalary(double amount)` nhưng lại "tăng 15%", tên nói một đằng, hành vi một nẻo. Mình đổi thành `raiseSalary(double percent)` và gọi với `15`. Tên tham số là một phần của API.
- **Đầu vào sai thì ném lỗi:** `IllegalArgumentException` thay vì lặng lẽ bỏ qua, người gọi biết ngay.
- **Không có `setSalary`:** lương chỉ đổi qua `raiseSalary`, đó mới là đóng gói (xem [phần 3](/posts/ke-thua-dong-goi-va-da-hinh)). Tiền dùng `BigDecimal`, làm tròn 2 chữ số.
- **Constructor gọi setter để dùng chung kiểm tra:** chỉ an toàn vì class là `final`. Nếu lớp con override được setter, constructor sẽ gọi bản của lớp con khi lớp con chưa khởi tạo xong (xem [phần 4](/posts/abstract-class-va-interface)).
::::

::::deep[Một senior sẽ sửa thêm gì ở Lab 04]
- Tuổi nên tính từ `LocalDate birthDate`: lưu số tuổi thì sang năm là sai.
- Công ty nên là tham chiếu tới entity `Company`, không phải chuỗi.
- Tăng lương là nghiệp vụ cần audit (ai duyệt, khi nào, mức cũ và mới): thuộc về một service và lưu lịch sử, không chỉ ghi đè một field.
- `showInfo()` in thẳng ra console nên đổi thành `toString()` hoặc trả về DTO để test được.
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026.

- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) (JDK 25): class ngầm định là `final`, ở unnamed package.
- [JEP 261: Module System](https://openjdk.org/jeps/261) (JDK 9).
- [JLS §6.6: Access Control](https://docs.oracle.com/javase/specs/jls/se25/html/jls-6.html#jls-6.6), gồm §6.6.2 về `protected` ngoài package.
::::

## Ghi nhớ

- [ ] Giải thích được vì sao số chỗ sửa được trạng thái quyết định dữ liệu có hợp lệ không.
- [ ] Phân biệt class, object, instance; vì sao định danh làm `==` khác `equals`.
- [ ] Viết constructor kiểm tra invariant; biết khi nào default constructor biến mất và vì sao JPA/Jackson cần constructor không tham số.
- [ ] Chọn `static` cho đúng chỗ; nhận ra static có thể thay đổi là biến toàn cục.
- [ ] Vẽ lại bảng bốn access modifier và hai bẫy của `protected`.
- [ ] Duyệt class AI sinh theo checklist mục 5: thu hẹp setter, `public`, `static`.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| instance | /ˈɪnstəns/ | thể hiện cụ thể của một class | "Each instance has its own copy of the instance fields." |
| constructor chaining | /kənˈstrʌktər ˈtʃeɪnɪŋ/ | constructor gọi lẫn nhau qua this()/super() | "Constructor chaining keeps validation in one place." |
| invariant | /ɪnˈveriənt/ | ràng buộc luôn đúng | "The constructor enforces the invariant that the denominator is never zero." |
| access modifier | /ˈækses ˈmɑːdɪfaɪər/ | phạm vi truy cập | "I start with the most restrictive access modifier and widen it only when needed." |
| package-private | | phạm vi trong package | "Package-private classes keep implementation details out of the public API." |
| namespace | /ˈneɪmspeɪs/ | không gian tên | "Packages give each class a namespace, so two classes can share a simple name." |
| static member | /ˈstætɪk ˈmembər/ | thành viên thuộc về class | "A static member is shared by all instances and has no `this`." |
| default constructor | /dɪˈfɔːlt kənˈstrʌktər/ | constructor mặc định do compiler sinh | "Once you declare any constructor, the default constructor disappears." |
