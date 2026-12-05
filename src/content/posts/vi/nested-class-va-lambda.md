---
title: "Nested class và lambda: tham chiếu ẩn tới outer, effectively final và chọn loại nào"
description: "Vì sao một listener nhỏ giữ cả object 50 MB không cho GC thu hồi: closure giữ thứ nó dùng. Hai câu hỏi để chọn static nested, inner, anonymous class, lambda hay record; vì sao lambda chỉ đọc biến effectively final; cách duyệt callback và listener do AI viết."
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
```mermaid
flowchart LR
  G["static LISTENERS<br/>(sống mãi)"] --> L["listener<br/>inner class"]
  L -->|"this$0"| J["ReportJob"]
  J --> B["buffer 50 MB"]
```

- Mọi callback mang theo thứ nó dùng; inner class, anonymous class và lambda dùng `this` giữ tham chiếu mạnh tới outer.
- Đưa callback đó vào chỗ sống lâu (event bus tĩnh, executor, cache) là outer không bao giờ được GC thu hồi.
- Mặc định static nested, builder luôn static; dữ liệu immutable dùng record; một hàm dùng lambda.
- Lambda chỉ đọc biến cục bộ effectively final vì nhận bản sao giá trị; `this` trong lambda là class bao quanh.
- Duyệt code AI: callback nào giữ `this`, sống lâu hơn ai, và ai huỷ đăng ký nó.

**Đọc tiếp nếu:** service của bạn đăng ký listener, lên lịch task, hoặc heap sau GC cứ tăng dần.
:::

::::sheet
### Bốn loại nested class
Khác nhau ở hai điểm: có **gắn với một outer instance** không, và dùng được ở phạm vi nào. Mặc định chọn **static nested**.

| Loại | Gắn outer | Dùng điển hình |
| --- | --- | --- |
| Static nested | không | Builder, node, DTO phụ |
| Inner | có | iterator, view lên outer |
| Local | có, nếu non-static | helper trong một method |
| Anonymous | có, nếu non-static | implement một lần |

### Chọn loại nào
Đi theo câu hỏi: chỉ là một hàm? cần state của outer? là dữ liệu immutable? Record, enum, interface lồng đều **ngầm static**.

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

### Tham chiếu ẩn tới outer
Inner class, anonymous class và lambda dùng `this` đều giữ **tham chiếu mạnh** tới outer. Đưa vào chỗ sống lâu là outer không được thu hồi.

- Compiler thêm field ẩn `this$0` vào inner class
- Listener inner đăng ký vào event bus tĩnh: rò bộ nhớ
- Thử: buffer 50 MB × 100 job với `-Xmx512m` là OOM
- Sửa: static nested chỉ nhận thứ nó cần

### Effectively final
Lambda có thể chạy sau khi method return, trên thread khác, nên nó nhận **bản sao giá trị** biến cục bộ. Cho gán lại thì bản sao lệch bản gốc, nên Java cấm.

```java
int count = 0;
Runnable r = () -> count++;  // lỗi biên dịch
// field thì được: lambda giữ this
// stream: dùng count(), sum(), reduce
```

### Lambda khác anonymous class
Lambda không chỉ là cú pháp ngắn. Khác nhau ở `this`, kiểu đích và state.

| Khía cạnh | Anonymous | Lambda |
| --- | --- | --- |
| `this` | chính nó (`Demo$1`) | class bao quanh |
| Target | interface, class bất kỳ | functional interface |
| Field riêng | có | không |

### Ghi nhớ
- Builder luôn là static nested.
- Túi dữ liệu immutable: dùng record.
- Tập trường hợp mang dữ liệu: sealed interface + record.
- Logic dài vài dòng: tách method có tên.
### Điểm phỏng vấn
- Static nested khác inner? → Inner giữ tham chiếu tới một outer instance.
- Vì sao lambda cần effectively final? → Nó nhận bản sao giá trị biến cục bộ.
- `this` trong lambda là gì? → Object của class bao quanh.
### Lỗi thường gặp
- Double brace initialization: anonymous subclass giữ luôn outer object.
- Lách effectively final bằng `int[]`, rồi chạy `parallelStream()`.
- Bỏ `static` khỏi nested class khi không cần outer.
::::

## 1. Vấn đề

