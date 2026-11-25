---
title: "Enum ở production: EnumSet, EnumMap, singleton, lưu database và tiến hoá API"
description: "EnumSet và EnumMap bên trong là gì, enum singleton, lưu enum với JPA (ORDINAL, STRING hay mã ổn định), thêm giá trị enum vào API mà không làm hỏng client, serialization của enum, kèm bài tập phân quyền bằng EnumSet và bitmask."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [enumset, enummap, enum-singleton, jpa-enumerated, api-evolution]
---

> Cụm bài **Enum và nested class**: [1. Enum là một class](/posts/enum-va-nested-class) · **2. Enum ở production** · [3. Nested class và lambda](/posts/nested-class-va-lambda)

Trong một JVM, enum gần như không thể dùng sai; rắc rối đến khi giá trị enum rời JVM để xuống database, ra JSON, sang client khác. Bài này nói `EnumSet`/`EnumMap`, enum singleton, cách lưu enum với JPA và cách thêm hằng vào API mà không làm chết client. Nên đọc [phần 1](/posts/enum-va-nested-class) trước (enum là một class, `values`/`valueOf`/`ordinal`).

:::summary
- `EnumSet` là bit vector, `EnumMap` là mảng theo `ordinal`: nhanh hơn `HashSet`/`HashMap`.
- Enum một hằng là singleton tốt nhất: thread-safe, chống reflection, chống serialization.
- Bẫy số 1: `EnumType.ORDINAL` lưu vị trí, chèn hằng vào giữa là dữ liệu cũ lặng lẽ sai.
- `STRING` gắn tên hằng với DB; `AttributeConverter` + mã ổn định tách hẳn hai thứ.
- **Thêm** hằng vào response API có thể là breaking change: Jackson mặc định ném `InvalidFormatException`.
- Client là tolerant reader (`UNKNOWN` + `@JsonEnumDefaultValue`); server vẫn trả 400 cho giá trị lạ.
- Serialization chỉ ghi **tên** hằng; `hashCode()` của enum đổi giữa các lần chạy JVM.

**Hình dung:** tên và thứ tự hằng giống số nhà; khi bưu điện (DB, client) đã ghi địa chỉ thì đánh lại số nhà là thư gửi nhầm.
:::
**Sơ đồ tóm tắt:**

```mermaid
flowchart TD
  E[Enum] --> DB{Lưu DB thế nào?}
  DB -->|ORDINAL| O["Chèn hằng: dữ liệu sai"]
  DB -->|STRING| S["An toàn sắp xếp, gắn tên"]
  DB -->|AttributeConverter| AC["Mã ổn định, thêm code"]
  E --> API[API]
  API --> CL["Client: UNKNOWN + @JsonEnumDefaultValue"]
  API --> SV["Server: 400 cho giá trị lạ"]
  E --> COL["EnumSet / EnumMap: nhanh"]
  E --> SG["Một hằng: singleton"]
```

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

## 1. EnumSet và EnumMap

**Ý chính:** phần tử hay key là enum thì dùng `EnumSet`/`EnumMap`; bên trong chỉ là phép bit và truy cập mảng theo `ordinal`.

```java
enum Permission { READ, WRITE, DELETE, ADMIN }

Set<Permission> editor = EnumSet.of(Permission.READ, Permission.WRITE);
Set<Permission> others = EnumSet.complementOf(EnumSet.copyOf(editor));   // [DELETE, ADMIN]
Set<Permission> upToWrite = EnumSet.range(Permission.READ, Permission.WRITE);

Map<PaymentMethod, Long> totals = new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
```

| | `EnumSet` | `EnumMap` |
| --- | --- | --- |
| Bên trong | **bit vector**: mỗi hằng một bit ở vị trí `ordinal` | **mảng** đánh chỉ số bằng `ordinal` |
| Thao tác | `contains`/`add`/`remove` là phép bit; `containsAll`/`retainAll` là AND/OR giữa các `long` | không tính hash, không collision, không tạo `Entry` |
| Chung | Duyệt theo **thứ tự khai báo**; không nhận `null`; không thread-safe | |

::::deep[RegularEnumSet, JumboEnumSet và giới hạn]
- `EnumSet` là abstract class; factory method (`of`, `noneOf`, `allOf`) chọn implementation theo số hằng. Tối đa 64 hằng dùng `RegularEnumSet`, cả tập nằm trong **một** `long`; lớn hơn dùng `JumboEnumSet`, một mảng `long[]`. Hợp/giao là một phép OR/AND.
- Thêm `null` ném `NullPointerException`. Cần thread-safe thì bọc `Collections.synchronizedMap` hoặc dùng `ConcurrentHashMap`.
- `EnumSet` thay hoàn toàn kiểu "bit flags" của C (`int flags = READ | WRITE`): cùng hiệu năng nhưng có kiểu, in ra đọc được.
::::

