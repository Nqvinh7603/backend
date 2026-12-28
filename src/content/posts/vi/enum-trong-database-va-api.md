---
title: "Enum ở production: EnumSet, EnumMap, singleton, lưu database và tiến hoá API"
description: "Chèn PAID vào giữa enum là 18.000 đơn đã giao đọc ra thành đã trả tiền. Cách lưu enum xuống database để không dính chuyện này, và thêm giá trị mới mà app mobile bản cũ không chết."
coverIcon: "si:openjdk"
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [enumset, enummap, enum-singleton, jpa-enumerated, api-evolution]
---

> Cụm bài **Enum và nested class**: [1. Enum là một class](/posts/enum-va-nested-class) · **2. Enum ở production** · [3. Nested class và lambda](/posts/nested-class-va-lambda)

:::summary
Trong một JVM thì enum khó dùng sai. Xuống tới database hay ra API, tên và thứ tự các hằng trở thành lời hứa với dữ liệu cũ và với client. Lưu bằng tên hoặc bằng mã riêng, đừng lưu theo thứ tự. Thêm một hằng cũng phải tính, vì client bản cũ chưa biết giá trị đó.
:::

::::sheet
### EnumSet và EnumMap
Khi phần tử hay key là enum, dùng `EnumSet`/`EnumMap`. Chúng dựa trên `ordinal`: **bit vector** (≤ 64 hằng chỉ là một `long`) và **mảng**, nhanh hơn `HashSet`/`HashMap`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }
Set<Permission> editor =
    EnumSet.of(Permission.READ, Permission.WRITE);
Map<PaymentMethod, Long> totals =
    new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
// duyệt theo thứ tự khai báo, không nhận null
```

### Enum singleton
Enum có đúng một hằng là cách viết **singleton** mà Effective Java khuyên dùng, vì JVM lo hộ ba việc khó. Trong Spring thì singleton là **bean**.

- Khởi tạo thread-safe, không cần double-checked locking
- Chống reflection: `Cannot reflectively create enum objects`
- Chống serialization: luôn trả đúng instance đang có
- Nhược: không lazy riêng, khó thay trong test

### Lưu enum vào database
Khi rời JVM, tên và thứ tự hằng thành **hợp đồng**. `ORDINAL` lưu vị trí: chèn `PAID` vào giữa là bản ghi `SHIPPED` cũ đọc ra `PAID`, không có exception.

| Cách | Được | Giá |
| --- | --- | --- |
| `ORDINAL` | Tiết kiệm vài byte | Sắp lại hằng là dữ liệu sai |
| `STRING` | Không cần code, đọc được trong SQL | Đổi tên hằng là migration |
| `AttributeConverter` + mã | Tên đổi tự do, mã ngắn | Thêm code, giữ mã duy nhất |

### Enum trong API
**Thêm** một hằng vào response cũng có thể là breaking change: Jackson mặc định ném `InvalidFormatException`. Client đọc dễ dãi, server validate chặt.

```mermaid
flowchart TD
  A["Server thêm hằng mới"] --> B{"Client cũ đọc thế nào?"}
  B -->|"mặc định"| C["InvalidFormatException, cả response hỏng"]
  B -->|"tolerant reader"| D["UNKNOWN + @JsonEnumDefaultValue"]
  E["Request có giá trị lạ"] --> F["Server trả 400"]
