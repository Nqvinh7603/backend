---
title: "Clean code: vì sao, đặt tên, hàm và luồng điều khiển"
description: "Clean code nhìn từ chi phí thay đổi: ba triệu chứng của độ phức tạp theo Ousterhout, đặt tên, hàm làm một việc, SRP/OCP bằng sealed interface, một mức trừu tượng, guard clause và cognitive complexity."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [clean-code, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> Cụm bài **Clean code**: **1. Đặt tên, hàm và luồng điều khiển** · [2. Xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor)

Khó không phải nhận ra code đẹp mà là biến cảm nhận đó thành quy tắc cả team dùng được, và biết khi nào **không** nên theo. Bài này đi từ chi phí, qua độ phức tạp, tới đặt tên, hàm, class và luồng điều khiển; [bài 2](/posts/clean-code-loi-boundary-va-refactor) nói về lỗi, boundary và refactor.

:::summary
- Clean code = **dễ hiểu** và **dễ thay đổi**; code bẩn chỉ rẻ vài tuần đầu.
- Độ phức tạp sinh từ phụ thuộc và mơ hồ; triệu chứng tệ nhất là unknown unknowns.
- Đặt tên theo câu hỏi mà giá trị trả lời (`hasScope`, không phải `checkScope`).
- Hàm làm một việc, theo CQS; trừ thao tác nguyên tử như `putIfAbsent`.
- DRY là về tri thức, không về ký tự; gộp sớm sinh abstraction sai.
- Thêm biến thể bằng class anh em (`sealed interface` + `record`), không kế thừa class cũ.
- Guard clause làm phẳng luồng và ném exception theo domain, không ném `RuntimeException`.

**Hình dung:** bếp dùng chung: dọn ngay tốn vài phút, để dồn thì bữa nào cũng phải dọn trước.
:::

::::sheet
### Clean code để làm gì
Clean code là code **dễ hiểu** và **dễ thay đổi**. Code bẩn chỉ rẻ vài tuần đầu, sau đó chi phí mỗi thay đổi tăng gần hàm mũ.

- **Readable**: người mới hiểu hàm không cần hỏi tác giả
- **Maintainable**: sửa một quy tắc chỉ đụng một chỗ
- **Testable**: test logic không cần DB, Kafka, đồng hồ
- **Scalable**: thêm người mà tốc độ không giảm

### Gốc của code bẩn
Theo Ousterhout, **độ phức tạp** sinh từ phụ thuộc và mơ hồ, lộ qua ba triệu chứng. Tệ nhất là **unknown unknowns**: không biết mình cần biết gì.

```mermaid
flowchart TD
  C["Độ phức tạp"] --> D["Phụ thuộc"]
  C --> O["Mơ hồ"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Thiếu nhất quán"]
  I --> U["Unknown unknowns"]
```

### Đặt tên
Tên là tài liệu ai cũng đọc. Đặt **theo câu hỏi** mà giá trị trả lời, và **một khái niệm một từ**.

| Tồi | Tốt |
| --- | --- |
| `checkScope()` trả boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Hàm làm một việc
Theo **CQS**, method hoặc đổi trạng thái (command), hoặc trả lời (query), không cả hai. Primitive đồng thời như `putIfAbsent` cố ý gộp để tránh race.

```java
boolean hasStock(String sku, int qty) {
  return stock.getOrDefault(sku, 0) >= qty;
}
void reserve(String sku, int qty) {
  int left = stock.getOrDefault(sku, 0);
  if (left < qty) throw new IllegalStateException(
      "Not enough stock for " + sku);
  stock.put(sku, left - qty);
}
```

### Làm phẳng luồng điều khiển
**Guard clause** chặn trường hợp biên ở đầu hàm, happy path nằm cuối không thụt lề. Ném exception theo domain.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Ghi nhớ
- DRY là về tri thức, không về ký tự.
- Nhất quán quan trọng hơn "đúng nhất".
- Thêm biến thể bằng class anh em: `sealed interface` + `record`.
- Mỗi hàm giữ một mức trừu tượng (SLAP).
### Điểm phỏng vấn
- CQS là gì? → Method hoặc đổi trạng thái, hoặc trả lời, không cả hai.
- Khi nào gộp code trùng? → Rule of three; hằng số nghiệp vụ gộp ngay.
- Thêm loại SQL mới thế nào? → Thêm class anh em, không kế thừa class cũ.
### Lỗi thường gặp
- Gộp quá sớm: abstraction sai mọc đầy cờ boolean.
- `UpdateGenerator extends SelectGenerator`: sai nghĩa, phá Liskov.
- Guard clause ném `RuntimeException` chung: không trả được 409 đúng.
::::

## 1. Vì sao cần clean code

**Ý chính:** vì chi phí thay đổi: code sạch tăng gần tuyến tính, code bẩn gần hàm mũ, hai đường cắt nhau sau vài tuần.

| Chữ "-able" | Nghĩa |
| --- | --- |
| **Readable** | người mới hiểu một hàm mà không phải hỏi tác giả |
| **Maintainable** | sửa một quy tắc nghiệp vụ chỉ đụng một chỗ |
| **Testable** | test logic không cần database, Kafka hay đồng hồ thật |
| **Scalable** (codebase) | thêm người, thêm tính năng mà tốc độ không giảm |

::::deep[Khi clean code đụng hiệu năng hoặc deadline]
:::tradeoff[Clean code, hiệu năng và tốc độ ra thị trường]{level=mid}
- **Với hiệu năng**: thường không xung đột, vì JIT của HotSpot inline hàm nhỏ. Xung đột thật chỉ ở đường nóng đã đo bằng profiler: tối ưu cục bộ, giấu phần "bẩn" sau một tên rõ, ghi comment kèm số đo, giữ benchmark JMH.
- **Với tốc độ giao hàng**: nếu chấp nhận nợ kỹ thuật để kịp deadline, ghi thành ticket có người chịu trách nhiệm và hạn chót.
- Cách chọn: prototype sẽ vứt đi thì viết nhanh; code sống trên production thì viết sạch từ đầu.
:::
::::

::::deep[Kinh tế của code bẩn]
- Code nhanh và bẩn rẻ hơn vài tuần đầu, rồi mỗi tính năng tốn công hơn và dễ làm vỡ chỗ khác hơn; đó là gốc chung của nhiều bug và ra thị trường chậm. Hai đường chi phí cắt nhau sau vài tuần, không phải vài năm.
- Brian Foote và Joseph Yoder: nếu bạn nghĩ kiến trúc tốt là đắt, hãy thử kiến trúc tồi.
- Mục tiêu cuối, như kiến trúc sạch của Robert C. Martin, là **giảm công sức con người** để xây và bảo trì hệ thống; clean code chỉ là phương tiện.
::::

## 2. Code bẩn từ đâu ra: độ phức tạp

**Ý chính:** độ phức tạp sinh từ phụ thuộc và mơ hồ, lộ ra qua ba triệu chứng.

```mermaid
graph TD
  S[Code smell] --> C[Độ phức tạp]
  S --> B[Thiếu cảm nhận cái đẹp]
  C --> D[Phụ thuộc]
  C --> O[Mơ hồ]
  D --> CA((Change amplification))
  D --> CL((Cognitive load))
  O --> I[Thiếu nhất quán]
  I --> UU((Unknown unknowns))
  B --> W((Không hỏi vì sao))
  B --> R((Không đọc))
```

| | Nghĩa | Ví dụ |
| --- | --- | --- |
| **Phụ thuộc** (nguyên nhân) | không sửa được độc lập | ngưỡng `500_000` viết cứng ở ba nơi |
| **Mơ hồ** (nguyên nhân) | thông tin quan trọng bị giấu | `status` kiểu `int`, không ai nhớ `3` là gì |
| **Change amplification** | sửa đơn giản đụng nhiều nơi | đổi ngưỡng sửa ba file |
| **Cognitive load** | phải nhớ quá nhiều mới sửa an toàn | thứ tự gọi, cờ nào bật, field nào null |
| **Unknown unknowns** | không biết mình cần biết gì | hai tuần sau mới thấy chỗ thứ tư |

:::pitfall[Thiếu nhất quán sinh ra unknown unknowns]{level=mid}
Nửa dùng `BigDecimal` cho tiền, nửa `double`; nửa `findBy`, nửa `getBy`. Trong một codebase, **nhất quán quan trọng hơn "đúng nhất"**.
:::

::::deep[Định nghĩa của Ousterhout và gốc chủ quan]
- John Ousterhout (*A Philosophy of Software Design*): độ phức tạp là bất cứ thứ gì làm code khó hiểu hoặc khó sửa. Phụ thuộc nghĩa là một đoạn code không hiểu hay sửa được độc lập.
- Gốc thứ hai là chủ quan: **thiếu cảm nhận cái đẹp** (không hỏi "vì sao", không đọc code).
- Ví dụ ngưỡng: `500_000` viết cứng ở controller, service tính giá và template email; ví dụ unknown unknowns: chỗ thứ tư dùng hằng số cũ. Cognitive load (gánh nặng nhận thức): thứ tự gọi hàm, cờ nào bật ở đâu, field nào null được.
- Một khái niệm làm hai cách thì không suy từ chỗ này ra chỗ khác được; khi `findBy` và `getBy` khác ngữ nghĩa, chỗ nào quên kiểm tra là có bug. Đổi quy ước thì đổi hết hoặc ghi rõ ranh giới.
::::

## 3. Luyện clean code thế nào

**Ý chính:** luyện theo hai vế của định nghĩa, và đừng thiết kế quá mức cần.

| Vế | Luyện bằng |
| --- | --- |
| Dễ hiểu | đặt tên, quy ước, format, code review, static analysis (Checkstyle, Sonar, Error Prone) |
| Dễ thay đổi | nguyên tắc thiết kế, design pattern, unit test, refactor |

**KISS**: chia bài toán đủ nhỏ, và **không over-engineering**: interface có đúng một implementation "để sau này mở rộng" hiếm khi hoàn vốn.

::::deep[Cách luyện, trình tự viết code, OCP và DIP]
- Robert C. Martin: nếu Open-Closed là *mục tiêu* thì Dependency Inversion là *cơ chế chính*. OCP qua Strategy ở bài [design pattern qua refactor](/posts/design-pattern-qua-refactor), DIP ở bài [IoC và DI](/posts/ioc-va-dependency-injection); bài này chỉ áp SRP và OCP ở mức class.
- **Đọc** code tốt (Spring Framework, Kafka client, Guava; ví dụ class `KafkaProducerMetrics` đọc một lượt là hiểu) và sách để có cảm nhận cái đẹp.
- **Kỷ luật nhưng thực dụng.**
- **Thực hành** với độ phức tạp thật: hiểu domain, sửa triệu chứng ngay khi thấy, refactor thường xuyên, pair programming.

Trình tự viết code:

1. Viết tên các bước chính trước, như mục lục.
2. Viết code theo các bước.
3. **Đọc lại và refactor một phần trước khi chạy thử**, lúc bối cảnh còn nóng.
4. Unit test, mở merge request nhỏ.
5. Tuỳ chọn refactor thêm cho sạch hoặc cho nhanh (có số đo).
::::

## 4. Đặt tên

**Ý chính:** tên nói vai trò hoặc hành động, phân biệt bằng thuộc tính, một từ cho một khái niệm.

| Quy tắc | Tồi | Tốt |
| --- | --- | --- |
| Class là danh từ chỉ vai trò, method là động từ | `DiscountManager` | `DiscountCalculator`, `reserveSeat` |
| Phân biệt bằng thuộc tính | `CacheImpl`, `ICache` | `Cache` với `LocalCache`, `RemoteCache` |
| Tránh tên mơ hồ | `data`, `info`, `tmp`, `msg1`/`msg2` | `requestMessage`/`replyMessage` |
| Đọc thành tiếng được | `genymdhms` | `generationTimestamp` |
| Không tiền tố kiểu | `strName`, `listUsers` | `users`, `ordersById` |
| Nhất quán từ vựng | `find` ở repository, `get`/`fetch` chỗ khác | chỉ `find` |

### Ví dụ: `scope` và `isScope`

`boolean isScope = checkScope();` hay được khen hơn `boolean scope = ...`, nhưng vẫn chưa nói scope **cái gì**, `true` nghĩa là **gì**.

:::pitfall[Method `checkX()` trả boolean không nói `true` nghĩa là gì]{level=mid}
Đặt theo câu hỏi: `boolean withinScope = isWithinTokenScope(requiredScope);` hoặc `hasScope(token, "orders:write")`. Dành `check`/`validate` cho method trả `void` và ném exception khi vi phạm.
:::

::::deep[Vì sao tên quan trọng]
- Tên là tài liệu duy nhất ai đọc code cũng đọc. Phil Karlton: hai việc khó nhất là invalidate cache và đặt tên.
- `CacheImpl` hay `ICache` không nói khác gì so với `Cache`.
- Tiền tố kiểu thành sai khi kiểu đổi; `msg1`/`msg2` có lẽ là `requestMessage`/`replyMessage`.
- `checkScope()` có thể là "kiểm tra rồi ném exception", "true nếu hợp lệ" hoặc "true nếu có vấn đề"; người gọi phải mở code ra đọc. `is` chỉ giúp đọc ra boolean.
::::

## 5. Hàm

**Ý chính:** hàm đọc từ trên xuống như kể chuyện, làm một việc, không vừa đổi trạng thái vừa trả lời.

| Quy tắc | Nghĩa |
| --- | --- |
| **Stepdown rule** | hàm cấp cao ở trên, hàm nó gọi nằm ngay dưới |
| **Làm một việc** | một lý do để đổi; `isValidPassword` không tạo session |
| **CQS** (Command Query Separation) | hoặc *làm* (command, trả `void`), hoặc *trả lời* (query, không đổi trạng thái) |

```java
// Vi phạm CQS: tên nghe như query nhưng lại trừ kho
boolean checkAndReserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) return false;
    stock.put(sku, left - qty);
    return true;
}

// Tách ra: query không đổi gì, command thất bại thì ném lỗi có bối cảnh
boolean hasStock(String sku, int qty) {
    return stock.getOrDefault(sku, 0) >= qty;
}

void reserve(String sku, int qty) {
    int left = stock.getOrDefault(sku, 0);
    if (left < qty) {
        throw new IllegalStateException("Not enough stock for " + sku + ": need " + qty + ", have " + left);
    }
    stock.put(sku, left - qty);
}
```

`reserve` vẫn kiểm tra lại vì hai thread có thể cùng thấy `hasStock` trả `true`. `Map.putIfAbsent`, `AtomicInteger.incrementAndGet`, `Queue.poll` cố ý gộp hai việc để tránh race.

| Quy tắc | Ghi chú |
| --- | --- |
| **Nhỏ** | ~40 dòng, một `switch`, ≤ 3 tham số, hơn thì gom `record` |
| **Ưu tiên hàm thuần** | cùng input cùng output; mẫu "lõi thuần, vỏ có I/O" |
| **Tránh lồng sâu** | cả `if` lẫn callback (mục 8) |
| **DRY** | về **tri thức**, không về **ký tự** |

:::tradeoff[DRY và abstraction sai]{level=senior}
- **Gộp sớm**: hàm chung mọc cờ boolean, nhánh `if (isForAdmin)`.
- **Rule of three**: lần ba mới gộp, khi thấy phần chung thật.
- **Luôn gộp ngay**: hằng số và quy tắc nghiệp vụ (ngưỡng vận chuyển, công thức thuế).
:::

::::deep[Kích thước hàm, hàm thuần và DRY]
- Stepdown rule cho người đọc dừng ở mức chi tiết mình cần. Không có side effect bất ngờ.
- Tách query và command của primitive đồng thời là có race condition giữa lúc hỏi và lúc làm; CQS không dành cho primitive đồng thời.
- "40 dòng, tối đa 3 tham số" chỉ là heuristic: hàm 60 dòng tuần tự không lồng có thể dễ đọc hơn năm hàm 12 dòng nhảy qua lại. Dấu hiệu thật cần tách: comment `// bước 2` chia khúc, hoặc lồng sâu.
- Hàm thuần không đọc đồng hồ, không gọi database: test bằng một `assertEquals`, chạy song song an toàn.
- Hai đoạn giống nhau nhưng đổi vì hai lý do khác nhau thì không phải trùng lặp.
- Gộp sớm hỏng vì hai nơi gọi về sau cần khác nhau, thành abstraction sai không ai dám sửa. Sandi Metz: trùng lặp rẻ hơn nhiều so với abstraction sai.
- Rule of three: lần hai thấy trùng thì ghi nhận. Hằng số nghiệp vụ gộp ngay vì để lặp là change amplification chắc chắn.
::::

## 6. Class

**Ý chính:** class một trách nhiệm (thử đặt tên là biết); biến thể mới là class anh em.

**SRP qua cái tên:** tên tự nhiên nhất là `OrderManager`, `OrderHelper` hoặc cần chữ "And" thì class ôm nhiều việc.

**Open-Closed:** class `A` đang sinh `SELECT`, giờ cần sinh `UPDATE`; cách giải hay gặp là `B extends A`.

:::pitfall[Thêm loại câu lệnh SQL bằng cách cho class mới kế thừa class cũ]{level=mid}
`UpdateGenerator extends SelectGenerator` nói "UPDATE **là một** SELECT": sai nghĩa, phá Liskov Substitution. *Clean Code* dùng lớp cha `Sql` với class **anh em** `SelectSql`, `UpdateSql`, `InsertSql`.
:::

Java 21 gọn nhất là `sealed interface` (chỉ cho một danh sách class cài đặt cố định) cộng `record`:

```java
sealed interface SqlStatement permits Select, Update {
    String toSql();
}

record Select(String table, List<String> columns, String where) implements SqlStatement {
    public String toSql() {
        String sql = "SELECT " + String.join(", ", columns) + " FROM " + table;
        return where == null ? sql : sql + " WHERE " + where;
    }
}

record Update(String table, Map<String, String> assignments, String where) implements SqlStatement {
    Update {
        if (where == null || where.isBlank()) {
            throw new IllegalArgumentException("UPDATE without WHERE is not allowed");
        }
    }
    public String toSql() {
        String set = assignments.entrySet().stream()
                .map(e -> e.getKey() + " = " + e.getValue())
                .collect(Collectors.joining(", "));
        return "UPDATE " + table + " SET " + set + " WHERE " + where;
    }
}
```

Thêm `Delete` thì compiler chỉ ra mọi `switch` chưa xử lý, thay vì unknown unknowns.

::::deep[Class A, Liskov và switch theo pattern]
- Ví dụ class `A` (hằng số `DOMAIN`, `PORT`, field `static String name` thay đổi được, `method1()` đến `method4()`) không đặt được tên tốt vì không có trách nhiệm rõ.
- Phá Liskov vì chỗ nhận `SelectGenerator` giờ có thể nhận object sinh `UPDATE`. Class con còn thừa hưởng thứ của SELECT (cột, `ORDER BY`, `LIMIT`).
- Thêm `Delete` là change amplification có compiler chỉ đường. Ví dụ gốc trong *Clean Code* của Robert C. Martin: `Sql` là lớp cha trừu tượng; thêm loại câu lệnh là thêm một class anh em, không sửa class cũ.
- `Update` tự từ chối thiếu `WHERE` trong compact constructor. Rẽ nhánh theo loại thì dùng `switch (statement) { case Select s -> ...; case Update u -> ...; }`, không cần `default`.
::::

::::deep[Sealed hay interface mở: expression problem]
:::tradeoff[Sealed interface hay interface mở cho các biến thể]{level=senior}
- **Sealed + switch theo pattern**: tập biến thể cố định và do bạn sở hữu (loại câu lệnh, trạng thái đơn hàng, kết quả thanh toán). Thêm biến thể thì compiler chỉ mọi chỗ cần sửa; thêm thao tác mới (một `switch` mới) không đụng các record.
- **Interface mở + polymorphism**: tập biến thể do người khác mở rộng (plugin, strategy đăng ký qua Spring). Thêm biến thể không sửa code cũ, nhưng thêm thao tác thì phải sửa mọi implementation.
- Đây là "expression problem" kinh điển: chọn theo trục nào thay đổi thường xuyên hơn.
:::
::::

## 7. Giữ một mức trừu tượng trong mỗi hàm

**Ý chính:** mọi câu lệnh trong hàm cùng một mức trừu tượng (SLAP, Single Level of Abstraction Principle).

Hàm `createPizza` dài (tạo đế, chọn topping theo loại, chờ lò đủ nóng, nướng, đóng hộp, cắt bánh) sau refactor còn ba bước:

```java
static Pizza createPizza(Order order) {
    Pizza pizza = prepare(order);
    bake(pizza);
    box(pizza);
    return pizza;
}

static Pizza prepare(Order order) {
    Pizza pizza = new Pizza(order.size());
    pizza.toppings = toppingsFor(order.kind());   // switch theo VEG/MEAT
    return pizza;
}
```

Nhiệt độ và vòng chờ lò nằm trong `bake`, như mục lục chỉ ghi tên chương.

## 8. Làm phẳng luồng điều khiển

**Ý chính:** chặn trường hợp biên ở đầu hàm, và tách phần rẽ nhánh ra hàm phụ.

### Guard clause: xử lý trường hợp biên trước

Kiểm tra ở đầu hàm rồi return hoặc ném ngay, thay chuỗi `if / else if / else` giấu happy path trong `else`.

```java
// Trước: happy path bị đẩy vào else, lỗi chỉ được in ra rồi trả null
public Booking createBooking(User user, Seat seat) {
    if (user.getStatus() == false) {
        System.out.println("User is not active");
    } else if (seat.isBooked() == true) {
        System.out.println("Seat is already booked");
    } else {
        return new Booking(user.id(), seat.number());
    }
    return null;
}

// Sau: guard clause, exception theo domain, happy path ở cuối không thụt lề
public Booking createBooking(User user, Seat seat) {
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());
}
```

:::pitfall[Guard clause ném `RuntimeException` chung chung thì người gọi không xử lý được]{level=mid}
Ném `new RuntimeException("User is not active")` thì `@RestControllerAdvice` không phân biệt lỗi nghiệp vụ với bug, không trả được 409. Dùng exception theo domain (`SeatAlreadyBookedException`).
:::

::::deep[Mã lỗi và so sánh boolean]
- Bản "sau" hay gặp ném `RuntimeException`. Exception theo domain mang dữ liệu có cấu trúc. Exception chung chung làm mất ranh giới: 409 cho "ghế đã đặt", 500 cho lỗi thật. Luồng vẫn phẳng, nhưng người gọi không xử lý được.
- `== false`, `== true` với boolean là thừa và dễ gõ nhầm thành `=`; viết `!user.active()`.
::::

### Giảm số cấu trúc người đọc phải giữ trong đầu

Tách rẽ nhánh ra hàm phụ có tên: tổng không giảm, nhưng **mỗi chỗ** nhìn vào nhỏ hơn. Điều kiện dài thành method có tên (`isEligibleForRefund(order)`); chuỗi `if / else if` trên một biến thành `switch` biểu thức.

::::deep[Ví dụ từ Google Testing Blog: vòng lặp phòng khách sạn]
Theo bài "Write Clean Code to Reduce Cognitive Load" (Google Testing Blog, 2023): vòng `while` chứa `if / else if` và một `if` có `break` (5 cấu trúc, 9 cạnh) khó nhớ hơn vòng lặp gọi một hàm phụ (3 cấu trúc, 5 cạnh) cộng hàm phụ (2 cấu trúc, 4 cạnh). Ví dụ tương tự:

```java
// Trước: một vòng lặp vừa chọn cách phục vụ, vừa xử lý cảnh báo
for (Room r : rooms) {
    if (!r.occupied()) continue;
    if (r.vip()) {
        log.add("warm");
    } else if (r.guestOnPhone()) {
        log.add("quiet");
    }
    if (r.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

// Sau: vòng lặp kể câu chuyện, hàm phụ giữ phần chọn lựa
for (Room room : rooms) {
    if (!room.occupied()) continue;
    comfortAction(room).ifPresent(log::add);
    if (room.hasAllergyRisk()) {
        log.add("alert");
        break;
    }
}

static Optional<String> comfortAction(Room room) {
    if (room.vip()) return Optional.of("warm");
    if (room.guestOnPhone()) return Optional.of("quiet");
    return Optional.empty();
}
```

Mình chạy hai phiên bản trên 2.000 bộ phòng sinh ngẫu nhiên và so sánh: giống nhau hoàn toàn.

Refactor luồng điều khiển nên luôn kèm phép so sánh tự động cũ với mới.
::::

:::til[Cognitive complexity khác cyclomatic complexity]{level=mid}
| | Cyclomatic (McCabe, 1976) | Cognitive (SonarSource, 2017) |
| --- | --- | --- |
| Đếm | đường đi độc lập: mỗi `if`, `case`, `&&` +1 | mỗi cấu trúc +1, **cộng thêm theo độ sâu lồng** |
| Đo | **số test cần có** | **độ khó đọc** |
| Lưu ý | `switch` 10 nhánh phẳng = 10 `if` lồng | `else if`, chuỗi `&&` tính một lần |

Rule `java:S3776` của Sonar cảnh báo khi vượt 15; đặt trong CI để "đừng lồng sâu" thành kiểm tra tự động.
:::

## Bài tập

Toàn bộ code ở mục 5 đến 8 và hai bài tập đã được chạy với JDK 21 kèm các phép kiểm tra tự động.

### Bài 1: Đặt lại tên

Đề: đổi tên đoạn sau để không cần comment.

```java
// trả về list user active đã login trong d ngày
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

::::deep[Lời giải Bài 1]
```java
List<User> activeUsersLoggedInWithin(List<User> users, Duration window, LocalDate today) {
    LocalDate cutoff = today.minusDays(window.toDays());
    return users.stream()
            .filter(User::isActive)
            .filter(user -> user.lastLoginDate().isAfter(cutoff))
            .toList();
}
```

`getS() == 1` (magic number) thành `isActive()`, `int d` thành `Duration` để kiểu tự nói đơn vị, `LocalDate.now()` thành tham số `today` để hàm thuần và test được. Comment trở nên thừa.
::::

### Bài 2: Làm phẳng hàm tính phí vận chuyển

Đề: hàm sau lồng bốn tầng và trả `-1` khi giỏ hàng null. Viết lại cho phẳng, giữ nguyên kết quả với input hợp lệ.

```java
static long feeNested(Cart c) {
    long fee = 0;
    if (c != null) {
        if (c.country().equals("VN")) {
            if (c.subtotal() >= 500_000) {
                fee = 0;
            } else {
                if (c.member()) fee = 15_000; else fee = 30_000;
            }
            if (c.express()) fee = fee + 20_000;
        } else {
            fee = 200_000;
            if (c.express()) fee = fee + 100_000;
        }
    } else {
        fee = -1;
    }
    return fee;
}
```

::::deep[Lời giải Bài 2]
```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;

static long shippingFee(Cart cart) {
    Objects.requireNonNull(cart, "cart");
    if (!cart.country().equals("VN")) return 200_000 + (cart.express() ? 100_000 : 0);
    return domesticBaseFee(cart) + (cart.express() ? 20_000 : 0);
}

static long domesticBaseFee(Cart cart) {
    if (cart.subtotal() >= FREE_SHIPPING_THRESHOLD) return 0;
    return cart.member() ? 15_000 : 30_000;
}
```

Mình chạy cả hai hàm trên 40 tổ hợp (5 mức subtotal quanh ngưỡng, 2 quốc gia, thành viên hay không, express hay không): giống hệt.

Có **một thay đổi hành vi có chủ đích**: giỏ null giờ ném `NullPointerException` thay vì trả `-1`. Giá trị đặc biệt `-1` cho phí là bug chờ xảy ra (ai đó cộng nó vào tổng tiền). Thay đổi kiểu này phải nêu rõ trong PR và tách commit riêng, không lẫn vào commit "chỉ refactor".
::::

## Ghi nhớ

- [ ] Code bẩn chỉ rẻ vài tuần đầu; clean code để giảm chi phí thay đổi.
- [ ] Ba triệu chứng: change amplification, cognitive load, unknown unknowns; nhất quán hơn "đúng nhất".
- [ ] Đặt tên boolean theo câu hỏi; `checkX()` trả boolean là tên tồi.
- [ ] CQS cho code nghiệp vụ; `putIfAbsent` cố ý gộp hai việc để tránh race.
- [ ] DRY là tri thức: rule of three, hằng số nghiệp vụ gộp ngay.
- [ ] Biến thể mới là class anh em (`sealed interface`); guard clause ném exception theo domain.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| code smell | /kəʊd smel/ | dấu hiệu code có vấn đề | "A boolean parameter that switches behaviour is a code smell." |
| cognitive load | /ˈkɒɡnətɪv ləʊd/ | gánh nặng nhận thức | "Deep nesting adds cognitive load." |
| change amplification | /tʃeɪndʒ ˌæmplɪfɪˈkeɪʃn/ | một thay đổi kéo theo sửa nhiều nơi | "Hard-coding the threshold in three places caused change amplification." |
| unknown unknowns | /ʌnˈnəʊn ʌnˈnəʊnz/ | điều không biết là mình không biết | "Inconsistent conventions create unknown unknowns." |
| guard clause | /ɡɑːd klɔːz/ | mệnh đề chặn đầu hàm | "Guard clauses keep the happy path out of an else block." |
| pure function | /pjʊə ˈfʌŋkʃn/ | hàm thuần | "Pricing lives in pure functions, so the tests need no mocks." |
| command-query separation | /kəˈmɑːnd ˈkwɪəri ˌsepəˈreɪʃn/ | tách lệnh và truy vấn | "This method breaks command-query separation: it reads like a check but mutates stock." |
| wrong abstraction | /rɒŋ æbˈstrækʃn/ | trừu tượng hoá sai | "Duplication is cheaper than the wrong abstraction." |
| over-engineering | /ˌəʊvər ˌendʒɪˈnɪərɪŋ/ | thiết kế quá mức cần | "An interface with one implementation 'just in case' is over-engineering." |
| sealed interface | /siːld ˈɪntəfeɪs/ | interface giới hạn lớp cài đặt | "A sealed interface lets the compiler check that my switch covers every case." |
