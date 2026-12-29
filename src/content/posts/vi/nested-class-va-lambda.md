---
title: "Nested class và lambda: tham chiếu ẩn tới outer, effectively final và chọn loại nào"
description: "Mỗi job giữ 50 MB và để lại một listener chỉ có một dòng. Tới job thứ 10 thì hết bộ nhớ, dù job nào cũng chạy xong. Lần theo tham chiếu ẩn trong inner class để biết khi nào viết static class, khi nào dùng lambda."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [nested-class, inner-class-memory-leak, anonymous-class, lambda, effectively-final]
---

> Cụm bài **Enum và nested class**: [1. Enum là một class](/posts/enum-va-nested-class) · [2. Enum ở production](/posts/enum-trong-database-va-api) · **3. Nested class và lambda**

:::summary
Inner class dùng tới dữ liệu của object bao quanh thì giữ một tham chiếu ẩn tới object đó, và lambda cũng vậy. Đưa một thứ như thế vào chỗ sống lâu thì cả object bên ngoài không được dọn khỏi bộ nhớ. Mặc định cứ viết `static class`, và đã đăng ký ở đâu thì phải có lúc huỷ đăng ký ở đó.
:::

::::sheet
### Bốn loại nested class trong Java
Các loại khác nhau ở phạm vi dùng và việc có gắn với object của class ngoài (outer) không. Mặc định nên chọn **static nested class**.

| Loại | Gắn với outer | Thường dùng cho |
| --- | --- | --- |
| Static nested | không | Builder, node, DTO phụ |
| Inner | có | iterator đọc dữ liệu của outer |
| Local | có, nếu method không static | class phụ trong một method |
| Anonymous | có, nếu method không static | class chỉ dùng một lần |

### Chọn lambda, record, static nested hay inner class
Bạn chọn theo các câu hỏi trong sơ đồ. Record, enum và interface lồng luôn là static.

```mermaid
flowchart TD
  A["Cần một kiểu phụ"] --> B{"Chỉ là một hàm?"}
  B -->|có| L["Lambda, method reference"]
  B -->|không| C{"Cần state của outer?"}
  C -->|không| D{"Dữ liệu bất biến?"}
  D -->|có| R["Record lồng"]
  D -->|không| S["Static nested"]
  C -->|có| I["Inner hoặc anonymous"]
```

### Tham chiếu ẩn this$0 gây rò rỉ bộ nhớ
Inner class, anonymous class và lambda dùng dữ liệu của outer thì giữ **tham chiếu ẩn** tới outer. Chúng còn được giữ thì GC không dọn được outer.

- Compiler thêm field ẩn `this$0` vào inner class
- Listener nằm trong danh sách `static` giữ luôn outer
- Mỗi job giữ 50 MB, `-Xmx512m` thì hết bộ nhớ ở job thứ 10
- Sửa bằng static nested class và huỷ đăng ký khi xong

### Biến effectively final trong lambda
Lambda giữ bản sao giá trị của biến cục bộ. Java bắt biến đó là **effectively final**, tức chỉ gán một lần, để bản sao không lệch bản gốc.

```java
int count = 0;
Runnable r = () -> count++;  // lỗi biên dịch
// field thì được: lambda giữ this
// stream: dùng count(), sum(), reduce
```

### So sánh lambda và anonymous class
Hai cách viết khác nhau ở `this`, kiểu tạo được và field riêng.

| Khía cạnh | Anonymous | Lambda |
| --- | --- | --- |
| `this` | chính nó (`Demo$1`) | object của class ngoài |
| Tạo được | interface, class không final | functional interface |
| Field riêng | có | không |

### Ghi nhớ
- Builder luôn là static nested class.
- Dữ liệu không đổi thì dùng record.
- Số trường hợp cố định thì dùng sealed interface và record.
- Lambda dài hơn vài dòng thì tách thành method có tên.
### Điểm phỏng vấn
- Static nested khác inner thế nào? → Inner class gắn với một object của class ngoài.
- Vì sao lambda cần effectively final? → Vì nó giữ bản sao giá trị của biến cục bộ.
- `this` trong lambda là gì? → Là object của class ngoài.
### Lỗi thường gặp
- Double brace initialization tạo anonymous class có thể giữ cả outer.
- Đếm bằng `int[]` trong `parallelStream()` thì có thể sai.
- Quên `static` ở nested class không cần outer.
::::