```

### Serialization của enum
Java serialization và Jackson chỉ ghi **tên** hằng (`name()`), không ghi field. Đổi tên hay xoá hằng thì dữ liệu cũ không đọc lại được.

- Java: đọc lại bằng `Enum.valueOf`, ra đúng instance
- Jackson mã riêng: `@JsonValue` + `@JsonCreator`
- `hashCode()` đổi giữa các lần chạy JVM
- Cần giá trị ổn định: `name().hashCode()` hoặc mã riêng

### Ghi nhớ
- Không bao giờ dùng `EnumType.ORDINAL`.
- Migration DB đi trước bản deploy ghi hằng mới.
- DB giữ tập giá trị hợp lệ bằng CHECK constraint.
- API: chỉ thêm và deprecate, không đổi tên hay xoá.
### Điểm phỏng vấn
- Vì sao `EnumMap` nhanh hơn `HashMap`? → Mảng theo `ordinal`, không tính hash.
- `ORDINAL` hay `STRING`? → `STRING` hoặc converter; `ORDINAL` sai khi sắp lại hằng.
- Thêm hằng vào response có breaking không? → Có thể: client cũ ném `InvalidFormatException`.
### Lỗi thường gặp
- Chèn hằng vào giữa enum đang lưu `ORDINAL`: dữ liệu cũ lặng lẽ sai.
- Request lạ map lặng lẽ sang `UNKNOWN` thay vì trả 400.
- Dùng `hashCode()` của enum để chia partition hay shard.
::::

Enum trạng thái đơn đang có `PENDING, SHIPPED`. Team cần thêm `PAID`, và để cho đúng trình tự nghiệp vụ thì chèn vào giữa. Test xanh, deploy êm. Hôm sau kế toán hỏi vì sao 18.000 đơn đã giao từ tháng trước giờ lại hiện "đã trả tiền".

Không có exception nào để lần theo. Cột trạng thái được khai báo bằng `@Enumerated` trống, mà mặc định của JPA là `ORDINAL`: lưu vị trí của hằng trong enum. `SHIPPED` trước đây đứng thứ hai nên được lưu là `1`. Giờ vị trí `1` là `PAID`.

## Lưu tên, hay lưu một mã riêng

Đổi thành `@Enumerated(EnumType.STRING)` thì cột chứa chữ `SHIPPED`. Sắp lại enum thoải mái, mở bảng bằng SQL cũng đọc hiểu ngay. Mình chọn cách này cho hầu hết trường hợp. Cái giá là tên hằng bị gắn với dữ liệu: đổi `SHIPPED` thành `DELIVERED` trong code thì phải có migration sửa các dòng cũ.

Khi tên có khả năng đổi, hoặc cột đang chứa mã của một hệ thống cũ như `C`, `B`, thì cho mỗi hằng một mã riêng và để converter dịch qua lại:

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");
    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }
    private static final Map<String, PaymentMethod> BY_CODE = Arrays.stream(values())
        .collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m)); // trùng mã: lỗi lúc load
    public static PaymentMethod fromCode(String c) {
        PaymentMethod m = BY_CODE.get(c);
        if (m == null) throw new IllegalArgumentException("Unknown code: " + c);
        return m;
    }
}

@Converter(autoApply = true)
class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }
    public PaymentMethod convertToEntityAttribute(String c) { return c == null ? null : PaymentMethod.fromCode(c); }
}
// fromCode("W") -> E_WALLET; fromCode("X") -> IllegalArgumentException
```

Gặp mã lạ thì ném lỗi, đừng trả `null`. Đọc sai mà không ai hay chính là chuyện vừa xảy ra ở trên. Viết thêm một test chạy qua hết `values()`, kiểm `fromCode(m.code()) == m`, là yên tâm khi có người thêm hằng.

Bảng đã lỡ lưu `ORDINAL` thì thêm một cột chữ, chép dữ liệu sang theo đúng thứ tự enum lúc dữ liệu được ghi, rồi mới đổi code. Với 18.000 đơn kia, việc đầu tiên là đưa `PAID` xuống cuối enum để dữ liệu cũ đọc lại cho đúng. Nhớ xem riêng những đơn được ghi sau lần deploy, vì số `1` và `2` của chúng theo thứ tự mới.

## Database cũng phải biết giá trị mới

Lưu bằng chữ rồi thì thêm `E_WALLET` có vẻ chỉ là một dòng Java. Nhưng cột loại này thường có CHECK constraint liệt kê các giá trị hợp lệ, do team viết hoặc do Hibernate sinh ra khi tạo bảng. Deploy code trước, migration sau thì khoảng giữa hai lần đó mọi đơn trả bằng ví đều INSERT lỗi. Cho migration nới constraint chạy trước, rồi mới tới bản code biết ghi giá trị mới.

Mình vẫn giữ constraint dù nó thêm một bước. Có nó thì một câu UPDATE gõ tay sai chính tả không lọt vào bảng.

## App cũ gặp chữ nó chưa từng thấy

Database là của mình nên mình sửa được. Điện thoại của khách thì không. Server vừa trả `"paymentMethod": "E_WALLET"`, app bản cũ parse JSON bằng Jackson sẽ ném `InvalidFormatException`, và hỏng luôn cả response chứ không riêng trường đó. Client viết bằng Kotlin hay TypeScript mà `when` hoặc `switch` không có nhánh dự phòng cũng gặp chuyện tương tự.

