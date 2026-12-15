---
title: "Enum ở production: EnumSet, EnumMap, singleton, lưu database và tiến hoá API"
description: "EnumSet và EnumMap bên trong là gì, enum singleton, lưu enum với JPA (ORDINAL, STRING hay mã ổn định), thêm giá trị enum vào API mà không làm hỏng client, serialization của enum, kèm bài tập phân quyền bằng EnumSet và bitmask."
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
```mermaid
flowchart TD
  E["Enum"] --> DB{"Lưu DB thế nào?"}
  DB -->|"ORDINAL"| O["Chèn hằng: dữ liệu cũ sai"]
  DB -->|"STRING"| S["An toàn khi sắp xếp, gắn tên"]
  DB -->|"Converter + mã"| AC["Tên đổi tự do"]
  E --> API["API"] --> CL["Client: UNKNOWN + default"]
  API --> SV["Server: 400 cho giá trị lạ"]
```

- `EnumSet` là bit vector, `EnumMap` là mảng theo `ordinal`: nhanh hơn `HashSet`, `HashMap`.
- Enum một hằng là singleton tốt nhất: thread-safe, chống reflection và serialization.
- `EnumType.ORDINAL` lưu vị trí; chèn hằng vào giữa là dữ liệu cũ lặng lẽ sai.
- **Thêm** hằng vào response API có thể là breaking change: Jackson mặc định ném lỗi với giá trị lạ.
- Serialization chỉ ghi **tên** hằng; `hashCode()` của enum đổi giữa các lần chạy JVM.

**Đọc tiếp nếu:** enum của bạn sắp xuống database, ra JSON, hay sang một client không deploy cùng lúc.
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

## 1. Vấn đề

Đội thêm `PAID` vào giữa `PENDING` và `SHIPPED`. Cột dùng `@Enumerated` mặc định (`ORDINAL`), nên **18.000 đơn** `SHIPPED` cũ (lưu `1`) đọc ra `PAID`, không một exception nào. Cùng tuần, app mobile bản cũ chết khi server trả `"E_WALLET"` mới.

## 2. Ý chính

Trong một JVM, enum gần như không dùng sai được. Khi rời JVM, **tên và thứ tự hằng thành hợp đồng** với dữ liệu cũ và client. Đổi phải qua migration hoặc quy trình tiến hoá API.

| Cách lưu | Được | Giá |
| --- | --- | --- |
| `ORDINAL` (mặc định) | vài byte | chèn hoặc xoá hằng là hỏng dữ liệu |
| `STRING` | không cần code thêm, đọc được trong SQL | đổi tên hằng là migration |
| `AttributeConverter` + mã riêng | tên đổi tự do, mã ngắn | thêm code, mã phải duy nhất |

Thêm hằng mới thì **migration DB đi trước** bản deploy ghi hằng đó. Hibernate 6 và Flyway hay kèm CHECK constraint liệt kê giá trị; thiếu migration là INSERT lỗi.

### 2.1 Thêm hằng vào API thì sao?

Client Jackson mặc định gặp chuỗi enum lạ thì ném `InvalidFormatException`, cả response hỏng. Switch exhaustive (Kotlin `when`, TypeScript union) cũng vỡ.

| Bên | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Client: hằng `UNKNOWN` + `@JsonEnumDefaultValue` | đọc response, server có thể thêm giá trị | đọc request đầu vào |
| Server: trả 400 cho giá trị lạ | request đầu vào | lặng lẽ map sang `UNKNOWN` |
| `EnumSet` / `EnumMap` | phần tử hay key là enum | cần thread-safe hoặc `null` |
| Enum singleton (`INSTANCE`) | tiện ích không có dependency | trong Spring: dùng bean scope singleton |

`hashCode()` của enum là identity hash: đừng dùng để chia partition hay shard, dùng `name()` hoặc mã riêng.

## 3. Trong Java

Mã ổn định một ký tự, tách tên hằng khỏi dữ liệu.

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

Ngôn ngữ khác: TypeScript và Go không có enum mạnh như Java; lưu chuỗi và kiểm giá trị ở biên.

## 4. Làm việc với AI

**Giao cho AI:** converter, test duyệt `values()` kiểm `fromCode(m.code()) == m`, migration sửa CHECK constraint.

**Tự kiểm trong code AI viết:**

- [ ] Không có `@Enumerated` trống hay `EnumType.ORDINAL`; không lưu `ordinal()` ở đâu cả.
- [ ] Hằng mới có migration DB merge trước bản ghi hằng đó.
- [ ] Client đọc response có `UNKNOWN` và bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`.
- [ ] Request đầu vào với giá trị lạ trả 400.
- [ ] Không dùng `hashCode()` của enum cho partition, cache key ngoài JVM.

## 5. Bài tập

### Bài 1: Duyệt bitmask "gọn và nhanh"

AI lưu quyền người dùng vào cột `BIGINT`: `mask |= 1L << p.ordinal()`, đọc lại bằng `values()[bit]`. Tìm lỗi, nêu test chứng minh, sửa.

::::deep[Lời giải Bài 1]
Đây là bẫy `ORDINAL` dưới dạng khác: chèn quyền `EXPORT` vào giữa enum là đổi nghĩa mọi mask đã lưu. Bit lạ do bản code mới ghi làm `values()[bit]` ném `ArrayIndexOutOfBoundsException` hoặc ra sai quyền.

Test: lưu mask, chèn một hằng vào giữa enum, đọc lại, so tập quyền: khác nhau.

Sửa: mỗi hằng khai báo `bit` cố định (`READ(0), WRITE(1)`...), khối `static` kiểm trùng bit, `fromMask` gặp bit lạ thì ném lỗi rõ ràng. Cần lọc người dùng theo quyền bằng SQL thì dùng bảng nối `role_permission`: `WHERE perms & 8 <> 0` không dùng được index.
::::

### Bài 2: Đọc sự cố

Server thêm `E_WALLET` vào `paymentMethod` lúc 10:00. Từ 10:02, crash rate app Android bản 3.4 lên 12%; log: `InvalidFormatException: Cannot deserialize value of type PaymentMethod from String "E_WALLET"`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** thêm hằng vào response là breaking change với client đọc chặt.
- **15 phút:** tắt giá trị mới bằng feature flag (ẩn đơn ví, hoặc server map sang giá trị client cũ đọc được), không cần rollback cả bản deploy.
- **Sửa gốc:** client thêm `UNKNOWN` + `@JsonEnumDefaultValue`; tài liệu API ghi rõ enum có thể thêm giá trị; server chỉ bật giá trị mới khi tỉ lệ client đã nâng cấp đủ cao.
::::

## Tóm tắt

- `EnumSet`, `EnumMap` thay `HashSet`, `HashMap` khi key là enum.
- Không bao giờ `ORDINAL`; dùng `STRING` hoặc converter + mã ổn định.
- Migration DB đi trước bản deploy ghi hằng mới.
- Thêm hằng vào response có thể làm client chết; client đọc dễ dãi, request lạ trả 400.
- Serialization chỉ ghi tên; không dùng `hashCode()` của enum ngoài JVM.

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