## 2. Enum singleton

**Ý chính:** enum một hằng là singleton Effective Java khuyên dùng, vì JVM lo hộ khởi tạo, reflection và serialization.

```java
public enum IdGenerator {
    INSTANCE;

    private final AtomicLong sequence = new AtomicLong();

    public long next() { return sequence.incrementAndGet(); }
}

long id = IdGenerator.INSTANCE.next();
```

| So với singleton tự viết (`private static final` + constructor `private`) | Enum | Class thường |
| --- | --- | --- |
| Khởi tạo thread-safe | JVM khởi tạo class đúng một lần | Cần double-checked locking |
| Reflection | `Constructor.newInstance` ném `IllegalArgumentException: Cannot reflectively create enum objects` | `setAccessible(true)` tạo được instance thứ hai |
| Serialization | Luôn trả **đúng** instance đang có | Phải tự viết `readResolve()` |

Nhược: không lazy riêng, không kế thừa class khác, khó thay trong test. Trong Spring, singleton là **bean scope singleton** (xem [IoC và DI](/posts/ioc-va-dependency-injection)); enum singleton hợp với tiện ích không có dependency.

## 3. Enum ở biên hệ thống: database, API, serialization

**Ý chính:** khi rời JVM, tên và thứ tự hằng thành **hợp đồng** với dữ liệu cũ và client; đổi phải qua migration hoặc quy trình tiến hoá API.

### 3.1. JPA: `ORDINAL`, `STRING` hay mã ổn định

**Ý chính:** đừng dùng `ORDINAL` (mặc định của `@Enumerated`); dùng `STRING`, hoặc `AttributeConverter` với mã riêng. Bổ sung lý do cho bài [ORM và JPA](/posts/orm-va-jpa).

:::pitfall[`EnumType.ORDINAL` lưu vị trí khai báo, nên sắp xếp lại enum là làm hỏng dữ liệu cũ]{level=mid}
Cột chứa `0, 1, 2...`. Chèn `PAID` vào giữa `PENDING` và `SHIPPED` thì mọi bản ghi `SHIPPED` cũ (lưu `1`) đọc ra `PAID`, không exception. Xoá hằng còn tệ hơn: mọi số phía sau lệch; không có backup thì không đảo ngược được. Luôn dùng `@Enumerated(EnumType.STRING)` hoặc converter với mã riêng.
:::

`STRING` gắn tên hằng với dữ liệu: đổi `E_WALLET` thành `WALLET` là phải migrate, kèm mọi service đọc chung bảng. Muốn tách hẳn thì cho enum một **mã ổn định** và dùng `AttributeConverter` (lớp JPA dịch giá trị Java sang cột và ngược lại):

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");

    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }

    private static final Map<String, PaymentMethod> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m));

    public static PaymentMethod fromCode(String code) {
        PaymentMethod m = BY_CODE.get(code);
        if (m == null) throw new IllegalArgumentException("Unknown payment method code: " + code);
        return m;
    }
}

