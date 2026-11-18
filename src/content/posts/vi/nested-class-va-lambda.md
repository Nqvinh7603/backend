---
title: "Nested class trong Java: static nested, inner, local, anonymous class và lambda"
description: "Bốn loại nested class và khi nào dùng loại nào, tham chiếu ẩn tới outer gây rò rỉ bộ nhớ, effectively final, anonymous class khác lambda thế nào, record thay nested class, kèm Lab 07 đầy đủ, builder và bài tìm rò rỉ bộ nhớ."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [nested-class, inner-class-memory-leak, anonymous-class, lambda, effectively-final]
---

> Cụm bài **Enum và nested class**: [1. Enum là một class](/posts/enum-va-nested-class) · [2. Enum ở production](/posts/enum-trong-database-va-api) · **3. Nested class và lambda**

Nested class thường bị xem là cách gom code cho gọn, nhưng chọn sai loại có hệ quả thật: một inner class đăng ký làm listener có thể giữ cả một object 50 MB không bao giờ được thu hồi. Phần này nói về bốn loại nested class (static nested, inner, local, anonymous), tham chiếu ẩn tới outer object, quy tắc effectively final, khác biệt thật sự giữa anonymous class và lambda, và khi nào record hay sealed interface thay thế được chúng.

Bài tập gồm Lab 07 của tài liệu Hỏi Dân IT với lời giải đầy đủ. Không bắt buộc đọc [phần 1](/posts/enum-va-nested-class) trước: enum `OrderStatus` dùng trong bài tập được viết lại đầy đủ ở đây. Code dùng Java 21.

## 1. Nested class: bốn loại

Java cho phép khai báo class bên trong class khác. Có bốn loại, khác nhau ở chỗ có gắn với một instance của outer class hay không và phạm vi sử dụng:

| Loại | Khai báo ở đâu | Gắn với outer instance | Truy cập được | Dùng điển hình |
| --- | --- | --- | --- | --- |
| Static nested class | Trong thân class, có `static` | Không | Static member của outer (kể cả `private`) | Builder, node của cấu trúc dữ liệu, DTO phụ |
| Inner class | Trong thân class, không `static` | Có (`Outer.this`) | Mọi member của outer instance | Iterator của collection, view lên dữ liệu outer |
| Local class | Trong method/khối lệnh, có tên | Có, nếu ở ngữ cảnh non-static | Outer + biến cục bộ effectively final | Helper dùng nhiều lần trong một method |
| Anonymous class | Ngay trong biểu thức `new`, không tên | Có, nếu ở ngữ cảnh non-static | Như local class | Implement một interface/class một lần |

Record, enum và interface khai báo lồng (kể cả trong method, từ Java 16) đều **ngầm là static**.

```mermaid
flowchart TD
  A["Cần một kiểu phụ cho class này"] --> B{"Chỉ là một hàm của interface có 1 method?"}
  B -->|Có| L["Lambda hoặc method reference"]
  B -->|Không| C{"Cần đọc state của một outer instance cụ thể?"}
  C -->|Không| D{"Là dữ liệu bất biến?"}
  D -->|Có| R["Record lồng (ngầm static)"]
  D -->|Không| S["Static nested class"]
  C -->|Có| E{"Chỉ dùng trong một method?"}
  E -->|Không| I["Inner class"]
  E -->|"Có, dùng 1 lần"| AN["Anonymous class"]
  E -->|"Có, dùng nhiều lần"| LC["Local class"]
```

Mặc định là **static nested**; chỉ bỏ `static` khi thật sự cần outer instance.

### 1.1. Static nested class

Static nested class chỉ là một class top-level được đặt trong namespace của class khác. Nó không giữ tham chiếu tới outer instance, nhưng truy cập được member `private` của outer (và ngược lại). Ví dụ kinh điển là Builder:

```java
public final class HttpCall {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;

    private HttpCall(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.timeout = b.timeout;
    }

    public static Builder to(String url) { return new Builder(url); }

    public static final class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(5);

        private Builder(String url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String method) { this.method = method; return this; }
        public Builder header(String name, String value) { headers.put(name, value); return this; }
        public Builder timeout(Duration timeout) { this.timeout = timeout; return this; }
        public HttpCall build() { return new HttpCall(this); }
    }
}

HttpCall call = HttpCall.to("https://api.example.com/orders")
        .method("POST")
        .header("Content-Type", "application/json")
        .build();
```