Mỗi `ReportJob` giữ buffer 50 MB và đăng ký một listener đếm sự kiện vào event bus tĩnh. Job nào cũng chạy xong, vậy mà tới job thứ 100, service chạy `-Xmx512m` chết vì `OutOfMemoryError`. Heap dump: `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.

## 2. Ý chính

Callback là một **closure**: hàm mang theo ngữ cảnh nó dùng. Chỗ giữ closure sống bao lâu thì mọi thứ closure chạm tới sống bấy lâu, kể cả object bao ngoài. Rò rỉ ở đây là **một tham chiếu bị quên**.

Bốn loại **nested class** khác nhau ở chỗ có gắn với outer instance không:

| Loại | Gắn outer instance | Dùng điển hình |
| --- | --- | --- |
| **Static nested** | Không | builder, node của cấu trúc dữ liệu, DTO phụ |
| **Inner** | Có: compiler thêm field ẩn `this$0` | iterator, view lên dữ liệu outer |
| **Anonymous** | Có, nếu ngữ cảnh non-static | extends abstract class, interface nhiều method |

**Lambda** dùng field hay method của outer thì capture `this`; không dùng thì không. Record, enum, interface lồng đều **ngầm static**.

### 2.1 Chọn loại nào?

Hỏi: nó có **cần** object bao ngoài không, và có **sống lâu hơn** object đó không? Sống lâu hơn thì phải có đường huỷ đăng ký.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Static nested | kiểu phụ có state, không cần outer | cần đọc state của một outer cụ thể |
| Inner | object phụ chỉ có nghĩa gắn với outer | được đưa vào chỗ sống lâu hơn outer |
| Lambda, method reference | một hàm của functional interface | cần state riêng, nhiều method |
| Record lồng | dữ liệu immutable, so theo giá trị | object có state thay đổi |

### 2.2 Vì sao effectively final?

Go, JavaScript, C# capture **chính biến**. Java capture **bản sao giá trị**, nên biến cục bộ đã bị capture phải **effectively final** (gán đúng một lần). Field thì không bị cấm, vì lambda đọc qua `this`.

## 3. Trong Java

```java
class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    // Lỗi cũ: inner class OnPriceChanged dùng field của outer, nên có this$0 -> ReportJob.
    // Sửa: static nested, chỉ nhận đúng bộ đếm nó cần.
    static final class OnPriceChanged implements Consumer<String> {
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }
    @Override public void close() { if (unsubscribe != null) unsubscribe.run(); }  // luôn huỷ đăng ký
}
```

Ngôn ngữ khác: C# gỡ handler bằng `-=`; Node.js `removeEventListener`; Go huỷ `context`.

::::deep[Builder, double brace và vài chi tiết]
- **Builder phải static**: lúc dùng builder chưa có object nào làm outer. `HttpCall.to(url).method("POST").build()` với `Builder` là `public static final class`.
- **Double brace** `new HashMap<>() {{ put("a", 1); }}` là anonymous subclass của `HashMap`; vì `HashMap` là `Serializable`, trong method non-static nó luôn giữ `this$0`. Dùng `Map.of(...)`.
- **Từ JDK 18**, javac bỏ `this$0` nếu inner class không dùng outer (trừ class `Serializable`). Đừng dựa vào điều này: chỉ cần đọc một field là nó quay lại.
- **Local record** (Java 16+) ngầm static nên không đọc được biến cục bộ hay `this` của method bao quanh; truyền giá trị vào làm component.
- **Bound method reference** `config.prefix()::concat` gọi `config.prefix()` một lần lúc tạo; lambda `s -> config.prefix().concat(s)` gọi lại mỗi lần chạy.
::::

## 4. Làm việc với AI

**Giao cho AI:** đổi anonymous class sang lambda, đổi inner sang static nested, viết test kiểm object được GC thu hồi (`WeakReference` + `System.gc()` lặp).

**Tự kiểm:**

- [ ] Mỗi listener, task định kỳ, callback đăng ký vào chỗ sống lâu có đường huỷ (`close`, `unsubscribe`, `cancel`).
- [ ] Nested class không cần outer thì là `static`; builder luôn static.
- [ ] Không có double brace initialization.
- [ ] Lambda đưa vào executor hay cache không capture `this` một cách vô tình.

## 5. Bài tập

### Bài 1: Duyệt "đã sửa rò rỉ bằng lambda"

AI thay inner class listener bằng lambda, ghi "lambda không giữ outer nên hết rò rỉ". Đúng không? Nêu test chứng minh.

```java
void start() {
    EventBus.subscribe(e -> { if (e.startsWith("PRICE")) handled.incrementAndGet(); });
}
```

::::deep[Lời giải Bài 1]
- Sai: lambda đọc field `handled`, nên capture `this` (`ReportJob`) và buffer 50 MB. Không có `unsubscribe`, event bus tĩnh giữ nó mãi.
- Test: tạo job, `start()`, giữ `WeakReference<ReportJob>`, bỏ tham chiếu mạnh, gọi `System.gc()` vài lần: weak reference vẫn còn object.
- Sửa: lambda chỉ capture biến cục bộ `AtomicInteger counter = handled;` rồi `e -> counter.incrementAndGet()`, **và** lưu hàm huỷ đăng ký, gọi trong `close()`. Chỉ đổi capture mà không huỷ thì listener vẫn chồng chất trong bus.
::::

### Bài 2: Đọc sự cố heap tăng dần

Sau mỗi lần deploy, old gen tăng ~40 MB/giờ, GC full không giảm. Heap dump: 12.000 instance `OrderPoller$1` giữ 12.000 `OrderPoller`, gốc là `ScheduledThreadPoolExecutor`. Mỗi request tạo một `OrderPoller` gọi `scheduler.scheduleAtFixedRate(new Runnable() {...})`. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** anonymous `Runnable` giữ `this$0 -> OrderPoller`; task định kỳ không bao giờ bị huỷ nên executor giữ mãi. Mỗi request thêm một task.
- **15 phút:** restart để lấy lại heap, tắt tính năng tạo poller theo request bằng flag.
- **Sửa gốc:** một poller duy nhất (bean) thay vì mỗi request một cái; giữ `ScheduledFuture` và `cancel(false)` khi xong. Thêm metric số task trong queue của executor.
::::

## Tóm tắt

- Callback giữ thứ nó dùng; inner, anonymous, lambda dùng `this` giữ outer.
- Callback ở chỗ sống lâu cần đường huỷ đăng ký.
- Mặc định static nested; builder luôn static; dữ liệu immutable dùng record.
- Java capture bản sao giá trị, nên biến cục bộ phải effectively final.
- Không dùng double brace initialization.

Đọc thêm: [Lambda và Stream API](/posts/lambda-va-stream-api).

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
