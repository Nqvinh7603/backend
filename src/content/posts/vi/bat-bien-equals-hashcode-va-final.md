---
title: "Object bất biến, equals/hashCode và final: vì sao HashMap làm mất object"
description: "Vì sao HashMap trả null cho key vừa put và HashSet giữ hai bản giống hệt: hash table tìm theo hash rồi mới so equals. Value object immutable và record, hợp đồng equals/hashCode, final khoá gì, hằng static final bị inline, và cách duyệt equals/hashCode do AI viết."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [immutability, record, equals-hashcode, final-keyword, defensive-copy]
---

> Cụm bài **Lập trình hướng đối tượng**: [1. Class, object, access modifier](/posts/lap-trinh-huong-doi-tuong) · **2. Bất biến, equals/hashCode, final** · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  P["put(key)"] --> B1["hash cũ: bucket 3"]
  S["sửa field của key"] --> B2["hash mới: bucket 7"]
  G["get(key)"] --> B2
  B2 --> N["null, dù size() = 1"]
```

- Hash table tìm theo `hashCode` trước, so `equals` sau; hai method lệch nhau là mất object.
- Hai object `equals` nhau phải cùng `hashCode`; quên `hashCode` thì `HashSet.contains` trả `false`.
- Key bị sửa sau khi `put` nằm sai bucket mãi: `get` trả `null`, entry thành rác không ai xoá.
- Value object (`Money`, `Email`) nên immutable; `record` sinh sẵn `equals`/`hashCode` nhưng chỉ immutable **nông**.
- `final` khoá tham chiếu, không khoá object; hằng `static final` nguyên thuỷ hoặc `String` bị chép vào class dùng nó.

**Đọc tiếp nếu:** bạn dùng object tự viết làm key `HashMap` hay phần tử `HashSet`, hoặc sắp duyệt `equals`/`hashCode` do AI hay Lombok sinh.
:::

::::sheet
### Object immutable là gì
**Immutable** là tạo xong chỉ đọc, không sửa; "sửa" trả về object mới. Như hoá đơn đã in: dùng chung giữa các thread không cần khoá.

- Mọi field `private final`, không setter
- Class `final` để lớp con không thêm trạng thái
- **Copy phòng thủ** field sửa được (`List`, `Date`, mảng)
- "Sửa" bằng method `withX(...)` trả object mới

### Record: immutable trong một dòng
Java 16+ `record` sinh constructor, accessor, `equals`, `hashCode`, `toString`. Nhưng chỉ immutable **nông**: vẫn phải `List.copyOf`.

```java
record Customer(String name, List<String> tags) {
    Customer {  // compact constructor
        Objects.requireNonNull(name);
        tags = List.copyOf(tags);
    }
}
```

### equals đi cùng hashCode
Override `equals` thì **bắt buộc** override `hashCode`: hai object bằng nhau phải cùng hash, vì `HashMap` tìm **bucket** theo hash trước.

```mermaid
flowchart TD
  K["map.get(key)"] --> H["hashCode chọn bucket"]
  H --> E["equals so trong bucket"]
  E --> R["Trả giá trị"]
  H -.->|"hash khác dù equals"| M["Sai bucket: không tìm thấy"]
