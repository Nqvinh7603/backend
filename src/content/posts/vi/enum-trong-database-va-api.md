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
### `EnumSet` và `EnumMap` khi key là enum
`EnumSet` giữ mỗi hằng bằng một bit, `EnumMap` là một mảng đánh số theo `ordinal()`. Cả hai nhanh và gọn hơn `HashSet`, `HashMap`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }
Set<Permission> editor =
    EnumSet.of(Permission.READ, Permission.WRITE);
Map<PaymentMethod, Long> totals =
    new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
// duyệt theo thứ tự khai báo, không nhận null
```

### Viết singleton bằng enum
Enum có đúng một hằng là cách viết **singleton** gọn nhất trong Java thuần. Trong Spring thì dùng bean.

- JVM bảo đảm khởi tạo an toàn giữa nhiều thread
- Reflection không tạo thêm được object thứ hai
- Serialize rồi đọc lại vẫn ra đúng object đang có
- Nhược điểm là khó thay bằng object giả trong test

### Lưu enum vào database với JPA
`EnumType.ORDINAL` lưu vị trí của hằng. Chèn `PAID` vào giữa enum thì dòng `SHIPPED` cũ đọc ra thành `PAID` mà không có exception.

| Cách lưu | Ưu điểm | Nhược điểm |
| --- | --- | --- |
| `ORDINAL` | Tiết kiệm vài byte | Đổi thứ tự hằng làm sai dữ liệu cũ |
| `STRING` | Không cần thêm code, đọc được trong SQL | Đổi tên hằng phải có migration |
| `AttributeConverter` + mã riêng | Đổi tên hằng tự do, mã ngắn | Thêm code, mã không được trùng |

### Thêm hằng enum mới vào response API
Client cũ dùng Jackson gặp hằng lạ sẽ ném `InvalidFormatException`, nên thêm hằng có thể là **breaking change**. Client cần có sẵn hằng `UNKNOWN` để đọc giá trị lạ.

```mermaid
flowchart TD
  A["Server thêm hằng mới"] --> B{"Client cũ đọc thế nào?"}
  B -->|"mặc định"| C["InvalidFormatException, cả response hỏng"]
  B -->|"tolerant reader"| D["UNKNOWN + @JsonEnumDefaultValue"]
  E["Request có giá trị lạ"] --> F["Server trả 400"]