Builder phải là static: lúc dùng builder thì chưa có `HttpCall` nào để làm outer instance. Các ví dụ khác trong JDK: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

### 1.2. Inner class và tham chiếu ẩn tới outer

Inner class (non-static) gắn với một instance của outer. Phải có outer object mới tạo được inner object, và bên trong inner class có thể dùng field của outer như của chính mình:

```java
public class Playlist {
    private final List<String> songs = new ArrayList<>();
    private int version;

    public class Cursor {
        private int index;
        private final int expectedVersion = version;   // đọc field của outer

        public String next() {
            if (version != expectedVersion) throw new ConcurrentModificationException();
            return songs.get(index++);                 // tương đương Playlist.this.songs
        }
    }
}

Playlist playlist = new Playlist();
Playlist.Cursor cursor = playlist.new Cursor();        // cú pháp outer.new Inner()
```

Để làm được điều đó, compiler thêm vào inner class một field ẩn, `final Playlist this$0`, và một tham số ẩn cho constructor. Mỗi `Cursor` giữ một tham chiếu mạnh tới `Playlist` đã tạo ra nó. Đây chính là cách `ArrayList.iterator()` hoạt động (`ArrayList.Itr` là inner class), và là trường hợp dùng inner class đúng: object phụ chỉ có nghĩa khi gắn với object chính.

Từ Java 16, inner class được phép khai báo static member (trước đó là lỗi biên dịch).

:::pitfall[Inner class và lambda giữ tham chiếu ẩn tới outer object, gây rò rỉ bộ nhớ]{level=senior}
Mỗi instance inner class (và anonymous class, và lambda có dùng `this` hay field) giữ một tham chiếu mạnh tới outer object. Nếu object phụ đó được đưa vào một nơi sống lâu, như listener đăng ký vào event bus tĩnh, task trong executor chạy mãi, entry trong cache, thì outer object (cùng mọi thứ nó giữ) không bao giờ được GC thu hồi. Thử nghiệm: một `ReportJob` giữ buffer 50 MB, đăng ký một inner class listener có tăng biến đếm `handled++`; tạo 100 job với `-Xmx512m` là `OutOfMemoryError`. Sửa bằng cách đổi listener thành static nested class chỉ nhận đúng thứ nó cần (một `AtomicInteger`), và luôn huỷ đăng ký khi job kết thúc. Heap dump sẽ cho thấy đường giữ dạng `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.
:::

:::til[Từ JDK 18, javac bỏ field `this$0` nếu inner class không dùng tới outer]{level=senior}
Trước JDK 18, mọi inner class và anonymous class trong ngữ cảnh non-static đều có field `this$0`, kể cả khi không dùng. Từ JDK 18 (JDK-8271623), javac chỉ giữ field đó khi thân class thật sự dùng tới outer instance; ngoại lệ là class `Serializable`, vẫn luôn giữ. Kiểm tra bằng `Inner.class.getDeclaredFields()`: inner class trống không có `this$0`, nhưng chỉ cần thân class đọc một field của outer là nó xuất hiện. Vì vậy một anonymous `HashMap` (vốn Serializable) trong method non-static vẫn luôn giữ outer. Đừng dựa vào tối ưu này để tránh rò rỉ; mặc định vẫn là dùng static nested.
:::

### 1.3. Local class

Local class được khai báo trong một method hoặc khối lệnh, có tên, chỉ dùng được trong phạm vi đó. Nó đọc được field của outer và các biến cục bộ **effectively final**:

```java
void exportReport(List<Order> orders, String tenant) {
    class Row {
        final String id;
        final String amount;
        Row(Order o) {
            this.id = tenant + "-" + o.id();            // dùng biến cục bộ của method
            this.amount = o.total().toPlainString();
        }
        String toCsv() { return id + "," + amount; }
    }
    orders.stream().map(Row::new).map(Row::toCsv).forEach(System.out::println);
}
```

Local class ít gặp trong code hiện đại, vì phần lớn trường hợp đã có lambda hoặc **local record** thay thế. Lưu ý: local record, local enum và local interface (Java 16+) ngầm là static, nên **không** đọc được biến cục bộ hay `this` của method bao quanh; viết `record R(int v) { String show() { return prefix + v; } }` với `prefix` là biến cục bộ là lỗi biên dịch. Muốn dùng giá trị đó, truyền nó vào làm component của record.

### 1.4. Anonymous class

Anonymous class khai báo và tạo instance trong cùng một biểu thức, không có tên. Nó có thể implement một interface hoặc extends một class (kể cả abstract class), có field và nhiều method:

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Trước Java 8, đây là cách duy nhất để truyền "một hàm" đi. Ngày nay, với interface chỉ có một abstract method, lambda thay thế gần như hoàn toàn. Anonymous class còn chỗ đứng khi cần extends một abstract class, implement interface nhiều method, hoặc cần state riêng.

:::pitfall[Double brace initialization tạo một anonymous subclass giữ outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` trông như cú pháp khởi tạo đặc biệt, nhưng thực ra là **anonymous subclass** của `HashMap` với một instance initializer. Hệ quả: mỗi chỗ dùng sinh ra một class mới (`Outer$1`, `Outer$2`...), `getClass()` không còn là `HashMap`, và vì `HashMap` là `Serializable` nên trong method non-static, object luôn giữ field `this$0` trỏ tới outer object, kể cả từ JDK 18. Trả map đó ra ngoài hay đưa vào cache là giữ luôn outer. Dùng `Map.of(...)`, `List.of(...)` (bất biến) hoặc tạo map rồi `put` bình thường.
:::