```

### final khoá gì
`final` khoá **tham chiếu**, không khoá object: `final List` vẫn `add` được. Ý nghĩa tuỳ chỗ đặt.

| Đặt ở | Ý nghĩa |
| --- | --- |
| Biến, field | Chỉ gán đúng một lần |
| Method | Lớp con không override được |
| Class | Không ai kế thừa được |
| `static final` | Hằng của class |

### Bẫy hằng static final
Hằng `static final` kiểu primitive hoặc `String` là **compile-time constant**: javac chép thẳng giá trị vào class dùng nó.

- Sửa `MAX = 20`, chỉ build lại `Config`: nơi dùng vẫn thấy 10
- Thư viện dùng chung: giá trị có thể đổi thì đừng làm hằng public
- Thay bằng method `static int max()` hoặc đọc từ config
- Hằng thật sự cố định (`Math.PI`) thì inline là tốt

### Ghi nhớ
- `static` và `final` là hai trục độc lập.
- `==` so identity; `equals` so nội dung nếu được override.
- Enum so bằng `==` được vì mỗi hằng là duy nhất.
- `toString` không in mật khẩu, token, số thẻ.
### Điểm phỏng vấn
- Vì sao override `equals` phải có `hashCode`? → HashMap tìm bucket theo hash trước `equals`.
- Record có immutable hoàn toàn? → Không, chỉ nông; collection vẫn phải copy.
- `final List` thêm phần tử được không? → Được; `final` chỉ cấm gán lại.
### Lỗi thường gặp
- Quên `hashCode`: `HashSet.contains` trả `false` dù object đã có.
- So chuỗi bằng `==`: `"a" == new String("a")` là `false`.
- Record chứa `List` sửa được mà không `List.copyOf`.
::::

::::lab
**Nhiệm vụ:** Viết value object `Money` cho MiniWallet (Phase 0, `wallet-core`, Java thuần) và thấy nó hỏng trong `HashSet` khi thiếu `hashCode` hoặc lệch scale.

**Tự viết:** `Money`, `equals`, `hashCode`, `MoneyDemo` · **Được nhờ agent:** `pom.xml` có JUnit 5.

1. Tạo `Money(BigDecimal amount, String currency)`: class `final`, field `private final`, không setter; `plus`/`minus` trả object mới.
2. Viết `equals` so `amount` và `currency`; chưa viết `hashCode`.
3. Viết `MoneyDemo.main`: thêm `100.00 VND` vào `HashSet`, in `contains` của một `Money` y hệt, thêm `100.0 VND`, in `size`.
4. Chạy: `contains` là `false`, `size` là 2. Thêm `hashCode`, chạy lại: `true`, vẫn 2.
5. Normalize scale về 2 trong constructor, chạy lại: `size` là 1.
6. Viết `MoneyTest` cho các trường hợp trên, chạy `mvn test`.

### Kết quả phải thấy
```text
a.equals(same)        : true
set.contains(same)    : true
set size after 100.0  : 1
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
```

### Thử phá
Bỏ `final` ở `amount`, thêm `setAmount`, rồi sửa một `Money` đang làm key `HashMap` từ 100 thành 200: `map.get(key)` trả `null` dù `size()` vẫn là 1, vì entry nằm ở bucket của hash cũ.

### Agent hỏi lại bạn
- Nếu `equals` so bằng `compareTo` thì `hashCode` phải viết thế nào?
- Viết `Money` bằng `record` thì còn phải tự làm gì?
- Vì sao `Account` không nên làm key của `HashMap`?
::::

## 1. Vấn đề

Cache session đăng nhập là `Map<UserKey, Session>`, `UserKey` gồm `userId` và `email` có setter. Người dùng đổi email thì `get` trả `null`, hệ thống tạo session mới. Sau một tuần map giữ 380.000 session mồ côi, heap đầy, không có exception nào.

## 2. Ý chính

Hash table không so từng phần tử. Nó tính **hash** để chọn ngăn (bucket), rồi chỉ so `equals` trong ngăn đó. Hash và `equals` lệch nhau là tìm sai ngăn.

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Override `equals`, quên `hashCode` | set có hai bản "giống hệt" | hai object bằng nhau rơi vào hai bucket |
| Sửa key sau khi `put` | `get` trả `null` dù `size()` là 1 | entry nằm ở bucket của hash cũ |
| `BigDecimal.equals` | `100.00` và `100.0` là hai phần tử | so cả scale |

### 2.1 So theo giá trị hay theo định danh?

- **Value object** (`Money`, `Email`, `DateRange`): cùng giá trị là một. Làm immutable, `equals`/`hashCode` theo mọi field.
- **Entity** (`Account`, `Order`): có id, trạng thái đổi theo thời gian. Không so theo field hay đổi.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Value object immutable (`record`) | tiền, email, key của map hay cache | object có vòng đời, đổi trạng thái |
| `equals` theo id hoặc business key | entity phải nằm trong `Set` | id chỉ có sau khi lưu mà chưa xử lý `null` |
| `equals` mặc định (identity) | service, connection | object đi qua API, cache, test |

Immutable còn cho thêm: dùng chung giữa các thread không cần khoá.

## 3. Trong Java

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                       // compact constructor
        Objects.requireNonNull(currency);
        amount = amount.setScale(2, RoundingMode.UNNECESSARY);   // 100.0 và 100.00 thành một
    }
    public Money plus(Money other) {                     // "sửa" là trả object mới
        return new Money(amount.add(other.amount), currency);
    }
}

public record Customer(String name, List<String> tags) {
    public Customer { tags = List.copyOf(tags); }        // record chỉ bất biến nông
}

final List<String> xs = new ArrayList<>();
xs.add("a");                                             // được: final chỉ cấm gán lại
```

Ngôn ngữ khác: Kotlin `data class`, C# `record`, Python `@dataclass(frozen=True)`. Python đặt `__hash__ = None` khi bạn viết `__eq__` mà thiếu `__hash__`.

::::deep[Hằng `static final` bị chép sang class khác]
`public static final int MAX_RETRY = 3` là **compile-time constant**: compiler chép số `3` thẳng vào bytecode của class dùng nó. Thư viện đổi thành `5` mà service không build lại thì service vẫn dùng `3`.

- Kiểm: `javap -c -constants` trên class gọi; thấy hằng `3`, không có `getstatic`.
- Giá trị có thể đổi giữa hai bản thư viện thì đừng để là hằng public: dùng `static int maxRetry()` hoặc config.
- Chỉ áp cho kiểu primitive và `String` khởi tạo bằng hằng. `static final List` không bị chép.
::::

## 4. Làm việc với AI

