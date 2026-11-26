---
title: "Effectively final là gì, vì sao lambda chỉ dùng được biến cục bộ effectively final? this trong lambda trỏ tới đâu?"
level: mid
access: free
order: 280
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
---

## Trả lời ngắn

Biến effectively final là biến không khai báo `final` nhưng không bị gán lại sau khi khởi tạo. Lambda (và anonymous/local class) chỉ capture được loại biến này vì nó nhận một bản copy giá trị lúc tạo, không phải chính biến; nếu biến còn đổi được thì bản copy và bản gốc lệch nhau, lại có thể bị đọc ghi từ thread khác. Trong lambda, `this` là object của class bao ngoài; trong anonymous class, `this` là chính instance của anonymous class.

## Giải thích sâu

```java
int count = 0;
list.forEach(x -> count++);          // lỗi: count không effectively final

AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet()); // OK: tham chiếu không đổi, object đổi
long total = list.stream().filter(...).count(); // tốt hơn: không cần biến ngoài
```

Vì sao copy: biến cục bộ nằm trong stack frame và biến mất khi method return, nhưng lambda có thể sống lâu hơn (đưa vào executor, lưu làm callback). Java chọn capture theo giá trị và cấm gán lại để ngữ nghĩa rõ ràng, tránh data race trên biến cục bộ. Field của object và biến static thì không bị giới hạn vì chúng nằm trên heap (nhưng đổi chúng từ nhiều thread vẫn cần đồng bộ).

### `this`

```java
class Service {
    String name = "svc";
    void run() {
        Runnable r1 = () -> System.out.println(this.name);   // "svc": this là Service
        Runnable r2 = new Runnable() {
            public void run() { System.out.println(this); }   // instance anonymous class
        };
    }
}
```

Lambda không tạo scope mới cho `this` và không được khai báo lại biến trùng tên biến cục bộ bên ngoài; anonymous class thì tạo scope mới, có thể shadow.

## Mẹo trả lời / Câu hỏi nối tiếp

- Mẹo "mảng 1 phần tử" (`int[] c = {0}`) qua mặt compiler được nhưng không thread-safe trong parallel stream; dùng `reduce`/`count`/`Collectors`.
- Ý Senior: lambda dùng `this` (hoặc field) sẽ capture cả object bao ngoài; đưa lambda đó vào cache hay thread sống lâu có thể giữ object không được GC.
- Lambda không capture gì có thể được JVM dùng lại một instance duy nhất.
- **Hiểu lầm thường gặp:** "Effectively final nghĩa là object không đổi". Chỉ tham chiếu không gán lại, nội dung object vẫn sửa được.