@Converter(autoApply = true)
public class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    @Override
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }

    @Override
    public PaymentMethod convertToEntityAttribute(String code) {
        return code == null ? null : PaymentMethod.fromCode(code);
    }
}
```

| Cách | Được | Giá |
| --- | --- | --- |
| `STRING` | Không cần code thêm, đọc được trong SQL | Đổi tên hằng là migration, cột tốn chỗ hơn |
| Converter + mã riêng | Tên đổi tự do, mã ngắn, khớp được mã hệ thống cũ | Thêm code, mã phải duy nhất, đọc SQL thô cần bảng mã |
| `ORDINAL` | Vài byte | Rủi ro hỏng dữ liệu, gần như không bao giờ đúng |

Thêm hằng mới thì **migration DB đi trước** bản deploy ghi hằng đó; DB tự giữ tập giá trị hợp lệ bằng CHECK constraint.

::::deep[Hibernate 6 tự sinh CHECK constraint, và ví dụ schema address component]
Trùng mã: `toUnmodifiableMap` ném lỗi ngay khi khởi động. JPQL so sánh với hằng vẫn chạy với converter.

Khi để Hibernate 6 tự sinh schema, cột enum thường kèm CHECK constraint liệt kê các giá trị (hoặc kiểu `ENUM` native trên MySQL). Thêm hằng mới vào Java mà chưa chạy migration sửa constraint thì INSERT lỗi. Ở production, schema nên quản lý bằng Flyway/Liquibase, và migration này phải đi **trước** bản deploy dùng hằng mới.

Schema của một address component là một ví dụ DB tự giữ tập giá trị: `capture_method`, `verify_status`, `channel` là cột `text` lưu tên hằng, và hai cột đầu có `CHECK (... IN (...))`. Giá trị lạ bị từ chối ngay khi insert, kể cả khi ghi từ script SQL không đi qua code Java. Thêm một giá trị enum lúc đó là thêm một migration sửa CHECK.
::::

### 3.2. Enum trong API và việc tiến hoá

**Ý chính:** đổi tên hay xoá hằng là breaking change rõ ràng; **thêm** hằng cũng có thể làm client cũ chết.

Client Java dùng Jackson mặc định gặp chuỗi enum lạ thì ném `InvalidFormatException`, cả response hỏng. Switch exhaustive (Kotlin `when`, TypeScript union, Java generate từ OpenAPI) hỏng logic hoặc ném lỗi.

| Bên | Làm gì |
| --- | --- |
| Server | Ghi rõ enum có thể thêm giá trị; chỉ thêm và deprecate; bật giá trị mới sau khi client đã nâng cấp |
| Client (tolerant reader) | Hằng `UNKNOWN` + `@JsonEnumDefaultValue`, bật `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE` |
| Request đầu vào | **Từ chối** giá trị lạ bằng 400, đừng lặng lẽ map sang `UNKNOWN` |

Version API: xem [thiết kế REST API](/posts/thiet-ke-rest-api-spring-boot).

### 3.3. Serialization của enum

**Ý chính:** Java serialization và Jackson chỉ ghi **tên** hằng (`name()`); đổi tên hay xoá hằng là dữ liệu cũ không đọc lại được.

| | Ghi gì | Lưu ý |
| --- | --- | --- |
| Java serialization | Tên; đọc bằng `Enum.valueOf`, ra đúng instance | Field **không** được ghi; hằng mất thì `InvalidObjectException` |
| Jackson | `name()`, không phải `toString()` (trừ khi bật `WRITE_ENUMS_USING_TO_STRING`) | Mã riêng: `@JsonValue` + `@JsonCreator` |
| `hashCode()` | Identity hash, **khác nhau giữa các lần chạy JVM** | Đừng dùng chia partition/shard; dùng `name().hashCode()` hoặc mã riêng |

::::deep[Java serialization bỏ qua những gì của enum]
- Field của hằng enum không được serialize. Nếu (dù không nên) enum có field mutable, giá trị sau khi deserialize là giá trị hiện tại trong JVM nhận, không phải giá trị lúc ghi.
- `serialVersionUID` khai báo trong enum bị bỏ qua (luôn là `0L`); các method `readObject`, `writeObject`, `readResolve` tự viết cũng bị bỏ qua.

:::til[Deserialize enum chỉ dựa vào tên, không mang theo field]{level=mid}
Java serialization ghi hằng enum bằng tên và đọc lại bằng `Enum.valueOf`, nên luôn ra **đúng instance** đang có (`deserialized == Singleton.INSTANCE` là `true`). Field không được ghi: ghi ra lúc field là 42, sửa thành 7, đọc lại thấy 7. Đó là lý do enum singleton chống được serialization, và cũng là lý do `serialVersionUID` hay `readResolve` trong enum chẳng có tác dụng gì.
:::
::::
## Bài tập

### 1. Phương thức thanh toán với mã ổn định cho DB và báo cáo

**Đề:** enum phương thức thanh toán phải lưu xuống DB bằng mã một ký tự cố định (để đổi tên hằng trong code không ảnh hưởng dữ liệu), báo lỗi rõ ràng khi gặp mã lạ, và tính tổng tiền theo từng phương thức từ danh sách giao dịch.

::::deep[Lời giải Bài 1: mã ổn định và tổng bằng EnumMap]
Enum `PaymentMethod` và `PaymentMethodConverter` ở mục 3.1. Tổng theo phương thức dùng `EnumMap`:

```java
record Txn(PaymentMethod method, long amount) {}

static Map<PaymentMethod, Long> totals(List<Txn> txns) {
    return txns.stream().collect(Collectors.groupingBy(
            Txn::method,
            () -> new EnumMap<>(PaymentMethod.class),
            Collectors.summingLong(Txn::amount)));
}
// {CARD=150, BANK_TRANSFER=10}  (luôn theo thứ tự khai báo)
```

`toUnmodifiableMap` khi dựng `BY_CODE` ném `IllegalStateException` nếu hai hằng trùng mã, nên lỗi khai báo lộ ra ngay lúc enum load. Thêm một unit test duyệt `values()` và kiểm tra `fromCode(m.code()) == m` để khoá hợp đồng này.
::::

### 2. Phân quyền bằng `EnumSet` và lưu xuống DB dạng bitmask

**Đề:** hệ thống có các quyền (đọc, ghi, xoá, xuất file, quản trị) và các vai trò, mỗi vai trò là một tập quyền. Viết hàm kiểm tra một người dùng (có thể có nhiều vai trò) có một quyền nào đó không, và lưu tập quyền hiệu lực của họ xuống một cột số nguyên `BIGINT`, đọc lại được.

::::deep[Lời giải Bài 2: EnumSet, bit cố định và giới hạn của bitmask]
```java
import java.util.*;

