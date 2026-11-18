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

Bên trong một JVM, enum gần như không thể dùng sai. Rắc rối đến khi cần hiệu năng với tập hợp enum, khi cần một singleton thật sự, và nhất là khi giá trị enum rời khỏi JVM: xuống database, ra JSON, sang client khác. Một enum lưu sai cách có thể làm sai toàn bộ dữ liệu cũ chỉ vì ai đó chèn thêm một hằng vào giữa; một hằng mới trong response API có thể làm client cũ chết khi deserialize.

Phần này nói về `EnumSet`/`EnumMap`, enum singleton, cách lưu enum với JPA và cách tiến hoá enum trong API mà không làm hỏng dữ liệu hay client cũ. Nên đọc [phần 1](/posts/enum-va-nested-class) trước (enum là một class, `values`/`valueOf`/`ordinal`).

## 1. EnumSet và EnumMap

Khi key là enum, đừng dùng `HashSet`/`HashMap`. JDK có hai cấu trúc chuyên dụng, nhanh và gọn hơn nhiều:

```java
enum Permission { READ, WRITE, DELETE, ADMIN }

Set<Permission> editor = EnumSet.of(Permission.READ, Permission.WRITE);
Set<Permission> others = EnumSet.complementOf(EnumSet.copyOf(editor));   // [DELETE, ADMIN]
Set<Permission> upToWrite = EnumSet.range(Permission.READ, Permission.WRITE);

Map<PaymentMethod, Long> totals = new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
```

- `EnumSet` là một **bit vector**: mỗi hằng là một bit ở vị trí `ordinal`. `contains`, `add`, `remove` là phép toán bit; `containsAll`, `retainAll` trên hai `EnumSet` là AND/OR giữa các `long`.
- `EnumMap` là một **mảng** đánh chỉ số bằng `ordinal`: không tính hash, không có collision, không tạo `Entry` object cho mỗi phần tử.
- Cả hai duyệt theo **thứ tự khai báo** của enum, ổn định và dễ đoán (khác với `HashMap`).
- Cả hai không nhận `null` làm phần tử hay key (`NullPointerException`). Cả hai không thread-safe; cần thì bọc bằng `Collections.synchronizedMap` hoặc dùng `ConcurrentHashMap`.

`EnumSet` thay thế hoàn toàn kiểu "bit flags" (`int flags = READ | WRITE`) của C: cùng hiệu năng nhưng có kiểu, in ra đọc được.

:::til[`EnumSet` có hai bản cài đặt, chọn tự động theo số hằng]{level=mid}
`EnumSet` là abstract class; các factory method (`of`, `noneOf`, `allOf`) chọn implementation theo số hằng của enum. Enum có tối đa 64 hằng dùng `RegularEnumSet`, lưu toàn bộ tập trong **một** `long`. Enum lớn hơn dùng `JumboEnumSet`, một mảng `long[]`. Vì vậy một `EnumSet` quyền hạn hay ngày trong tuần thực chất chỉ là một con số 64 bit, và phép hợp/giao giữa hai tập là một phép OR/AND.
:::

## 2. Enum singleton

Một enum có đúng một hằng là cách viết singleton mà Effective Java khuyên dùng:

```java
public enum IdGenerator {
    INSTANCE;

    private final AtomicLong sequence = new AtomicLong();

    public long next() { return sequence.incrementAndGet(); }
}

long id = IdGenerator.INSTANCE.next();
```

Lý do nó tốt hơn singleton tự viết (`private static final` + constructor `private`):

- **Thread-safe khi khởi tạo** miễn phí: JVM đảm bảo class được khởi tạo đúng một lần, kể cả nhiều thread cùng truy cập. Không cần double-checked locking.
- **Chống reflection**: `Constructor.newInstance` trên enum ném `IllegalArgumentException: Cannot reflectively create enum objects`. Với class thường, `setAccessible(true)` là tạo được instance thứ hai.
- **Chống serialization**: deserialize một hằng enum luôn trả về **đúng** instance đang có trong JVM. Singleton thường phải tự viết `readResolve()` mới đạt được điều này.

Nhược điểm: không lazy được theo nghĩa riêng (khởi tạo khi enum được load lần đầu, thường là đủ), không kế thừa class khác được, và như mọi singleton tĩnh, khó thay thế trong test. Trong ứng dụng Spring, singleton thường là **bean scope singleton** do container quản lý (xem [IoC và DI](/posts/ioc-va-dependency-injection)); enum singleton hợp với tiện ích không có dependency và code ngoài container.

## 3. Enum ở biên hệ thống: database, API, serialization

Bên trong một JVM, enum rất an toàn. Rắc rối bắt đầu khi giá trị enum **rời khỏi** JVM: xuống DB, ra JSON, sang service khác. Khi đó, tên và thứ tự hằng trở thành một phần của **hợp đồng** với dữ liệu cũ và với client.

