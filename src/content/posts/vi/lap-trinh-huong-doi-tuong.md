---
title: "Class, object và ranh giới truy cập: giữ object luôn hợp lệ"
description: "Vì sao dữ liệu sai lọt vào khi ai cũng sửa được field: object, constructor giữ invariant, static là trạng thái dùng chung, access modifier là kích thước ranh giới; cách duyệt class do AI viết."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> Cụm bài **Lập trình hướng đối tượng**: **1. Class, object, access modifier** · [2. Immutable, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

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

**Đọc tiếp nếu:** bạn sắp duyệt class AI sinh có getter/setter cho mọi field.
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

## 1. Vấn đề

Class `Order` có field `public int quantity`, và 23 chỗ trong code gán thẳng vào nó. Một job import gán `quantity = -3`; 41 đơn số lượng âm lọt vào hoá đơn. Không có một chỗ duy nhất để kiểm tra.

## 2. Ý chính

Một **object** gói ba thứ: **trạng thái** (field), **hành vi** (method) và **định danh** (hai đơn cùng nội dung vẫn là hai đơn, nên `==` khác `equals`). **Class** là khuôn để tạo object bằng `new`.

Ý cốt lõi: chính object giữ các ràng buộc luôn đúng của nó, gọi là **invariant** ("số lượng > 0"). Dữ liệu đúng hay sai phụ thuộc **số chỗ được sửa nó**. Mỗi chỗ thêm vào là một chỗ có thể quên kiểm.

| Công cụ | Trả lời câu hỏi | Lỗi khi dùng sai |
| --- | --- | --- |
| **Constructor** | object có hợp lệ ngay lúc sinh ra không | object nửa vời, chờ gọi đủ setter |
| **Access modifier** | bao nhiêu chỗ đọc, sửa được | 23 chỗ gán, không chỗ nào kiểm |
| **`static`** | thuộc từng object hay cả class | biến toàn cục: rò dữ liệu giữa request, giữa test |
| **Package** | class nào được biết chi tiết của nhau | mọi thứ `public` "cho tiện" |

### 2.1 Mở rộng tới đâu?

Thứ tự chọn: `private` → package-private (không ghi gì) → `protected` → `public`. Mở rộng ra luôn dễ; thu hẹp thứ đã `public` là phá code người khác.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Field `private` + method kiểm tra | mặc định cho mọi trạng thái | DTO chỉ chở dữ liệu (dùng `record`) |
| Package-private | chi tiết dùng chung trong một tính năng | thứ module khác cần gọi |
| `protected` | điểm mở rộng có chủ đích cho lớp con | "để test truy cập được" |
| `public` | hợp đồng sẵn sàng giữ lâu dài | method phụ, field |

Hai điều hay quên: `protected` mở cho **cả package**, không chỉ lớp con. Và viết bất kỳ constructor nào thì compiler không thêm **default constructor** nữa (JPA, Jackson cần nó).

## 3. Trong Java

```java
public final class Order {
    private static final AtomicInteger CREATED = new AtomicInteger(); // một bản cho cả class
    private final String id;                    // trạng thái riêng từng object
    private int quantity;

    public Order(String id, int quantity) {     // object hợp lệ ngay khi sinh ra
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;                           // this.id là field, id là tham số
        this.quantity = quantity;
        CREATED.incrementAndGet();
    }
    public Order(String id) { this(id, 1); }   // constructor chaining: kiểm tra chỉ ở một chỗ

    public void addItems(int more) {            // đổi trạng thái qua hành vi, không setter
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }
    public int quantity() { return quantity; }
}
// new Order("o1", -3);  // IllegalArgumentException: quantity must be > 0
```

Ngôn ngữ khác: Go dùng chữ hoa/thường để export và hàm `NewOrder` thay constructor; TypeScript có `private` (lúc biên dịch) và `#field` (lúc chạy); database dùng `CHECK` constraint.

::::deep[Package, import và bẫy của protected]
- **Package** tạo namespace (`java.util.Date` khác `java.sql.Date`). Tên chữ thường, tên miền đảo ngược; thư mục phải khớp tên package. `java.lang` luôn import sẵn.
- Chia package **theo tính năng** (`order`, `payment`) cho phép để nhiều class package-private; chia theo tầng (`controller`, `service`) buộc mọi thứ `public`.
- Lớp con ở package khác đọc field `protected` qua `this`, nhưng **không** qua biến kiểu lớp cha: `other.department` báo lỗi "has protected access".
- Class top-level chỉ là `public` hoặc default. Từ Java 9, package `public` mà module không `exports` thì module khác vẫn không dùng được.
- `void Order()` là method thường, không phải constructor.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh khung class, `record` cho DTO, test cho từng invariant (giá trị biên, `null`).

**Tự kiểm:**

- [ ] Không field `public` thay đổi được; field nào `final` được thì `final`.
- [ ] Constructor kiểm tra invariant; không có object "hợp lệ sau khi gọi đủ setter".
- [ ] Trạng thái có quy tắc (số dư, trạng thái đơn) không có setter.
- [ ] Không `static` thay đổi được trong bean Spring: `grep -rn "static [^f].*=" src/main`.
- [ ] Constructor rỗng chỉ có khi JPA/Jackson cần, và để `protected`.

## 5. Bài tập

### Bài 1: Duyệt "cache đơn giản"

AI mô tả PR: "Bean là singleton nên thread-safe, không cần Redis". Tìm lỗi, nêu test, sửa.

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
- **Singleton không có nghĩa là thread-safe.** Một bean phục vụ nhiều request song song; `HashMap` sửa đồng thời mất phần tử hoặc hỏng. Test: 16 thread gọi `cartOf` với 10.000 user, kiểm `CARTS.size()`.
- **`static` sống lâu hơn bean:** hai Spring context trong cùng JVM test dùng chung map.
- **Không giới hạn:** không bao giờ xoá, heap tăng tới `OutOfMemoryError`.
- **3 pod** là 3 map; request rơi sang pod khác là mất giỏ.
- Sửa: giỏ hàng là dữ liệu nghiệp vụ, lưu Redis hoặc DB. Cache cục bộ thì field instance dùng Caffeine có giới hạn và TTL.
::::

### Bài 2: Chọn giữa hai thiết kế

(A) `Order` có `setStatus(Status)`, `OrderService` tự kiểm "đã thanh toán mới được giao". (B) `Order` có `pay()` và `ship()`, không setter; `ship()` ném lỗi nếu chưa `pay()`. Chọn một; khi nào phương án kia hợp lý?

::::deep[Lời giải Bài 2]
Chọn **B**: quy tắc nằm ở một chỗ, mọi đường gọi (service, job, admin tool, code AI viết sau) đều phải qua nó. Với A, mỗi chỗ gọi `setStatus` mới là một chỗ có thể quên kiểm, đúng tình huống 23 chỗ gán ở mục 1.

A hợp lý khi object chỉ là DTO chở dữ liệu qua biên và không có quy tắc nào; khi đó `record` còn tốt hơn setter.
::::

## Tóm tắt

- Object = trạng thái + hành vi + định danh; class là khuôn.
- Constructor kiểm tra invariant; object hợp lệ từ lúc sinh ra.
- Bắt đầu từ `private`, chỉ mở khi có lý do.
- `static` thay đổi được là biến toàn cục trá hình.
- `protected` mở cho cả package.

Đọc tiếp: [Phần 2: Immutable, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final).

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