public class Perms {
    enum Permission {
        READ(0), WRITE(1), DELETE(2), EXPORT(3), ADMIN(4);

        private final int bit;                 // vị trí bit cố định, không dùng ordinal()
        Permission(int bit) { this.bit = bit; }

        private static final Map<Integer, Permission> BY_BIT = new HashMap<>();
        static {
            for (Permission p : values()) {
                if (BY_BIT.put(p.bit, p) != null) throw new IllegalStateException("duplicate bit " + p.bit);
            }
        }

        static long toMask(Set<Permission> perms) {
            long mask = 0;
            for (Permission p : perms) mask |= 1L << p.bit;
            return mask;
        }

        static EnumSet<Permission> fromMask(long mask) {
            EnumSet<Permission> result = EnumSet.noneOf(Permission.class);
            for (int bit = 0; bit < Long.SIZE; bit++) {
                if ((mask & (1L << bit)) == 0) continue;
                Permission p = BY_BIT.get(bit);
                if (p == null) throw new IllegalArgumentException("unknown permission bit " + bit);
                result.add(p);
            }
            return result;
        }
    }

    enum Role {
        VIEWER(EnumSet.of(Permission.READ)),
        EDITOR(EnumSet.of(Permission.READ, Permission.WRITE, Permission.EXPORT)),
        ADMIN(EnumSet.allOf(Permission.class));

        private final Set<Permission> permissions;
        Role(EnumSet<Permission> permissions) { this.permissions = Collections.unmodifiableSet(permissions); }
        Set<Permission> permissions() { return permissions; }
    }

    static boolean can(Set<Role> roles, Permission needed) {
        return roles.stream().anyMatch(r -> r.permissions().contains(needed));
    }

    public static void main(String[] args) {
        Set<Role> user = EnumSet.of(Role.VIEWER, Role.EDITOR);
        System.out.println(can(user, Permission.EXPORT));   // true
        System.out.println(can(user, Permission.DELETE));   // false

        EnumSet<Permission> effective = EnumSet.noneOf(Permission.class);
        user.forEach(r -> effective.addAll(r.permissions()));
        long mask = Permission.toMask(effective);
        System.out.println(effective + " -> " + mask);     // [READ, WRITE, EXPORT] -> 11
        System.out.println(Permission.fromMask(mask));      // [READ, WRITE, EXPORT]
        try {
            Permission.fromMask(1L << 9);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());             // unknown permission bit 9
        }
    }
}
```

- Mỗi vai trò giữ một `EnumSet` bọc `Collections.unmodifiableSet`, vì hằng enum là singleton dùng chung toàn JVM; để set sửa được là tạo global mutable state.
- Bitmask dùng field `bit` khai báo tường minh, **không** dùng `ordinal()`. Đây đúng là bẫy của `EnumType.ORDINAL`: chèn quyền mới vào giữa enum sẽ đổi nghĩa mọi mask đã lưu.
- Khối `static` kiểm tra trùng bit ngay khi enum load; `fromMask` gặp bit lạ (do bản code mới hơn ghi) thì ném lỗi rõ ràng thay vì lặng lẽ bỏ qua.

Góc nhìn senior: bitmask gọn nhưng khó query bằng SQL (`WHERE perms & 8 <> 0` không dùng được index), khó đọc khi debug, và giới hạn 64 quyền với `long`. Cần lọc người dùng theo quyền thì dùng bảng nối `role_permission`. Trong Spring Security, quyền thường là chuỗi `GrantedAuthority`; enum chỉ là nguồn sinh ra các chuỗi đó.
::::


## Ghi nhớ

- [ ] `EnumSet` = bit vector, `EnumMap` = mảng theo `ordinal`; không `null`, không thread-safe.
- [ ] Enum một hằng: singleton chống reflection, serialization; trong Spring dùng bean.
- [ ] Không bao giờ `ORDINAL`; chọn `STRING` hoặc converter + mã ổn định.
- [ ] Migration DB và CHECK constraint đi trước bản deploy ghi hằng mới.
- [ ] Thêm hằng vào response có thể làm client chết; client đọc dễ dãi, request lạ trả 400.
- [ ] Serialization chỉ ghi tên; không lưu `hashCode()` của enum.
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