### 3.1. JPA: `ORDINAL`, `STRING` hay mã ổn định

`@Enumerated` mặc định là `EnumType.ORDINAL`, tức lưu số thứ tự. Bài [ORM và JPA](/posts/orm-va-jpa) đã nhắc phải dùng `STRING`; ở đây là lý do chi tiết.

:::pitfall[`EnumType.ORDINAL` lưu vị trí khai báo, nên sắp xếp lại enum là làm hỏng dữ liệu cũ]{level=mid}
Với `ORDINAL`, cột chứa `0, 1, 2...`. Chèn `PAID` vào giữa `PENDING` và `SHIPPED` khiến mọi bản ghi `SHIPPED` cũ (đang lưu `1`) bây giờ đọc ra là `PAID`. Không có exception nào, dữ liệu chỉ lặng lẽ sai, và thường bị phát hiện khi khách hàng phàn nàn. Xoá một hằng còn tệ hơn: các số phía sau đều lệch. Đây là lỗi không đảo ngược được nếu không có backup. Luôn dùng `@Enumerated(EnumType.STRING)` hoặc một `AttributeConverter` với mã riêng; cân nhắc thêm CHECK constraint ở DB để giá trị lạ bị chặn ngay.
:::

`STRING` an toàn với việc sắp xếp lại, nhưng lại gắn tên hằng Java với dữ liệu: đổi tên `E_WALLET` thành `WALLET` để code đẹp hơn là phải migrate dữ liệu, và mọi service khác đọc chung bảng đó cũng phải đổi theo. Cách tách hẳn hai thứ là cho enum một **mã ổn định** và dùng converter:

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

Lưu ý: khi để Hibernate 6 tự sinh schema, cột enum thường đi kèm CHECK constraint liệt kê các giá trị (hoặc kiểu `ENUM` native trên MySQL). Thêm hằng mới vào Java mà chưa chạy migration sửa constraint thì INSERT sẽ lỗi. Ở production, schema nên được quản lý bằng Flyway/Liquibase và migration này phải đi **trước** bản deploy dùng hằng mới.

:::tradeoff[`EnumType.STRING` hay `AttributeConverter` với mã ổn định]{level=senior}
- **`STRING`**: không cần code thêm, dữ liệu đọc được ngay trong SQL. Cái giá: tên hằng Java trở thành hợp đồng với DB; đổi tên là migration, và cột tốn chỗ hơn một mã ngắn.
- **Converter + mã riêng**: tên trong code đổi thoải mái, mã DB ổn định và ngắn, có thể khớp với mã của hệ thống cũ. Cái giá: thêm code, phải đảm bảo mã duy nhất (map dựng bằng `toUnmodifiableMap` sẽ ném lỗi ngay khi khởi động nếu trùng), và query JPQL so sánh với hằng vẫn chạy nhưng ai đọc SQL thô phải biết bảng mã.
- `ORDINAL` gần như không bao giờ là lựa chọn đúng; tiết kiệm vài byte không đáng với rủi ro hỏng dữ liệu.
:::

Phía database cũng nên tự giữ tập giá trị hợp lệ chứ không chỉ trông vào enum Java. Schema của address component trong bài [Tài liệu kiến trúc phần 2: ADR và ví dụ address component](/posts/adr-va-quality-requirement) là một ví dụ: `capture_method`, `verify_status`, `channel` là cột `text` lưu tên hằng, và hai cột đầu có `CHECK (... IN (...))` nên một giá trị lạ bị từ chối ngay khi insert, kể cả khi ghi từ script SQL không đi qua code Java. Thêm một giá trị enum lúc đó là thêm một migration sửa CHECK.

### 3.2. Enum trong API và việc tiến hoá

Đổi tên hay xoá một hằng trong enum được public qua REST API là breaking change rõ ràng. Điều ít người nghĩ tới: **thêm** một hằng cũng có thể là breaking change với client.

