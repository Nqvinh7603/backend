---
title: "Effectively final là gì, vì sao lambda chỉ dùng được biến cục bộ effectively final? this trong lambda trỏ tới đâu?"
level: mid
access: free
order: 720
subtopic: lambda-streams
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
---

## Trả lời ngắn

**Effectively final** là biến không khai báo `final` nhưng **không bị gán lại** sau khi khởi tạo. Lambda chỉ capture được loại biến này vì nó **nhận bản copy giá trị lúc tạo**, không phải chính biến. Trong lambda, **`this` là object của class bao ngoài**; trong anonymous class, `this` là chính instance anonymous class.

## 1. Effectively final trông thế nào?

```java
int count = 0;
list.forEach(x -> count++);                     // lỗi: count bị gán lại

AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());   // OK: tham chiếu không đổi, object đổi
long total = list.stream().filter(...).count(); // tốt hơn: không cần biến ngoài
```

## 2. Vì sao lambda phải copy giá trị?

- **Biến cục bộ nằm trong stack frame**, mất khi method return.
- **Lambda có thể sống lâu hơn**: đưa vào executor, lưu làm callback.
- Java chọn **capture theo giá trị và cấm gán lại** để ngữ nghĩa rõ, tránh data race trên biến cục bộ.
- **Field và biến static** không bị giới hạn vì nằm trên heap (nhưng sửa từ nhiều thread vẫn cần đồng bộ).

## 3. `this` trong lambda trỏ tới đâu?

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

| Tiêu chí | Lambda | Anonymous class |
|---|---|---|
| `this` | class bao ngoài | chính anonymous class |
| Scope mới | Không | Có |
| Khai báo lại biến trùng tên bên ngoài | Không được | Được (shadow) |

## Tóm tắt

- Effectively final = không gán lại sau khởi tạo.
- Lambda nhận bản copy, nên cấm gán lại để không lệch.
- Field/static không bị giới hạn, nhưng vẫn cần đồng bộ khi đa luồng.
- `this` trong lambda là class bao ngoài.

## Câu hỏi nối tiếp

- **Mẹo mảng 1 phần tử `int[] c = {0}` có ổn không?** Qua mặt compiler được, nhưng không thread-safe trong parallel stream; dùng `reduce`/`count`/`Collectors`.
- **Lambda dùng `this` có rủi ro gì?** Nó capture cả object bao ngoài; đưa vào cache hay thread sống lâu có thể giữ object không được GC.
- **Lambda không capture gì thì sao?** JVM có thể dùng lại một instance duy nhất.
- **Bẫy:** "Effectively final nghĩa là object không đổi." Chỉ tham chiếu không gán lại; nội dung object vẫn sửa được.