## 2. Effectively final: vì sao lambda và anonymous class chỉ đọc được biến cục bộ "gán một lần"

Lambda, anonymous class và local class chỉ được dùng biến cục bộ là `final` hoặc **effectively final** (không bị gán lại sau khi khởi tạo). Lý do nằm ở cách chúng được cài đặt: biến cục bộ sống trên stack của method, còn lambda có thể chạy sau khi method đã return, thậm chí trên thread khác. Vì vậy compiler **sao chép giá trị** của biến vào object lambda (thành field hoặc tham số ẩn). Nếu cho phép gán lại biến sau đó, bản sao và bản gốc sẽ lệch nhau; Java chọn cấm luôn để không ai phải đoán.

```java
int count = 0;
Runnable r = () -> count++;   // lỗi: local variables referenced from a lambda expression
                              //      must be final or effectively final
```

Quy tắc này chỉ áp dụng cho **biến cục bộ**. Field của object thì đọc ghi thoải mái, vì lambda giữ `this` chứ không sao chép field. Xem thêm ví dụ cơ bản ở [Java cơ bản phần 2](/posts/java-co-ban-phan-2).

:::pitfall[Lách effectively final bằng mảng một phần tử hay `AtomicInteger` thường là sai thiết kế]{level=mid}
Mẹo `int[] counter = {0}; list.forEach(x -> counter[0]++);` biên dịch được vì biến `counter` không bị gán lại, chỉ nội dung mảng đổi. Nhưng nó đưa state mutable dùng chung vào lambda: với `parallelStream()` hay khi lambda chạy trên executor, `counter[0]++` là race condition và kết quả sai mà không có lỗi gì. Với stream, hãy dùng thao tác gộp có sẵn (`count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`). Nếu thật sự cần biến đếm dùng chung giữa các thread, dùng `AtomicInteger`/`LongAdder` một cách có chủ đích, không phải như một mẹo để qua compiler. Xem thêm về race condition ở [bài thread và concurrency](/posts/race-condition-volatile-deadlock).
:::

## 3. Anonymous class và lambda khác nhau thế nào

Lambda không phải là "cú pháp ngắn của anonymous class". Hai thứ khác nhau ở ngữ nghĩa lẫn cách JVM chạy:

| Khía cạnh | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | Chính object anonymous class | Object của class bao quanh (lexical scope) |
| Target | Interface bất kỳ hoặc class (kể cả abstract) | Chỉ functional interface (một abstract method) |
| State, nhiều method | Có field, nhiều method, initializer | Không có field riêng |
| Phạm vi tên biến | Scope mới, được khai báo trùng tên biến bên ngoài (shadowing) | Cùng scope với method bao quanh, khai báo trùng tên là lỗi |
| Biên dịch | Một file `.class` riêng (`Outer$1.class`) cho mỗi chỗ khai báo | Thân lambda thành private method trong class bao quanh; class thật được sinh lúc runtime qua `invokedynamic` + `LambdaMetafactory` |
| Instance | Mỗi lần biểu thức chạy là một object mới | Lambda không capture gì thường được dùng lại một instance (chi tiết cài đặt của HotSpot, không được đặc tả); lambda có capture tạo object mới |
| Giữ outer | Luôn có nếu dùng outer (và luôn có nếu class Serializable) | Chỉ khi thân lambda dùng `this`, field hoặc method instance |
| Serialization | Serializable nếu kiểu cha Serializable, kéo theo cả outer | Chỉ khi target type Serializable (`(Runnable & Serializable) () -> ...`); dạng serialize phụ thuộc tên method do compiler sinh, rất dễ vỡ, không nên dùng |

Khác biệt về `this` thấy rõ nhất khi chạy thử:

```java
class Demo {
    void run() {
        Runnable anon = new Runnable() {
            public void run() { System.out.println(this.getClass().getName()); }   // Demo$1
        };
        Runnable lambda = () -> System.out.println(this.getClass().getName());     // Demo
        anon.run();
        lambda.run();
    }
}
```

Về hiệu năng: anonymous class tốn chi phí load một class riêng cho mỗi chỗ khai báo (ứng dụng có hàng nghìn anonymous class sẽ thấy rõ thời gian khởi động và metaspace). Lambda tốn một lần bootstrap `invokedynamic` ở lần chạy đầu tiên, sau đó rẻ. Trong code nghiệp vụ thông thường, chênh lệch này không đáng để chọn theo hiệu năng; chọn theo ngữ nghĩa.