```

### Serialize enum và `hashCode()` của enum
Java serialization và Jackson mặc định chỉ ghi tên hằng, không ghi field. Đổi tên hay xoá hằng thì dữ liệu cũ không đọc lại được.

- Jackson 3 ghi theo `toString()`, mặc định trùng với `name()`
- Muốn JSON chứa mã riêng thì dùng `@JsonValue` và `@JsonCreator`
- `hashCode()` của enum đổi theo mỗi lần chạy JVM
- Chia partition hay shard thì tính theo `name()` hoặc mã riêng

### Ghi nhớ
- Đừng lưu enum bằng `EnumType.ORDINAL`.
- Chạy migration trước khi deploy code ghi hằng mới.
- Dùng CHECK constraint để database chặn giá trị sai.
- Đừng đổi tên hay xoá hằng mà API đã trả về.
### Điểm phỏng vấn
- Vì sao `EnumMap` nhanh hơn `HashMap`? → Nó là mảng theo `ordinal()` nên không cần tính hash.
- Nên dùng `ORDINAL` hay `STRING`? → `STRING` hoặc converter, vì `ORDINAL` sai khi đổi thứ tự hằng.
- Thêm hằng vào response có breaking không? → Có thể, vì client cũ ném `InvalidFormatException`.
### Lỗi thường gặp
- Chèn hằng vào giữa enum lưu bằng `ORDINAL` làm sai dữ liệu cũ.
- Lưu giá trị lạ trong request thành `UNKNOWN`, đúng ra phải trả 400.
- Chia partition theo `hashCode()` của enum thì hai máy ra hai kết quả.
::::

Enum trạng thái đơn đang có `PENDING, SHIPPED`, team chèn thêm `PAID` vào giữa. Test xanh, deploy không có lỗi. Hôm sau kế toán hỏi vì sao 18.000 đơn đã giao từ tháng trước giờ lại hiện "đã trả tiền". `@Enumerated` để trống thì JPA dùng `ORDINAL`, tức lưu vị trí của hằng: `SHIPPED` được lưu là `1`, mà giờ vị trí `1` là `PAID`.

## Lưu enum bằng `EnumType.STRING` hoặc `AttributeConverter`

**Lưu enum bằng chữ hoặc bằng mã riêng, đừng lưu vị trí. Đổi thứ tự hằng khi đó không làm sai dữ liệu cũ.**

| Cách lưu | Khi nào dùng | Nhược điểm |
| --- | --- | --- |
| `@Enumerated(EnumType.STRING)` | Hầu hết trường hợp, đọc bảng bằng SQL là hiểu | Đổi tên hằng thì phải có migration sửa dòng cũ |
| Mã riêng và converter | Tên có thể đổi, hoặc cột đang chứa mã hệ thống cũ như `C`, `B` | Phải viết converter |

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

Gặp mã lạ thì ném lỗi, đừng trả `null`, để dữ liệu sai không lọt qua mà không ai biết. Viết test chạy qua hết `values()` và kiểm `fromCode(m.code()) == m`, để hằng thêm sau cũng được kiểm.

Bảng đã lỡ lưu `ORDINAL` thì sửa theo thứ tự:

1. Đưa `PAID` xuống cuối enum để dữ liệu cũ đọc lại cho đúng.
2. Xem riêng những đơn ghi sau lần deploy, vì số `1` và `2` của chúng theo thứ tự mới.
3. Thêm cột chữ, chép dữ liệu theo đúng thứ tự enum lúc dữ liệu được ghi, rồi mới đổi code.

## Sửa CHECK constraint trước khi deploy hằng enum mới

**Chạy migration nới CHECK constraint trước, rồi mới deploy code ghi giá trị mới.**

Cột lưu enum thường có CHECK constraint liệt kê giá trị hợp lệ, do team viết hoặc Hibernate sinh ra khi tạo bảng. Deploy code trước thì mọi đơn `E_WALLET` đều INSERT lỗi cho tới khi migration chạy.

Vẫn nên giữ constraint dù thêm một bước, vì nó từ chối câu UPDATE gõ tay sai chính tả.

## Dùng `UNKNOWN` để client cũ đọc được hằng enum mới

**Phía đọc response cần sẵn một hằng `UNKNOWN`, vì app cũ gặp giá trị lạ sẽ hỏng cả response.**

Server vừa trả `"paymentMethod": "E_WALLET"` thì app cũ dùng Jackson ném `InvalidFormatException`. Client Kotlin hay TypeScript có `when` hoặc `switch` thiếu nhánh dự phòng cũng gặp chuyện tương tự.

1. Gắn `@JsonEnumDefaultValue` cho `UNKNOWN`.
2. Bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, quên thì vẫn lỗi. Cờ này nằm trong `DeserializationFeature` ở Jackson 2, và `EnumFeature` ở Jackson 3 (Spring Boot 4 dùng bản này).
3. Màn hình gặp `UNKNOWN` thì hiện "Phương thức khác".

Phía nhận request thì phải chặt: giá trị lạ trả 400 kèm các giá trị hợp lệ. Nhận thành `UNKNOWN` là bạn lưu một đơn không rõ trả bằng gì.

## `EnumSet`, `EnumMap` và `hashCode()` của enum trong JVM

**Trong một JVM, key là enum thì dùng `EnumSet`, `EnumMap`. Ra ngoài JVM thì không dùng `hashCode()` của enum.**

| Công cụ | Cần biết |
| --- | --- |
| `EnumSet` | Mỗi hằng một bit, nhanh và gọn hơn `HashSet` |
| `EnumMap` | Mảng đánh số theo thứ tự hằng, nhanh và gọn hơn `HashMap` |
| Enum một hằng | Cách gọn nhất để có singleton thuần Java. Trong Spring đã có bean |
| `hashCode()` | Đổi theo mỗi lần chạy JVM, nên hai máy chia partition hay shard ra hai kết quả. Tính theo `name()` hoặc mã riêng |

## Bài tập

### Bài 1: Sửa bitmask quyền lưu theo `ordinal()`

AI lưu quyền của người dùng vào một cột `BIGINT`: ghi bằng `mask |= 1L << p.ordinal()`, đọc lại bằng `values()[bit]`. Tìm lỗi, nói xem test nào phát hiện được nó, rồi sửa.

::::deep[Lời giải Bài 1]
Đây vẫn là lỗi lưu theo thứ tự hằng, vì vị trí bit lấy từ `ordinal()`. Chèn quyền `EXPORT` vào giữa enum thì mask đã lưu đổi nghĩa, người đang có quyền xoá đọc ra thành người được xuất file. Còn khi bản code cũ đọc mask do bản mới ghi, `values()[bit]` có thể ném `ArrayIndexOutOfBoundsException`.

Test: lấy một mask đã lưu từ trước làm dữ liệu mẫu, ví dụ `DELETE` là `4`, và kiểm nó luôn đọc ra đúng `DELETE`. Có người chèn hằng lên trước nó là test đỏ.

Sửa bằng cách cho mỗi hằng một số bit cố định, `READ(0), WRITE(1)`, kiểm trùng bit lúc nạp class, gặp bit lạ thì ném lỗi rõ ràng. Nếu cần tìm người dùng theo quyền bằng SQL thì tách ra bảng `role_permission`, vì `WHERE perms & 8 <> 0` không dùng được index thường.
::::

### Bài 2: Xử lý sự cố app cũ không đọc được `E_WALLET`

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