**Giao cho AI:** chuyển class giá trị sang `record`, sinh test hợp đồng `equals`/`hashCode`, tìm mọi chỗ object tự viết làm key `HashMap` hay phần tử `HashSet`.

**Tự kiểm trong code AI viết:**

- [ ] Mọi field trong `equals` cũng có trong `hashCode`, và ngược lại.
- [ ] Field tham gia `equals` là `final`, không có setter.
- [ ] `BigDecimal` được normalize scale; không trộn `compareTo` trong `equals` với `hashCode` theo `BigDecimal`.
- [ ] Entity JPA không mang Lombok `@Data` hay `@EqualsAndHashCode` trên mọi field.
- [ ] Collection trong record được `List.copyOf`; `toString` không in mật khẩu, token.

## 5. Bài tập

### Bài 1: Duyệt `Money` AI viết

AI ghi "so theo giá trị, `100.0` bằng `100.00`". Tìm lỗi, viết test chứng minh, sửa.

```java
public final class Money {
    private final BigDecimal amount;
    private final String currency;
    // constructor gán hai field

    @Override public boolean equals(Object o) {
        return o instanceof Money m && amount.compareTo(m.amount) == 0 && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
```

::::deep[Lời giải Bài 1]
`equals` dùng `compareTo` nên bỏ qua scale, còn `BigDecimal.hashCode` tính cả scale. `100.0` và `100.00` bằng nhau nhưng thường khác hash: vi phạm hợp đồng.

```java
Set<Money> set = new HashSet<>();
set.add(new Money(new BigDecimal("100.0"), "VND"));
assertTrue(set.contains(new Money(new BigDecimal("100.00"), "VND")));   // thường false
```

Sửa: normalize scale trong constructor (như mục 3) rồi dùng `equals`/`hashCode` thường, hoặc chuyển sang `record`. Cách khác: `hashCode` dùng `amount.stripTrailingZeros()`, nhưng normalize một lần ở constructor dễ đọc hơn.
::::

### Bài 2: Chọn cách viết `equals` cho entity

`Customer` giữ `Set<Order>`; `Order` là JPA entity, trạng thái đổi từ `NEW` sang `PAID`. AI đưa hai phương án: **(A)** Lombok `@Data`; **(B)** `equals` theo `id` (id `null` thì chỉ bằng chính nó), `hashCode` trả hằng theo class. Chọn, giải thích, nêu khi nào dùng cách thứ ba.

::::deep[Lời giải Bài 2]
Chọn **B**. Với A, đổi `status` là đổi hash: order trong `Set` bị "mất" như mục 1, và `@Data` còn đụng vào quan hệ lazy. B giữ hash cố định suốt vòng đời, kể cả trước khi lưu. Cái giá: mọi order cùng một bucket, `contains` là O(n); chấp nhận được vì set của một khách nhỏ.

Cách thứ ba, tốt hơn khi có: **business key immutable** sinh trước khi lưu (mã đơn, UUID tạo ở constructor). Khi đó `equals`/`hashCode` theo key đó.
::::

## Tóm tắt

- `HashMap` trả `null` cho key vừa `put` khi hash đổi hoặc lệch với `equals`.
- Bằng nhau theo `equals` thì phải cùng `hashCode`.
- Value object immutable; entity so theo id hoặc business key.
- `record` chỉ immutable nông: `List.copyOf` trong compact constructor.
- `final` chỉ cấm gán lại; hằng `static final` bị chép sang class dùng nó.

Đọc thêm: [Wrapper, BigDecimal và String](/posts/wrapper-bigdecimal-va-string).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| immutable | /ɪˈmjuːtəbl/ | bất biến | "Immutable objects are inherently thread-safe." |
| defensive copy | /dɪˈfensɪv ˈkɑːpi/ | bản sao phòng thủ | "I make a defensive copy of the list in the constructor." |
| contract | /ˈkɑːntrækt/ | hợp đồng (API) | "Equal objects must have equal hash codes; that is part of the contract." |
| value object | /ˈvæljuː ˈɑːbdʒekt/ | object so sánh theo giá trị | "Money is a value object, so two instances with the same amount are equal." |
| shallow immutability | /ˈʃæloʊ ɪˌmjuːtəˈbɪləti/ | bất biến nông | "Records give shallow immutability, so I copy lists in the compact constructor." |
| hash bucket | /hæʃ ˈbʌkɪt/ | ngăn chứa theo hash | "HashMap picks the bucket by hashCode, then compares keys with equals." |
| compile-time constant | /kəmˈpaɪl taɪm ˈkɑːnstənt/ | hằng được inline lúc biên dịch | "Compile-time constants are inlined, so callers have to be recompiled." |
| identity | /aɪˈdentəti/ | định danh của object | "`==` compares identity, while `equals` compares state." |
| business key | /ˈbɪznəs kiː/ | khoá nghiệp vụ không đổi | "I base equals on an immutable business key, not on the generated id." |