:::pitfall[Thêm một giá trị enum vào response API có thể làm client cũ chết]{level=senior}
Client Java dùng Jackson với cấu hình mặc định gặp một chuỗi enum không biết sẽ ném `InvalidFormatException`, cả response không parse được. Client có switch exhaustive trên enum đó (Kotlin `when`, TypeScript union, Java sau khi generate code từ OpenAPI) sẽ hỏng logic hoặc ném lỗi. Cách làm:
- Phía server: ghi rõ trong tài liệu API rằng enum có thể có thêm giá trị; không bao giờ đổi tên hay xoá, chỉ deprecate; khi cần, bật giá trị mới sau khi client đã nâng cấp.
- Phía client (tolerant reader): thêm hằng `UNKNOWN` đánh dấu `@JsonEnumDefaultValue` và bật `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, rồi xử lý `UNKNOWN` một cách an toàn.
- Với request đầu vào, ngược lại, nên **từ chối** giá trị lạ bằng 400 thay vì lặng lẽ map sang `UNKNOWN`.
:::

Xem thêm phần thiết kế và version API ở [thiết kế REST API](/posts/thiet-ke-rest-api-spring-boot).

### 3.3. Serialization của enum

**Java serialization** đối xử với enum đặc biệt: chỉ ghi **tên** hằng. Khi đọc lại, JVM gọi `Enum.valueOf` để lấy instance đang có. Hệ quả:

- Field của hằng enum **không** được serialize. Nếu (dù không nên) enum có field mutable, giá trị sau khi deserialize là giá trị hiện tại trong JVM nhận, không phải giá trị lúc ghi.
- `serialVersionUID` khai báo trong enum bị bỏ qua (luôn là `0L`); các method `readObject`, `writeObject`, `readResolve` tự viết cũng bị bỏ qua.
- Đổi tên hoặc xoá hằng làm dữ liệu đã serialize trước đó không đọc lại được (`InvalidObjectException`).

**Jackson** mặc định cũng ghi `name()` (không phải `toString()`, trừ khi bật `WRITE_ENUMS_USING_TO_STRING`). Muốn JSON dùng mã riêng, đặt `@JsonValue` trên method trả về mã, và một static factory có `@JsonCreator` để đọc lại.

:::til[Deserialize enum chỉ dựa vào tên, không mang theo field]{level=mid}
Java serialization ghi một hằng enum chỉ bằng tên của nó và đọc lại bằng `Enum.valueOf`, nên kết quả luôn là **đúng instance** đang có trong JVM (`deserialized == Singleton.INSTANCE` là `true`). Field của enum không được ghi: ghi ra lúc field là 42, sửa thành 7, đọc lại sẽ thấy 7. Đây chính là lý do enum là singleton chống được serialization, và cũng là lý do `serialVersionUID` hay `readResolve` trong enum chẳng có tác dụng gì.
:::

Một chi tiết nhỏ: `hashCode()` của enum là identity hash, **khác nhau giữa các lần chạy JVM**. Đừng dùng nó để chia partition, tính shard hay lưu xuống đâu đó; dùng `name().hashCode()` hoặc một mã riêng nếu cần giá trị ổn định.

## Bài tập

### 1. Phương thức thanh toán với mã ổn định cho DB và báo cáo

**Đề:** enum phương thức thanh toán phải lưu xuống DB bằng mã một ký tự cố định (để đổi tên hằng trong code không ảnh hưởng dữ liệu), báo lỗi rõ ràng khi gặp mã lạ, và tính tổng tiền theo từng phương thức từ danh sách giao dịch.

**Lời giải:** enum `PaymentMethod` và `PaymentMethodConverter` ở mục 3.1. Tổng theo phương thức dùng `EnumMap`:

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

`toUnmodifiableMap` khi dựng `BY_CODE` ném `IllegalStateException` nếu hai hằng trùng mã, nên lỗi khai báo bị phát hiện ngay lúc enum được load. Thêm một unit test duyệt `values()` và kiểm tra `fromCode(m.code()) == m` để khoá hợp đồng này.

### 2. Phân quyền bằng `EnumSet` và lưu xuống DB dạng bitmask

**Đề:** hệ thống có các quyền (đọc, ghi, xoá, xuất file, quản trị) và các vai trò, mỗi vai trò là một tập quyền. Viết hàm kiểm tra một người dùng (có thể có nhiều vai trò) có một quyền nào đó không, và lưu tập quyền hiệu lực của họ xuống một cột số nguyên `BIGINT`, đọc lại được.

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

Giải thích:

- Mỗi vai trò giữ một `EnumSet` bọc bằng `Collections.unmodifiableSet`, vì hằng enum là singleton dùng chung toàn JVM; để set sửa được là tạo global mutable state.
- Bitmask dùng field `bit` khai báo tường minh, **không** dùng `ordinal()`. Đây đúng là bẫy của `EnumType.ORDINAL`: chèn một quyền mới vào giữa enum sẽ đổi nghĩa mọi mask đã lưu.
- Khối `static` kiểm tra trùng bit ngay khi enum được load; `fromMask` gặp bit lạ (dữ liệu do một bản code mới hơn ghi) thì ném lỗi rõ ràng thay vì lặng lẽ bỏ qua.

Một senior sẽ cân nhắc: bitmask gọn nhưng khó query bằng SQL (`WHERE perms & 8 <> 0` không dùng được index) và khó đọc khi debug, lại giới hạn 64 quyền với `long`. Cần lọc người dùng theo quyền thì dùng bảng nối `role_permission`. Trong Spring Security, quyền thường là chuỗi `GrantedAuthority`; enum chỉ là nguồn sinh ra các chuỗi đó.

## Câu hỏi phỏng vấn

### Mid

:::interview[Vì sao `EnumMap` và `EnumSet` nhanh hơn `HashMap`/`HashSet` khi key là enum?]{level=mid}
`EnumSet` là bit vector: enum tối đa 64 hằng dùng một `long`, mỗi hằng một bit theo ordinal, nên thêm/kiểm tra/hợp/giao là phép toán bit. `EnumMap` là một mảng đánh chỉ số bằng ordinal: không tính hash, không collision, không tạo `Entry` cho mỗi phần tử. Cả hai còn duyệt theo thứ tự khai báo. Đổi lại chúng không nhận `null` và không thread-safe.
:::

:::interview[Bạn lưu một `EnumSet` xuống database dạng bitmask. Cần chú ý những gì?]{level=mid}
Mỗi hằng phải có một vị trí bit cố định khai báo tường minh, không dùng `ordinal()`, nếu không chèn hay sắp xếp lại hằng sẽ đổi nghĩa mọi mask đã lưu. Kiểm tra trùng bit khi enum load, và khi đọc gặp bit lạ thì báo lỗi hoặc log rõ ràng (có thể do bản code mới hơn ghi). `long` chỉ chứa được 64 quyền. Bitmask khó query (`perms & 8 <> 0` không dùng index) và khó đọc khi debug; nếu cần lọc theo quyền thì bảng nối hoặc cột mảng chuỗi thường tốt hơn.
:::

:::interview[Jackson serialize enum thế nào? Muốn JSON dùng mã riêng thay vì tên hằng thì làm sao?]{level=mid}
Mặc định Jackson ghi `name()` và đọc lại bằng tên chính xác; gặp giá trị lạ thì ném `InvalidFormatException`. Có thể bật `WRITE_ENUMS_USING_TO_STRING`/`READ_ENUMS_USING_TO_STRING` để dùng `toString()`. Muốn mã riêng ổn định: đặt `@JsonValue` trên method trả về mã, và một static factory có `@JsonCreator` để đọc lại từ mã. Với client cần chịu được giá trị mới, thêm hằng `UNKNOWN` có `@JsonEnumDefaultValue` và bật `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`.
:::

### Senior

:::interview[Bạn lưu enum xuống database thế nào, và tiến hoá enum đó ra sao khi hệ thống đã có dữ liệu?]{level=senior}
Không dùng `EnumType.ORDINAL`: chèn hay xoá hằng làm lệch số thứ tự, dữ liệu cũ đọc sai mà không có lỗi. `EnumType.STRING` an toàn với việc sắp xếp lại nhưng gắn tên hằng Java với dữ liệu. Khi cần tách hẳn, cho enum một mã ổn định và dùng `AttributeConverter`. Tiến hoá: thêm hằng thì chạy migration (sửa CHECK constraint hoặc kiểu ENUM của DB) trước khi deploy code ghi giá trị mới, và đảm bảo bản code cũ đang chạy song song (rolling deploy) không chết khi đọc giá trị mới. Đổi tên thì làm theo kiểu expand/contract: thêm giá trị mới, migrate dữ liệu, rồi mới bỏ giá trị cũ. Không bao giờ xoá một hằng khi còn dữ liệu dùng nó.
:::

:::interview[Vì sao enum được coi là cách tốt nhất để viết singleton? Nó có nhược điểm gì?]{level=senior}
JVM đảm bảo hằng enum được tạo đúng một lần khi class khởi tạo, nên thread-safe mà không cần lock. Reflection không tạo thêm được instance. Deserialize luôn trả về đúng instance hiện có vì enum chỉ được serialize bằng tên. Nhược điểm: không kế thừa class khác, khởi tạo khi enum được load, và như mọi singleton tĩnh, là global state khó thay thế trong test. Trong ứng dụng Spring, singleton thường nên là bean do container quản lý để inject và mock được; enum singleton hợp với tiện ích không có dependency.
:::

:::interview[Bạn thêm một giá trị mới vào enum đang được trả về trong REST API. Đây có phải breaking change không? Bạn thiết kế thế nào?]{level=senior}
Có thể là breaking change với client: client dùng Jackson mặc định ném `InvalidFormatException` khi gặp giá trị lạ, client có switch exhaustive hay code generate từ OpenAPI có thể hỏng logic. Thiết kế: ghi rõ trong hợp đồng API rằng enum có thể mở rộng; client áp dụng tolerant reader (hằng `UNKNOWN` với `@JsonEnumDefaultValue` và `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`); server chỉ thêm, không đổi tên hay xoá, có thể bật giá trị mới sau khi client chính đã nâng cấp hoặc theo version API. Với request đầu vào thì vẫn validate chặt và trả 400 cho giá trị lạ.
:::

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

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
