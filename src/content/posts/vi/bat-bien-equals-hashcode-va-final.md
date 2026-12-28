---
title: "Object bất biến, equals/hashCode và final: vì sao HashMap làm mất object"
description: "Người dùng đổi email, cache session trả null và một tuần sau heap đầy. Đi từ lỗi đó để hiểu HashMap tìm key thế nào, vì sao equals phải đi cùng hashCode, khi nào nên làm object bất biến, và final khoá được cái gì."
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
HashMap nhìn `hashCode` để chọn ngăn rồi mới so `equals`, nên key bị sửa sau khi `put` coi như thất lạc. Object đại diện cho một giá trị, như tiền hay email, thì làm bất biến, và `record` lo được gần hết phần đó. Entity có vòng đời thì so theo một mã không đổi. Chữ `final` chỉ cấm gán lại biến, object bên trong vẫn sửa được.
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

Hệ thống của bạn giữ phiên đăng nhập trong một `Map<UserKey, Session>`. `UserKey` gồm `userId` và `email`, cả hai đều có setter. Một người đổi email, và request kế tiếp bị coi như chưa đăng nhập. Dựng lại trên máy chỉ cần mấy dòng:

```java
var sessions = new HashMap<UserKey, Session>();
var key = new UserKey(42, "an@old.dev");
sessions.put(key, session);

key.setEmail("an@new.dev");
sessions.get(key);                              // null, dù vẫn là object vừa put
sessions.get(new UserKey(42, "an@old.dev"));    // null, email cũ cũng không ra
sessions.size();                                // 1
```

Gọi `remove(key)` cũng không xoá được. Hệ thống không thấy session nên tạo cái mới, cái cũ nằm lại. Sau một tuần, map giữ 380.000 session không ai chạm tới được nữa và heap đầy. Suốt tuần đó log không có một exception nào.

## Map chọn ngăn trước, so sau

`HashMap` không đi so từng key. Nó gọi `hashCode()`, dùng con số đó chọn ra một ngăn (bucket), rồi chỉ so `equals` với những key nằm trong ngăn ấy. Nhờ vậy map có một triệu phần tử vẫn tìm nhanh.

Lúc `put`, key mang email cũ và vào ngăn 3, chẳng hạn. Đổi email thì hash đổi theo, lần `get` sau lại nhìn vào ngăn 7.

```mermaid
flowchart LR
  P["put(key)"] --> B1["hash cũ: bucket 3"]
  S["sửa field của key"] --> B2["hash mới: bucket 7"]
  G["get(key)"] --> B2
  B2 --> N["null, dù size() = 1"]
```

Tìm bằng email cũ thì tới đúng ngăn 3, nhưng key nằm trong đó giờ đã mang email mới nên `equals` trả `false`. Cả hai đường đều cụt.

Hiểu chỗ này rồi thì luật hay bị hỏi khi phỏng vấn tự nhiên có lý: hai object `equals` nhau phải cùng `hashCode`. Viết `equals` mà quên `hashCode` thì hai bản giống hệt nhau thường rơi vào hai ngăn, `HashSet` giữ cả hai và `contains` trả `false`. Chiều ngược lại không bắt buộc. Hai object khác nhau trùng hash là chuyện thường, map chỉ phải so thêm một lần.

## Giá trị thì đừng cho sửa

Muốn key không lạc thì đừng để ai sửa được nó. Tiền, email, khoảng ngày vốn đã như vậy: 100.000 đồng là 100.000 đồng, cần số khác thì tạo object khác. Loại object này gọi là value object. Từ Java 16 mình viết chúng bằng `record`, `equals` và `hashCode` được sinh sẵn theo mọi field.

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

Có hai chỗ `record` không lo giúp. `BigDecimal` coi `100.0` và `100.00` là khác nhau, vì nó so cả số chữ số sau dấu phẩy (scale). `Money` đưa mọi số về hai chữ số ngay trong constructor, và nếu ai truyền `1.005` thì ném lỗi, còn hơn lặng lẽ làm tròn tiền của khách.

Chỗ thứ hai là `List`. Record chỉ giữ tham chiếu tới danh sách được đưa vào, người gọi thêm một phần tử là record đổi theo. `List.copyOf` chép ra một bản không sửa được. Dòng cuối của đoạn code cũng là chuyện này: `final` cấm trỏ `xs` sang danh sách khác, còn danh sách thì vẫn `add` thoải mái.