Service tạo báo cáo chạy được vài phút thì chết với `OutOfMemoryError: Java heap space`. Nó được cấp 512 MB bộ nhớ (`-Xmx512m`), mỗi job cần 50 MB, và các job chạy lần lượt. Job nào cũng xong, ra kết quả đúng. Vậy mà tới job thứ 10 là hết bộ nhớ, như thể chín job trước chưa hề kết thúc.

## Inner class giữ tham chiếu ẩn this$0 tới object ngoài

Trong lúc chạy, job muốn đếm số lần giá thay đổi. Nó đăng ký một listener, tức một object được gọi mỗi khi có sự kiện:

```java
class ReportJob {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private int handled;

    class OnPriceChanged implements Consumer<String> {
        @Override public void accept(String event) { handled++; }
    }

    void start() { EventBus.subscribe(new OnPriceChanged()); }
}
```

`EventBus` giữ các listener trong một danh sách `static`, và danh sách này sống tới khi tắt chương trình. Mười listener, mỗi cái một dòng code, trông không tốn bao nhiêu bộ nhớ.

Java dọn bộ nhớ bằng garbage collector (GC): object nào không còn ai trỏ tới thì bị dọn. Muốn biết ai còn giữ `ReportJob`, chụp bộ nhớ ra file (heap dump) rồi lần theo các tham chiếu. Kết quả là `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

```mermaid
flowchart LR
  G["static LISTENERS<br/>(sống mãi)"] --> L["listener<br/>inner class"]
  L -->|"this$0"| J["ReportJob"]
  J --> B["buffer 50 MB"]
```

Bạn không hề viết field nào tên `this$0`. `OnPriceChanged` là inner class: nó nằm trong một class khác và không có chữ `static`. Nó gọi được `handled++`, mà `handled` thuộc về một `ReportJob` cụ thể, nên nó phải nhớ đó là job nào. Compiler lo việc ấy bằng cách thêm một field ẩn trỏ ra object bên ngoài. Vậy là danh sách giữ listener, listener giữ job, và job giữ 50 MB. (Từ JDK 18, inner class không đụng gì tới bên ngoài thì compiler bỏ field này, nhưng chỉ cần đọc một field là compiler lại thêm vào.)

## Sửa rò rỉ bộ nhớ bằng static nested class và close()

Listener chỉ cần bộ đếm, nên mình đưa cho nó đúng bộ đếm đó:

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }
    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }
}
```

Có chữ `static`, `OnPriceChanged` thành static nested class. Nó vẫn nằm trong `ReportJob` cho dễ tìm nhưng không còn field ẩn nào. Muốn đếm thì phải nhận bộ đếm qua constructor. Bộ đếm giờ là một object `AtomicInteger` riêng, job và listener cùng trỏ tới nó, và chỉ mỗi nó bị giữ lại.

Phần còn lại phải sửa là `close()`. `subscribe` trả về một hàm huỷ đăng ký, xong việc thì gọi. Bỏ qua bước này thì listener vẫn chất đống trong danh sách, chỉ là mỗi cái nhỏ hơn. `AutoCloseable` cho phép viết `try (var job = new ReportJob()) { … }`, Java sẽ tự gọi `close`. Chạy lại với 100 job, vẫn 512 MB, thì job nào cũng xong và không hết bộ nhớ.

Khi duyệt code, mình tìm các chữ `subscribe`, `addListener`, `scheduleAtFixedRate` rồi xem có chỗ huỷ tương ứng không. Đa số rò rỉ bộ nhớ kiểu này tìm được bằng cách đó.

## Lambda giữ this và chỉ nhận biến effectively final

Lambda là cách viết một hàm ngắn ngay tại chỗ, như `event -> counter.incrementAndGet()`. Nó chỉ giữ những gì nó dùng. Nhưng dùng tên một field cũng là dùng `this`, vì `handled` thật ra là `this.handled`. Lúc đó lambda giữ cả object, không khác inner class.

Biến khai báo trong method thì Java làm kiểu khác:

```java
int count = 0;
Runnable r = () -> count++;
// error: local variables referenced from a lambda expression must be final or effectively final
```

Lambda có thể chạy sau khi method đã kết thúc và biến `count` không còn. Vì vậy Java chép giá trị của biến vào lambda. Cho sửa thì bản chép và bản gốc lệch nhau, nên Java yêu cầu biến đó chỉ được gán đúng một lần, gọi là effectively final. Cần đếm thì dùng `AtomicInteger`: biến vẫn trỏ tới một object, chỉ con số bên trong object đó thay đổi.

## Chọn static nested class, record, lambda hay inner class

Trước hết hãy hỏi class lồng có cần object bên ngoài không. Phần lớn là không, viết `static class`. Builder luôn thuộc loại này, vì lúc gọi builder thì object cần tạo chưa tồn tại. Nếu chỉ giữ vài giá trị không đổi thì `record` gọn hơn, và record đặt trong class khác vốn đã là static.

Chỉ cần một hàm thì dùng lambda. Bạn sẽ còn gặp anonymous class, kiểu `new Runnable() { … }`, trong code cũ. Nó giữ object bên ngoài như inner class, giờ chỉ đáng dùng khi phải viết nhiều method cùng lúc. Còn inner class không `static` thì dùng khi object của nó chỉ tồn tại cùng lúc với object bên ngoài, như iterator đang duyệt chính danh sách đó.

## Bài tập

### Bài 1: Kiểm tra lambda có còn giữ object ngoài

AI thay inner class ở đầu bài bằng lambda và ghi: "lambda không giữ object bên ngoài nên hết rò rỉ". Có đúng không? Nghĩ ra một test để chứng minh.

```java
void start() {
    EventBus.subscribe(e -> { if (e.startsWith("PRICE")) handled.incrementAndGet(); });
}
```

::::deep[Lời giải Bài 1]
Sai. Lambda đọc field `handled` nên giữ `this`, tức là giữ cả `ReportJob` và 50 MB của nó. Cũng không có chỗ nào huỷ đăng ký.

Test: tạo job, gọi `start()`, giữ nó bằng một `WeakReference<ReportJob>` (loại tham chiếu không ngăn GC dọn), bỏ biến `job` đi rồi gọi `System.gc()` vài lần. Nếu job được dọn, `WeakReference` trả `null`. Với đoạn trên thì nó vẫn trả object.

Sửa: khai báo `AtomicInteger counter = handled;` trong `start()` và viết `e -> counter.incrementAndGet()`, lambda khi đó chỉ giữ bộ đếm. Rồi lưu hàm huỷ đăng ký và gọi trong `close()`. Nếu không huỷ đăng ký thì listener vẫn chất đống.
::::

### Bài 2: Đọc heap dump khi bộ nhớ tăng dần

Từ lúc deploy, bộ nhớ tăng khoảng 40 MB mỗi giờ, GC chạy cũng không giảm. Heap dump có 12.000 object `OrderPoller$1` giữ 12.000 `OrderPoller`, tất cả nằm trong một `ScheduledThreadPoolExecutor` (bộ hẹn giờ chạy việc định kỳ). Mỗi request tạo một `OrderPoller`, và nó gọi `scheduler.scheduleAtFixedRate(new Runnable() {...})`. Chuyện gì đang xảy ra, 15 phút đầu bạn làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
`OrderPoller$1` là tên compiler đặt cho anonymous class đầu tiên trong `OrderPoller`, chính là cái `Runnable`. Nó giữ `OrderPoller` qua `this$0`. Việc định kỳ không ai huỷ thì bộ hẹn giờ giữ mãi, và mỗi request lại thêm một việc nữa.

Trong 15 phút đầu, khởi động lại để lấy lại bộ nhớ, và tạm tắt tính năng tạo poller nếu có công tắc.

Sửa gốc: cả ứng dụng dùng một poller. Nếu thật sự cần một việc định kỳ cho từng đơn thì giữ lại `ScheduledFuture` mà `scheduleAtFixedRate` trả về, xong thì gọi `cancel(false)`. Theo dõi thêm số việc đang chờ trong bộ hẹn giờ. Con số đó chỉ tăng không giảm nghĩa là có việc không được huỷ.
::::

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