:::tradeoff[Anonymous class hay lambda]{level=mid}
- **Lambda**: mặc định cho mọi functional interface. Ngắn, `this` trỏ về class bao quanh như người đọc mong đợi, không sinh class file, không capture outer nếu không dùng.
- **Anonymous class**: khi cần extends một (abstract) class, implement interface có nhiều abstract method, cần field riêng (ví dụ một bộ đếm của chính handler), hoặc cần `this` trỏ vào chính handler (tự huỷ đăng ký bằng `bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): khi lambda chỉ gọi đúng một method có sẵn; đọc dễ hơn cả lambda.
- Khi logic dài hơn vài dòng, đừng nhồi vào lambda hay anonymous class: tách thành method có tên, hoặc một class riêng có thể test độc lập.
:::

## 4. Khi nào dùng record và sealed interface thay vì nested class hay enum

Nhiều nested class trong code Java cũ chỉ là "cái túi dữ liệu": vài field `private final`, constructor, getter, `equals`/`hashCode`. Từ Java 16, việc đó là của **record**:

```java
public class PricingService {
    // Thay cho một static nested class 30 dòng
    record Quote(String sku, BigDecimal unitPrice, int quantity) {
        Quote {
            if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        }
        BigDecimal total() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
    }
}
```

Hướng dẫn chọn nhanh:

- Dữ liệu bất biến, so sánh theo giá trị: **record** (lồng trong class nếu chỉ class đó dùng, hoặc local record trong method).
- Tập giá trị cố định, cùng hình dạng: **enum**.
- Tập trường hợp cố định, mỗi trường hợp mang dữ liệu riêng: **sealed interface + record**.
- Object có state thay đổi và hành vi, không phụ thuộc outer instance: **static nested class** (hoặc class top-level nếu được dùng rộng).
- Object phụ gắn chặt với một outer instance, như iterator hay view: **inner class**.
- Hàm truyền đi một lần: **lambda** hoặc method reference.

## Bài tập

### 1. Lab 07: bốn loại nested class trong một đơn hàng (và chỗ nào nên sửa)

**Đề (diễn giải):** class `Order` có id và trạng thái. Trong method xử lý đơn, dùng một local class để log; một inner class giữ tên và số điện thoại khách, in kèm trạng thái đơn; một static nested class tính chiết khấu theo trạng thái (đang giao 10%, đã giao/đã huỷ 0%, còn lại 5%); và trong `main`, một anonymous `Runnable` in ra đơn đang được xử lý ở trạng thái nào. Enum trạng thái có mô tả tiếng Việt và method cho biết đó có phải trạng thái cuối (đã giao hoặc đã huỷ) không.

**Lời giải:** một file chạy được bằng `java Lab07.java`. Cuối `main` có thêm hai dòng để thấy cú pháp `outer.new Inner()` từ bên ngoài và bảng chiết khấu của mọi trạng thái.

```java
import java.math.BigDecimal;

public class Lab07 {
    enum OrderStatus {
        PENDING("Chờ xác nhận"),
        SHIPPED("Đang giao hàng"),
        DELIVERED("Đã giao"),
        CANCELLED("Đã huỷ");

        private final String label;

        OrderStatus(String label) { this.label = label; }

        String label() { return label; }

        boolean isFinal() { return this == DELIVERED || this == CANCELLED; }
    }

    static class Order {
        private final String id;
        private OrderStatus status;
        private final CustomerInfo customer;

        Order(String id, OrderStatus status, String name, String phone) {
            this.id = id;
            this.status = status;
            this.customer = new CustomerInfo(name, phone);   // trong outer thì không cần this.new
        }

        class CustomerInfo {                                   // inner: đọc status của outer
            private final String name;
            private final String phone;
            CustomerInfo(String name, String phone) { this.name = name; this.phone = phone; }
            void printInfo() {
                System.out.println("Customer: " + name + " - " + phone + " | order status: " + status.label());
            }
        }

        static class DiscountHelper {                          // static nested: không cần outer
            private DiscountHelper() {}
            static BigDecimal discountRate(OrderStatus status) {
                return switch (status) {
                    case SHIPPED -> new BigDecimal("0.10");
                    case DELIVERED, CANCELLED -> BigDecimal.ZERO;
                    case PENDING -> new BigDecimal("0.05");
                };
            }
        }

        void process() {
            class Logger {                                     // local class: đọc id của outer
                void log(String message) { System.out.println("[LOG] order " + id + " - " + message); }
            }
            Logger logger = new Logger();
            logger.log("start processing, status: " + status.label());
            customer.printInfo();
            System.out.println("Discount: "
                + DiscountHelper.discountRate(status).movePointRight(2).stripTrailingZeros().toPlainString() + "%");
            System.out.println("Final status: " + status.isFinal());
        }

        String id() { return id; }
        OrderStatus status() { return status; }
    }

    public static void main(String[] args) {
        Order order = new Order("A001", OrderStatus.PENDING, "Lan", "0900000000");
        order.process();

        Runnable task = new Runnable() {                       // anonymous class
            @Override
            public void run() {
                System.out.println("Order " + order.id() + " is being processed in status: " + order.status().label());
            }
        };
        task.run();

        Order.CustomerInfo other = order.new CustomerInfo("Minh", "0911111111");   // tạo inner từ bên ngoài: outer.new
        other.printInfo();
        for (OrderStatus s : OrderStatus.values()) {
            System.out.println(s + " -> " + Order.DiscountHelper.discountRate(s));
        }
    }
}
```

```text
[LOG] order A001 - start processing, status: Chờ xác nhận
Customer: Lan - 0900000000 | order status: Chờ xác nhận
Discount: 5%
Final status: false
Order A001 is being processed in status: Chờ xác nhận
Customer: Minh - 0911111111 | order status: Chờ xác nhận
PENDING -> 0.05
SHIPPED -> 0.10
DELIVERED -> 0
CANCELLED -> 0
```

Code chạy đúng, nhưng là bài tập cú pháp. Nếu review như code thật, mình sẽ sửa:

- **Tỷ lệ chiết khấu** là thuộc tính của trạng thái, nên đưa vào enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) thay vì một helper class với switch. Switch exhaustive ở trên ít ra cũng bắt thiếu hằng lúc build; một chuỗi `if` với `else` trả 5% thì không. Dùng `BigDecimal` chứ không `double` cho tiền.
- **`CustomerInfo`** không cần đọc trạng thái đơn để tồn tại: khách hàng là dữ liệu bất biến, nên là `record CustomerInfo(String name, String phone)`; việc in kèm trạng thái là việc của `Order`. Inner class ở đây khiến mỗi `CustomerInfo` giữ ngầm một `Order`.
- **Local class `Logger`** nên là một logger thật (SLF4J) dạng field `private static final`.
- **Anonymous `Runnable`** viết lại bằng lambda: `Runnable task = () -> System.out.println(...);`. Biến `order` là effectively final nên capture được.

### 2. Builder bằng static nested class có validation

**Đề:** viết class bất biến mô tả một lời gọi HTTP (url bắt buộc, method mặc định GET, header, timeout mặc định 5 giây) với builder; builder phải chặn timeout không dương và chặn request GET khai báo `Content-Type`.

**Lời giải:** dùng class `HttpCall` ở mục 1.1, thêm validation vào builder. Kiểm tra từng tham số ngay trong setter (lỗi sớm, rõ ràng), kiểm tra ràng buộc giữa nhiều field trong `build()`.

```java
public Builder timeout(Duration timeout) {
    if (timeout.isNegative() || timeout.isZero()) throw new IllegalArgumentException("timeout must be > 0");
    this.timeout = timeout;
    return this;
}

public HttpCall build() {
    if (method.equals("GET") && headers.containsKey("Content-Type")) {
        throw new IllegalStateException("GET request should not declare a body type");
    }
    return new HttpCall(this);
}
```

Vì sao static: builder tồn tại trước `HttpCall`, nên không thể có outer instance. Constructor `HttpCall(Builder)` là `private`, chỉ builder gọi được (nested class truy cập được member private của outer). `Map.copyOf` trong constructor đảm bảo sửa builder sau khi `build()` không làm thay đổi object đã tạo.

### 3. Tìm và sửa rò rỉ bộ nhớ

**Đề:** một job sinh báo cáo giữ buffer lớn, đăng ký một listener là inner class vào event bus tĩnh để đếm số sự kiện. Sau vài giờ chạy, service bị `OutOfMemoryError`. Giải thích và sửa.

**Lời giải:** inner class `OnPriceChanged` dùng field `handled` của outer nên có `this$0` trỏ tới `ReportJob`. Event bus tĩnh giữ listener mãi mãi, nên mọi `ReportJob` (cùng buffer 50 MB) không bao giờ được thu hồi. Đổi sang lambda `e -> handled++` cũng không cứu được vì lambda đó vẫn capture `this`. Sửa hai tầng: listener không giữ outer, và luôn huỷ đăng ký.

```java
static final class EventBus {
    private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

    static Runnable subscribe(Consumer<String> listener) {
        LISTENERS.add(listener);
        return () -> LISTENERS.remove(listener);           // trả về cách huỷ đăng ký
    }
}

static class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {   // static: không có this$0
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override
    public void close() { if (unsubscribe != null) unsubscribe.run(); }
}

try (ReportJob job = new ReportJob()) {
    job.start();
    // ...
}
```

Mình đã chạy bản lỗi với `-Xmx512m`: tạo 100 job là `OutOfMemoryError`. Bản sửa chỉ giữ lại listener nhỏ và `AtomicInteger`, buffer được thu hồi. Trong thực tế, tìm loại lỗi này bằng heap dump (`jcmd <pid> GC.heap_dump`) rồi xem "path to GC roots" của object bị giữ trong Eclipse MAT hoặc IntelliJ.

## Câu hỏi phỏng vấn

### Junior

:::interview[Static nested class và inner class khác nhau thế nào?]{level=junior}
Static nested class không gắn với instance nào của outer: tạo bằng `new Outer.Nested()`, chỉ dùng được static member của outer. Inner class gắn với một outer instance: tạo bằng `outer.new Inner()`, dùng được mọi field của outer, và giữ một tham chiếu ẩn tới outer object. Mặc định nên dùng static nested, chỉ dùng inner khi thật sự cần state của outer.
:::

:::interview[Tạo object inner class từ bên ngoài outer class thế nào? Local class khác anonymous class ở đâu?]{level=junior}
Từ bên ngoài phải có một outer object: `Order.CustomerInfo c = order.new CustomerInfo(...)`; trong method instance của outer chỉ cần `new CustomerInfo(...)` (ngầm là `this.new`). Local class có tên, khai báo trong method, có constructor và dùng lại được nhiều lần trong method đó. Anonymous class không có tên, khai báo và tạo instance trong cùng một biểu thức, chỉ dùng một lần, không có constructor riêng (dùng instance initializer), và chỉ extends một class hoặc implement một interface.
:::

### Mid

:::interview[Trong lambda và trong anonymous class, `this` trỏ tới đâu?]{level=mid}
Trong anonymous class, `this` là chính object của anonymous class đó. Trong lambda, `this` là object của class bao quanh, vì lambda không tạo scope mới (cũng vì thế lambda không được khai báo biến trùng tên biến cục bộ bên ngoài). Hệ quả thực tế: muốn handler tự huỷ đăng ký bằng `unsubscribe(this)` thì cần anonymous class; còn `toString()` gọi trong lambda là của class bao quanh.
:::

:::interview[Vì sao biến cục bộ dùng trong lambda phải effectively final?]{level=mid}
Lambda có thể chạy sau khi method đã return, hoặc trên thread khác, trong khi biến cục bộ nằm trên stack của method. Nên compiler sao chép giá trị biến vào lambda. Nếu cho phép gán lại biến, bản sao và bản gốc sẽ lệch nhau và dễ sinh race condition; Java cấm để tránh điều đó. Field của object thì không bị giới hạn vì lambda giữ `this`. Lách bằng mảng một phần tử biên dịch được nhưng thường là sai thiết kế; với stream nên dùng `reduce`/collector.
:::

:::interview[Vì sao Builder thường là static nested class?]{level=mid}
Builder tồn tại **trước** object nó tạo ra, nên không thể có outer instance để gắn vào; viết thành inner class thì phải có sẵn một object mới tạo được builder, vô lý. Là nested class, builder truy cập được constructor `private` của outer, nên chỉ builder tạo được object và mọi bước validation đi qua nó. Nó nằm trong namespace của outer (`HttpCall.Builder`), và vì là static nên không giữ tham chiếu ẩn tới object nào.
:::

### Senior

:::interview[Mô tả một tình huống inner class hoặc lambda gây rò rỉ bộ nhớ trong backend, và cách bạn tìm ra nó.]{level=senior}
Ví dụ: một service tạo object xử lý báo cáo giữ dữ liệu lớn, rồi đăng ký một inner class hay lambda (có dùng field của object đó) làm listener vào event bus tĩnh, hoặc submit vào một scheduled executor chạy định kỳ mà không huỷ. Listener giữ `this$0` hoặc `this`, nên object lớn không bao giờ được GC. Triệu chứng là heap sau mỗi full GC tăng dần, cuối cùng OOM. Tìm bằng heap dump, xem dominator tree và path to GC roots: thấy chuỗi `static field -> listener -> this$0 -> object lớn`. Sửa: listener là static nested class chỉ giữ thứ nó cần, luôn huỷ đăng ký (trả về handle `AutoCloseable`), hoặc dùng tham chiếu yếu khi phù hợp.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| nested class | /ˈnestɪd klæs/ | class lồng | "I default to a static nested class unless I really need the outer instance." |
| inner class | /ˈɪnər klæs/ | class lồng non-static | "An inner class keeps an implicit reference to its enclosing instance." |
| enclosing instance | /ɪnˈkloʊzɪŋ ˈɪnstəns/ | object bao ngoài | "The iterator needs the enclosing instance to read the list's elements." |
| anonymous class | /əˈnɑːnɪməs klæs/ | class vô danh | "I'd only use an anonymous class if I need state or to extend an abstract class." |
| effectively final | /ɪˈfektɪvli ˈfaɪnl/ | gán đúng một lần | "Captured local variables must be effectively final." |
| capture | /ˈkæptʃər/ | giữ lại (biến) trong closure | "This lambda captures `this`, so it keeps the whole service alive." |
| memory leak | /ˈmeməri liːk/ | rò rỉ bộ nhớ | "The static listener list caused a memory leak through the inner class." |
| path to GC roots | /pæθ tə ˌdʒiː ˈsiː ruːts/ | đường giữ object từ GC root | "The heap dump showed the path to GC roots going through `this$0`." |

---

Ghi chép dựa trên tài liệu Java Core của Hỏi Dân IT và kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.