Quay lại cache session, đổi `UserKey` thành `record` vẫn chưa đủ. Người dùng đổi email thì key mới khác key cũ, session cũ vẫn mồ côi. Mình sẽ bỏ `email` ra và chỉ dùng `userId`. Thứ người dùng đổi được thì đừng để trong key.

## Đơn hàng thì so theo mã

`Order` hôm nay `NEW`, mai `PAID`, vẫn là đơn đó. So theo mọi field thì đổi trạng thái là đơn lạc trong `Set`, y như session lúc nãy. Lombok `@Data` sinh đúng kiểu so đó, nên đừng gắn nó lên entity JPA.

Đơn có mã sinh ra trước khi lưu, như mã đơn hay UUID tạo trong constructor, thì so theo mã ấy là gọn nhất. Chỉ có id do database cấp thì phải tính cả lúc id còn `null`, [bài về entity JPA](https://steelreed.com/interview/jpa-hibernate/jpa-entity-equals-hashcode/) và Bài 2 bên dưới nói tiếp. Service hay connection thì cứ để `equals` mặc định, không ai cần so chúng theo nội dung.

## Số 3 nằm lại trong class cũ

`final` còn một chỗ hay làm người ta ngạc nhiên. Thư viện chung của công ty có `public static final int MAX_RETRY = 3`. Bạn sửa thành 5, phát hành bản mới, service thay jar mà không build lại, và nó vẫn thử đúng 3 lần.

Lý do là lúc biên dịch service, compiler đã chép thẳng số 3 vào class của service. Mở class đó bằng `javap -c -constants` sẽ thấy hằng số nằm ngay tại chỗ, không có lệnh nào đọc sang thư viện. Chuyện này chỉ xảy ra với kiểu nguyên thuỷ và `String` gán bằng hằng. Con số nào có thể đổi giữa hai bản thư viện thì đặt sau một method như `static int maxRetry()`, hoặc đưa ra config.

## Bài tập

### Bài 1: Duyệt `Money` AI viết

AI đưa class này kèm câu "so theo giá trị, `100.0` bằng `100.00`". Tìm lỗi, viết một test làm nó đỏ, rồi sửa.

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
`compareTo` bỏ qua scale, còn `BigDecimal.hashCode` thì tính cả scale. Vì vậy `100.0` và `100.00` bằng nhau theo `equals` mà hash lại khác.

```java
Set<Money> set = new HashSet<>();
set.add(new Money(new BigDecimal("100.0"), "VND"));
assertTrue(set.contains(new Money(new BigDecimal("100.00"), "VND")));   // đỏ: contains trả false
```

Sửa bằng cách đưa scale về một mức trong constructor như bản `record` ở trên, rồi dùng `equals` và `hashCode` thường. Tính hash trên `amount.stripTrailingZeros()` cũng đúng, nhưng làm một lần ở constructor thì người đọc sau đỡ phải nghĩ.
::::

### Bài 2: `equals` cho entity

`Customer` giữ một `Set<Order>`. `Order` là entity JPA, trạng thái đi từ `NEW` sang `PAID`. AI đưa hai phương án: (A) gắn Lombok `@Data`; (B) `equals` theo `id`, `id` còn `null` thì chỉ bằng chính nó, `hashCode` trả một hằng theo class. Bạn chọn cái nào, và khi nào thì dùng cách thứ ba?

::::deep[Lời giải Bài 2]
Chọn B. Với A, đổi `status` là đổi hash, đơn trong `Set` bị lạc. `@Data` còn đọc cả các quan hệ lazy khi tính hash.

B giữ hash cố định từ trước khi lưu tới hết đời object. Đổi lại, mọi đơn nằm chung một ngăn nên `contains` phải so lần lượt. Một khách có vài chục đơn thì không đáng lo.

Cách thứ ba tốt hơn khi có điều kiện: một mã nghiệp vụ không đổi, sinh trước khi lưu, như mã đơn hoặc UUID tạo ở constructor. Khi đó cả `equals` lẫn `hashCode` tính theo mã này.
::::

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
