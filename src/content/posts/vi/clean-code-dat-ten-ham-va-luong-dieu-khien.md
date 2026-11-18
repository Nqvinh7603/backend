---
title: "Clean code: vì sao, đặt tên, hàm và luồng điều khiển"
description: "Clean code nhìn từ góc chi phí thay đổi: ba triệu chứng của độ phức tạp theo Ousterhout, cách đặt tên, viết hàm nhỏ và có một việc, thiết kế class theo SRP/OCP bằng sealed interface, giữ một mức trừu tượng, guard clause và giảm cognitive complexity."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [clean-code, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> Cụm bài **Clean code**: **1. Đặt tên, hàm và luồng điều khiển** · [2. Xử lý lỗi, boundary và refactor](/posts/clean-code-loi-boundary-va-refactor)

Ai cũng nhận ra code đẹp khi nhìn thấy nó: class `KafkaProducerMetrics` trong Kafka client đọc một lượt là hiểu, còn service 2.000 dòng với biến `data`, `tmp2`, cờ `flag` và sáu tầng `if` thì không. Khó là biến cảm nhận đó thành quy tắc cả team áp dụng được, và biết khi nào **không** nên theo quy tắc.

Bài này đi từ lý do kinh tế, qua nguồn gốc của code bẩn (độ phức tạp), tới kỹ thuật ở mức dòng code: đặt tên, viết hàm, thiết kế class, giữ mức trừu tượng, làm phẳng luồng điều khiển. [Bài 2](/posts/clean-code-loi-boundary-va-refactor) nói về xử lý lỗi, boundary, test và một buổi refactor trọn vẹn.

## 1. Vì sao cần clean code

Hai vấn đề muôn thuở của phát triển phần mềm là **nhiều bug** và **ra thị trường chậm**. Gốc chung: mỗi thay đổi tốn nhiều công hơn cần thiết và dễ làm hỏng thứ khác hơn cần thiết.

Vẽ "chi phí cho mỗi thay đổi" theo thời gian: code nhanh và bẩn rẻ hơn một chút trong vài tuần đầu, sau đó tăng gần như hàm mũ vì tính năng nào cũng phải đọc lại nhiều chỗ, sửa chỗ này vỡ chỗ kia. Code sạch đắt hơn một chút lúc đầu nhưng tăng chậm, gần tuyến tính. Hai đường cắt nhau sớm hơn người ta nghĩ, thường sau vài tuần chứ không phải vài năm. Brian Foote và Joseph Yoder nói gọn: nếu bạn nghĩ kiến trúc tốt là đắt, hãy thử kiến trúc tồi.

**Định nghĩa dùng trong bài**: clean code là code **dễ hiểu** và **dễ thay đổi**. Khoá học cụ thể hoá thành bốn chữ "-able":

- **Readable**: người mới đọc hiểu một hàm mà không phải hỏi tác giả.
- **Maintainable**: sửa một quy tắc nghiệp vụ chỉ đụng một chỗ.
- **Testable**: test được logic mà không cần database, Kafka hay đồng hồ thật.
- **Scalable** (theo nghĩa codebase): thêm người, thêm tính năng mà tốc độ không giảm.

Mục tiêu cuối giống mục tiêu kiến trúc sạch của Robert C. Martin: **giảm công sức con người** để xây và bảo trì hệ thống. Clean code là phương tiện, không phải mục tiêu tự thân.

:::tradeoff[Clean code, hiệu năng và tốc độ ra thị trường]{level=mid}
- **Clean code và hiệu năng**: đa số trường hợp không xung đột. JIT của HotSpot inline hàm nhỏ, nên tách hàm gần như không tốn gì. Xung đột thật chỉ có ở đường nóng đã đo bằng profiler; khi đó tối ưu cục bộ, giấu phần "bẩn" sau một tên rõ ràng, ghi comment kèm số đo và giữ một benchmark JMH.
- **Clean code và tốc độ giao hàng**: code bẩn chỉ rẻ hơn trong vài tuần đầu. Nếu chấp nhận nợ kỹ thuật để kịp deadline, ghi thành ticket có người chịu trách nhiệm và hạn chót.
- Cách chọn: prototype sẽ vứt đi thì viết nhanh; code sẽ sống trên production thì viết sạch từ đầu.
:::

## 2. Code bẩn từ đâu ra: độ phức tạp

Slide của khoá học vẽ cây nguyên nhân dựa trên cuốn *A Philosophy of Software Design* của John Ousterhout. Code có "mùi" vì hai gốc: **độ phức tạp** (khách quan) và **thiếu cảm nhận về cái đẹp** (chủ quan: không hỏi "vì sao", không đọc code người khác).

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

Ousterhout định nghĩa độ phức tạp là **bất cứ thứ gì trong cấu trúc phần mềm làm nó khó hiểu hoặc khó sửa**. Hai nguyên nhân:

- **Phụ thuộc**: một đoạn code không hiểu hay sửa được độc lập. Ví dụ: ngưỡng miễn phí vận chuyển `500_000` viết cứng ở controller, service tính giá và template email.
- **Mơ hồ**: thông tin quan trọng không hiển nhiên. Ví dụ: field `status` kiểu `int`, không ai nhớ `3` nghĩa là gì.

Ba triệu chứng:

1. **Change amplification**: thay đổi đơn giản phải sửa nhiều nơi.
2. **Cognitive load**: phải nhớ quá nhiều thứ mới sửa an toàn: thứ tự gọi hàm, cờ nào bật ở đâu, field nào có thể null.
3. **Unknown unknowns**: tệ nhất, vì bạn không biết mình cần biết gì; hai tuần sau mới thấy còn chỗ thứ tư dùng hằng số cũ.

:::pitfall[Thiếu nhất quán sinh ra unknown unknowns]{level=mid}
Khi một khái niệm được làm theo hai cách (nửa codebase dùng `BigDecimal` cho tiền, nửa kia dùng `double`; nửa dùng `findBy`, nửa dùng `getBy` với ngữ nghĩa khác), người đọc không suy luận được từ chỗ này ra chỗ khác. Họ phải kiểm tra từng trường hợp, và chỗ nào quên kiểm tra là chỗ đó có bug. Quy tắc thực dụng: trong một codebase, **nhất quán quan trọng hơn "đúng nhất"**. Muốn đổi quy ước thì đổi toàn bộ hoặc ghi rõ ranh giới, đừng để hai quy ước sống chung.
:::

## 3. Luyện clean code thế nào

Hai hướng, khớp với định nghĩa:

- **Dễ hiểu**: đặt tên, quy ước, format, code review, static analysis (Checkstyle, Sonar, Error Prone).
- **Dễ thay đổi**: nguyên tắc thiết kế, design pattern, unit test, refactor.

Cách luyện: **đọc** code tốt (Spring Framework, Kafka client, Guava) và sách để có cảm nhận cái đẹp; **kỷ luật nhưng thực dụng**; **thực hành** với độ phức tạp thật: hiểu domain, sửa triệu chứng ngay khi thấy, refactor thường xuyên, pair programming.

**KISS** có hai vế: chia bài toán thành mảnh đủ nhỏ để hiểu, và **không bắt đầu bằng over-engineering** (một interface với đúng một implementation "để sau này mở rộng" thường không bao giờ được hoàn vốn). **SOLID** là năm nguyên tắc hướng đối tượng; Robert C. Martin nói nếu Open-Closed là *mục tiêu* thì Dependency Inversion là *cơ chế chính*. OCP qua Strategy có ở bài [design pattern qua refactor](/posts/design-pattern-qua-refactor), DIP ở bài [IoC và DI](/posts/ioc-va-dependency-injection); dưới đây chỉ áp SRP và OCP ở mức class.

Trình tự viết code khoá học đề xuất: viết tên các bước chính trước như mục lục, viết code theo các bước, **đọc lại và refactor một phần trước khi chạy thử** (lúc bối cảnh còn nóng), unit test, mở merge request nhỏ, rồi tuỳ chọn refactor thêm cho sạch hoặc cho nhanh (có số đo).

## 4. Đặt tên

Phil Karlton từng nói khoa học máy tính chỉ có hai việc khó: invalidate cache và đặt tên. Tên là tài liệu duy nhất mà ai đọc code cũng đọc.

- **Có nghĩa**: class là danh từ diễn tả vai trò (`DiscountCalculator`, không phải `DiscountManager`), method là động từ (`reserveSeat`).
- **Phân biệt bằng thuộc tính**: interface `Cache`, implementation `LocalCache` và `RemoteCache`. `CacheImpl` hay `ICache` không cho biết khác biệt gì.
- **Tránh tên mơ hồ**: `data`, `info`, `tmp`, `msg1`/`msg2` (có lẽ là `requestMessage`/`replyMessage`).
- **Đọc thành tiếng được**: `generationTimestamp` nói được trong buổi review, `genymdhms` thì không.
- **Không gắn tiền tố kiểu**: `strName`, `listUsers` lặp lại điều kiểu đã nói và thành sai khi kiểu đổi. Viết `users`, `ordersById`.
- **Nhất quán từ vựng**: một khái niệm một từ; repository dùng `find` thì đừng chỗ khác `get` hay `fetch` cùng ý.

### Bài tập trên slide: `scope` và `isScope`

Slide so sánh `boolean scope = checkScope();` (sai) với `boolean isScope = checkScope();` (đúng). Tiền tố `is` giúp đọc ra đây là boolean, nhưng "is scope?" vẫn chưa có nghĩa: scope **cái gì**, `true` nghĩa là **gì**?

:::pitfall[Method `checkX()` trả boolean không nói `true` nghĩa là gì]{level=mid}
`checkScope()` có thể là "kiểm tra rồi ném exception nếu sai", "trả true nếu hợp lệ" hoặc "trả true nếu có vấn đề". Người gọi phải mở implementation ra đọc. Đặt tên theo câu hỏi mà giá trị trả lời: `boolean withinScope = isWithinTokenScope(requiredScope);` hoặc `hasScope(token, "orders:write")`. Dành động từ `check`/`validate` cho method trả `void` và ném exception khi vi phạm, để tên tự nói hành vi.
:::

## 5. Hàm

**Đọc từ trên xuống như kể chuyện.** Hàm cấp cao ở trên, các hàm nó gọi nằm ngay dưới (*stepdown rule*). Người đọc dừng ở mức chi tiết mình cần.

**Làm một việc**, nghĩa là có một lý do để thay đổi. Hệ quả: không có side effect bất ngờ (`isValidPassword` không được tiện tay tạo session), và **Command Query Separation (CQS)**: một method hoặc *làm* (command, trả `void`), hoặc *trả lời* (query, không đổi trạng thái), không cả hai.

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

`reserve` vẫn tự kiểm tra lại, vì hai thread có thể cùng thấy `hasStock` trả `true`. Đó cũng là lý do các thao tác nguyên tử như `Map.putIfAbsent`, `AtomicInteger.incrementAndGet`, `Queue.poll` cố ý gộp query và command: tách ra sẽ có race condition giữa lúc hỏi và lúc làm. CQS là quy tắc cho code nghiệp vụ, không cho primitive đồng thời.

**Nhỏ.** Khoá học đưa con số: khoảng 40 dòng, một `switch`, tối đa 3 tham số. Đây là **heuristic**: hàm 60 dòng tuần tự không lồng nhau có thể dễ đọc hơn năm hàm 12 dòng nhảy qua lại. Dấu hiệu thật cần tách là comment `// bước 2` chia khúc hoặc lồng nhiều tầng; hơn 3 tham số thường nên gom thành một `record`.

**Ưu tiên hàm thuần** (cùng input cho cùng output, không đọc đồng hồ, không gọi database): test bằng một dòng `assertEquals`, chạy song song an toàn. Mẫu hay dùng là "lõi thuần, vỏ có I/O". **Tránh lồng sâu**, cả `if` lẫn callback (mục 8).

**DRY** hiểu đúng là về **tri thức**, không phải về **ký tự**: hai đoạn giống nhau nhưng thay đổi vì hai lý do khác nhau thì không phải trùng lặp.

:::tradeoff[DRY và abstraction sai]{level=senior}
- **Gộp sớm**: về sau hai nơi gọi cần khác nhau, hàm chung mọc thêm tham số boolean và nhánh `if (isForAdmin)`, thành abstraction sai không ai dám sửa. Sandi Metz: trùng lặp rẻ hơn nhiều so với abstraction sai.
- **Rule of three**: lần thứ hai thấy trùng thì ghi nhận, lần thứ ba mới gộp, khi đã đủ ví dụ để biết phần nào thật sự chung.
- **Luôn gộp ngay**: hằng số và quy tắc nghiệp vụ (ngưỡng vận chuyển, công thức thuế), vì để chúng lặp là change amplification chắc chắn.
:::

## 6. Class

**Nhỏ, và một trách nhiệm.** Cách kiểm tra SRP rẻ nhất là thử **đặt tên** cho class. Tên tự nhiên nhất mà là `OrderManager`, `OrderHelper` hoặc cần chữ "And" thì class đang ôm nhiều việc. Class `A` trên slide (hằng số `DOMAIN`, `PORT`, field `static String name` thay đổi được, `method1()` đến `method4()`) không đặt được tên tốt vì nó không có trách nhiệm rõ ràng nào.

**Open-Closed: tổ chức để đón thay đổi.** Slide đặt bài toán: class `A` đang sinh câu lệnh `SELECT`, giờ cần sinh thêm `UPDATE`; cách giải đề xuất là tạo class con `B extends A`.

:::pitfall[Thêm loại câu lệnh SQL bằng cách cho class mới kế thừa class cũ]{level=mid}
`UpdateGenerator extends SelectGenerator` nói rằng "bộ sinh UPDATE **là một** bộ sinh SELECT": sai về nghĩa và phá Liskov Substitution, vì chỗ nào nhận `SelectGenerator` giờ có thể nhận object sinh `UPDATE`. Class con còn thừa hưởng field và method của SELECT (cột, `ORDER BY`, `LIMIT`) mà nó không cần. Ví dụ gốc trong *Clean Code* của Robert C. Martin là một lớp cha trừu tượng `Sql` với các class **anh em** `SelectSql`, `UpdateSql`, `InsertSql`: thêm loại câu lệnh là thêm một class anh em, không sửa class cũ.
:::

Trong Java 21, cách diễn đạt gọn nhất là `sealed interface` cộng `record`:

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

Mỗi loại câu lệnh giữ quy tắc riêng (`Update` từ chối thiếu `WHERE` ngay trong compact constructor). Code nào cần rẽ nhánh theo loại thì dùng `switch (statement) { case Select s -> ...; case Update u -> ...; }` không cần `default`; thêm `Delete` thì compiler báo lỗi ở mọi `switch` chưa xử lý: change amplification có compiler chỉ đường, thay vì unknown unknowns.

:::tradeoff[Sealed interface hay interface mở cho các biến thể]{level=senior}
- **Sealed + switch theo pattern**: tập biến thể cố định và do bạn sở hữu (loại câu lệnh, trạng thái đơn hàng, kết quả thanh toán). Thêm biến thể thì compiler chỉ ra mọi chỗ cần sửa; thêm thao tác mới (một `switch` mới) không phải đụng các record.
- **Interface mở + polymorphism**: tập biến thể do người khác mở rộng (plugin, strategy đăng ký qua Spring). Thêm biến thể không sửa code cũ, nhưng thêm thao tác thì phải sửa mọi implementation.
- Đây là "expression problem" kinh điển: chọn theo trục nào thay đổi thường xuyên hơn.
:::

## 7. Giữ một mức trừu tượng trong mỗi hàm

Slide minh hoạ bằng hàm `createPizza` dài: tạo đế, chọn topping theo loại, vòng lặp chờ lò đủ nóng, nướng, đóng hộp, cắt bánh, tất cả một khối. Sau refactor, hàm chính chỉ còn ba bước. Viết lại bằng Java:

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

Nguyên tắc này tên là **SLAP** (Single Level of Abstraction Principle): mọi câu lệnh trong một hàm ở cùng một mức. `createPizza` nói bằng ngôn ngữ nghiệp vụ; nhiệt độ và vòng lặp chờ lò nằm một tầng bên dưới.

## 8. Làm phẳng luồng điều khiển

### Guard clause: xử lý trường hợp biên trước

Slide đưa hàm `createBooking` dạng `if / else if / else` với happy path nằm sâu trong `else`, và phiên bản dùng return sớm. Viết lại bằng Java, sửa luôn vài lỗi còn sót:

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
Phiên bản "sau" trên slide ném `new RuntimeException("User is not active")`. Luồng đã phẳng, nhưng người gọi (hay `@RestControllerAdvice`) không phân biệt được lỗi nghiệp vụ với bug, nên không trả được 409 cho "ghế đã đặt" và 500 cho lỗi thật. Dùng exception theo domain (`SeatAlreadyBookedException`) mang dữ liệu có cấu trúc. Thêm nữa: so sánh `== false` hay `== true` với boolean là thừa và dễ gõ nhầm thành `=`; viết `!user.active()`.
:::

### Giảm số cấu trúc người đọc phải giữ trong đầu

Slide tiếp theo lấy từ bài "Write Clean Code to Reduce Cognitive Load" (Google Testing Blog, 2023): vòng `while` chứa `if / else if` và một `if` có `break` (5 cấu trúc, 9 cạnh) khó nhớ hơn vòng lặp gọi một hàm phụ (3 cấu trúc, 5 cạnh) cộng hàm phụ (2 cấu trúc, 4 cạnh). Tổng không giảm nhiều, nhưng **mỗi chỗ** người đọc nhìn vào đều nhỏ hơn. Ví dụ tương tự:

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

Mình chạy hai phiên bản trên 2.000 bộ phòng sinh ngẫu nhiên và so sánh: giống nhau hoàn toàn. Refactor luồng điều khiển nên luôn có phép so sánh tự động như vậy. Hai kỹ thuật hay dùng nữa: tách điều kiện dài thành method có tên (`isEligibleForRefund(order)`), và thay chuỗi `if / else if` trên một biến bằng `switch` dạng biểu thức.

:::til[Cognitive complexity khác cyclomatic complexity]{level=mid}
**Cyclomatic complexity** (McCabe, 1976) đếm số đường đi độc lập: mỗi `if`, `case`, `&&` cộng một. Nó ước **số test cần có**, nhưng chấm `switch` 10 nhánh phẳng ngang với 10 `if` lồng nhau. **Cognitive complexity** (SonarSource, 2017) đo **độ khó đọc**: mỗi cấu trúc cộng một, **cộng thêm theo độ sâu lồng**, còn `else if` và chuỗi `&&` cùng loại chỉ tính một lần. Rule `java:S3776` của Sonar mặc định cảnh báo khi method vượt 15; đặt ngưỡng này trong CI biến "đừng lồng sâu" thành kiểm tra tự động.
:::

## Bài tập

### Bài 1: Đặt lại tên

Đề (tự đặt): đổi tên đoạn sau để không cần comment.

```java
// trả về list user active đã login trong d ngày
List<User> get(List<User> l, int d) {
    List<User> r = new ArrayList<>();
    for (User u : l) if (u.getS() == 1 && u.getLl().isAfter(LocalDate.now().minusDays(d))) r.add(u);
    return r;
}
```

Lời giải:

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

Lời giải:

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

Mình chạy cả hai hàm trên 40 tổ hợp (5 mức subtotal quanh ngưỡng, 2 quốc gia, thành viên hay không, express hay không): giống hệt. Có **một thay đổi hành vi có chủ đích**: giỏ null giờ ném `NullPointerException` thay vì trả `-1`. Giá trị đặc biệt `-1` cho phí là bug chờ xảy ra (ai đó cộng nó vào tổng tiền). Thay đổi kiểu này phải nêu rõ trong PR và tách thành commit riêng, không lẫn vào commit "chỉ refactor".

Toàn bộ code ở mục 5 đến 8 và hai bài tập đã được chạy với JDK 21 kèm các phép kiểm tra tự động.

## Câu hỏi phỏng vấn

### Junior

:::interview[Clean code là gì? Vì sao doanh nghiệp nên quan tâm?]{level=junior}
Là code dễ hiểu và dễ thay đổi. Doanh nghiệp quan tâm vì chi phí mỗi thay đổi: code bẩn rẻ trong vài tuần đầu, sau đó chi phí mỗi tính năng tăng rất nhanh, bug nhiều hơn, ra thị trường chậm hơn. Mục tiêu là giảm công sức con người để xây và bảo trì hệ thống.
:::

:::interview[Đặt tên biến boolean thế nào cho tốt?]{level=junior}
Theo câu hỏi mà giá trị trả lời, thường với `is`, `has`, `can`: `emailVerified`, `hasScope`, `canRefund`. Tránh tên trung tính như `flag`, tránh phủ định (`notDisabled`). Method trả boolean không nên tên `checkX()` vì không rõ `true` nghĩa là gì.
:::

:::interview[Guard clause là gì?]{level=junior}
Kiểm tra trường hợp biên ở đầu hàm và return hoặc ném exception ngay, để happy path nằm cuối hàm không bị thụt lề. Nó thay chuỗi `if / else if / else` lồng nhau và làm hàm đọc từ trên xuống dễ hơn.
:::

### Mid

:::interview[Command Query Separation là gì, có ngoại lệ nào không?]{level=mid}
Một method hoặc đổi trạng thái (command), hoặc trả thông tin (query), không cả hai; gọi query bao nhiêu lần cũng an toàn. Ngoại lệ có chủ đích là thao tác nguyên tử như `putIfAbsent`, `incrementAndGet`, `poll`: tách ra sẽ có race condition giữa lúc hỏi và lúc làm.
:::

:::interview[Ba triệu chứng của độ phức tạp theo Ousterhout là gì?]{level=mid}
Change amplification (thay đổi đơn giản phải sửa nhiều nơi), cognitive load (phải nhớ nhiều thứ mới sửa an toàn), unknown unknowns (không biết mình cần biết gì, tệ nhất). Nguyên nhân là phụ thuộc và sự mơ hồ; thiếu nhất quán là nguồn chính của unknown unknowns.
:::

:::interview[DRY có phải lúc nào cũng đúng?]{level=mid}
Không. DRY là về tri thức chứ không về ký tự: hai đoạn giống nhau nhưng đổi vì hai lý do khác nhau thì không nên gộp, gộp sớm dễ sinh abstraction sai đầy cờ boolean. Thực tế dùng rule of three, còn quy tắc nghiệp vụ và hằng số thì gộp ngay.
:::

:::interview[Làm sao biết một class vi phạm SRP?]{level=mid}
Thử đặt tên: tên tự nhiên nhất là `Manager`, `Helper` hoặc cần chữ "And" thì class làm nhiều việc. Dấu hiệu khác: bị sửa vì nhiều lý do không liên quan, test phải mock quá nhiều, các nhóm method dùng các nhóm field rời nhau.
:::

### Senior

:::interview[Trên slide, để thêm câu lệnh UPDATE người ta cho class mới kế thừa class sinh SELECT. Bạn góp ý thế nào?]{level=senior}
Kế thừa sai nghĩa (UPDATE không phải một loại SELECT) và phá Liskov: chỗ nhận bộ sinh SELECT có thể nhận phải object sinh UPDATE, class con mang theo field không dùng. Thiết kế đúng là các class anh em dưới một abstraction chung; trong Java 21 là `sealed interface SqlStatement` với các `record` và `switch` theo pattern để compiler kiểm tra đủ trường hợp.
:::

:::interview[Cognitive complexity khác cyclomatic complexity thế nào, bạn dùng chúng ra sao?]{level=senior}
Cyclomatic đếm đường đi độc lập, hữu ích để ước số test, nhưng không phân biệt `switch` phẳng với `if` lồng nhau. Cognitive complexity cộng thêm theo độ sâu lồng nên phản ánh độ khó đọc tốt hơn. Mình đặt ngưỡng cognitive complexity (Sonar mặc định 15 cho Java) làm quality gate cho code mới, không bắt sửa toàn bộ code cũ một lúc.
:::

:::interview[Bạn đưa clean code vào một team có codebase cũ thế nào?]{level=senior}
Không viết lại. Đưa vài quy ước vào công cụ (formatter, quality gate chỉ áp cho code mới), để lại code sạch hơn một chút mỗi lần chạm vào, refactor kèm test đặc tả hành vi và tách commit refactor khỏi commit đổi hành vi. Ưu tiên vùng thay đổi nhiều nhất theo lịch sử git, nơi độ phức tạp tốn tiền nhất.
:::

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
| level of abstraction | /ˈlevl əv æbˈstrækʃn/ | mức trừu tượng | "This method mixes business steps with string building." |
| wrong abstraction | /rɒŋ æbˈstrækʃn/ | trừu tượng hoá sai | "Duplication is cheaper than the wrong abstraction." |
| over-engineering | /ˌəʊvər ˌendʒɪˈnɪərɪŋ/ | thiết kế quá mức cần | "An interface with one implementation 'just in case' is over-engineering." |
| sealed interface | /siːld ˈɪntəfeɪs/ | interface giới hạn lớp cài đặt | "A sealed interface lets the compiler check that my switch covers every case." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