Vì vậy phía đọc response nên có sẵn một hằng `UNKNOWN` gắn `@JsonEnumDefaultValue` và bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`. Chỉ gắn annotation mà quên bật thì vẫn lỗi như cũ. Với Jackson 2, cờ này nằm trong `DeserializationFeature`, sang Jackson 3 (Spring Boot 4 dùng bản này) nó chuyển qua `EnumFeature`. Màn hình gặp `UNKNOWN` thì hiện "Phương thức khác" là đủ.

Chiều ngược lại thì phải chặt. Client gửi lên một phương thức server không biết thì trả 400 kèm các giá trị hợp lệ. Lặng lẽ nhận thành `UNKNOWN` là bạn đang lưu một đơn không rõ trả bằng gì.

## Ở trong JVM thì cứ thoải mái

Khi enum chưa đi đâu ra ngoài, thứ tự hằng lại có ích. `EnumSet` giữ mỗi hằng bằng một bit, `EnumMap` là một mảng đánh số theo thứ tự, nên cả hai nhanh và gọn hơn `HashSet`, `HashMap`. Key là enum thì cứ dùng chúng. Muốn có một singleton thuần Java, enum với đúng một hằng cũng là cách gọn nhất, còn trong Spring thì đã có bean.

Có một thứ trông vô hại mà không được mang ra ngoài là `hashCode()` của enum. Nó đổi theo mỗi lần chạy JVM, đem chia partition hay shard thì hai máy tính ra hai kết quả. Hãy tính theo `name()` hoặc mã riêng.

## Bài tập

### Bài 1: Duyệt bitmask "gọn và nhanh"

AI lưu quyền của người dùng vào một cột `BIGINT`: ghi bằng `mask |= 1L << p.ordinal()`, đọc lại bằng `values()[bit]`. Tìm lỗi, nói xem test nào làm nó lộ ra, rồi sửa.

::::deep[Lời giải Bài 1]
Vẫn là chuyện lưu theo thứ tự, chỉ đổi hình dạng. Chèn quyền `EXPORT` vào giữa enum thì mask đã lưu đổi nghĩa, người đang có quyền xoá đọc ra thành người được xuất file. Còn khi bản code cũ đọc mask do bản mới ghi, `values()[bit]` có thể ném `ArrayIndexOutOfBoundsException`.

Test: lấy một mask đã lưu từ trước làm dữ liệu mẫu, ví dụ `DELETE` là `4`, và kiểm nó luôn đọc ra đúng `DELETE`. Có người chèn hằng lên trước nó là test đỏ.

Sửa bằng cách cho mỗi hằng một số bit cố định, `READ(0), WRITE(1)`, kiểm trùng bit lúc nạp class, gặp bit lạ thì ném lỗi rõ ràng. Nếu cần tìm người dùng theo quyền bằng SQL thì tách ra bảng `role_permission`, vì `WHERE perms & 8 <> 0` không dùng được index thường.
::::

### Bài 2: Đọc sự cố

Server bắt đầu trả `E_WALLET` trong `paymentMethod` lúc 10:00. Từ 10:02, tỉ lệ crash của app Android bản 3.4 lên 12%, log ghi `InvalidFormatException: Cannot deserialize value of type PaymentMethod from String "E_WALLET"`. Trong 15 phút đầu bạn làm gì, và sau đó sửa gì để không gặp lại?

::::deep[Lời giải Bài 2]
Chờ app cập nhật thì mất nhiều ngày, nên việc gấp nằm ở server. Tắt giá trị mới bằng feature flag, hoặc với client bản cũ thì trả về một giá trị nó đọc được. Không cần rollback cả bản deploy.

Sau đó thêm `UNKNOWN` cùng cờ đọc giá trị lạ vào app, ghi rõ trong tài liệu API rằng enum này có thể có thêm giá trị, và chỉ bật giá trị mới khi đủ nhiều người đã lên bản đọc được nó.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| bit vector | /bɪt ˈvektər/ | vector bit | "EnumSet is backed by a bit vector, so set operations are just bitwise ops." |
| backward compatible | /ˈbækwərd kəmˈpætəbl/ | tương thích ngược | "Adding an enum value isn't always backward compatible for API clients." |
| tolerant reader | /ˈtɑːlərənt ˈriːdər/ | bên đọc dễ dãi với dữ liệu lạ | "Clients should be tolerant readers and map unknown values to UNKNOWN." |
| singleton | /ˈsɪŋɡltən/ | chỉ có một instance | "An enum singleton is safe against reflection and serialization." |
| attribute converter | /ˈætrɪbjuːt kənˈvɜːrtər/ | bộ chuyển đổi cột của JPA | "An attribute converter maps the enum to a stable one-letter code." |
| bitmask | /ˈbɪtmæsk/ | mặt nạ bit | "We store the permission set as a bitmask in a BIGINT column." |
| breaking change | /ˈbreɪkɪŋ tʃeɪndʒ/ | thay đổi làm vỡ client | "Renaming an enum constant in the API is a breaking change." |
| schema migration | /ˈskiːmə maɪˈɡreɪʃn/ | migration cấu trúc DB | "The schema migration that widens the check constraint must ship first." |
