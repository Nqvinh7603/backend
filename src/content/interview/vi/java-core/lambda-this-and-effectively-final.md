---
title: "Effectively final là gì, vì sao lambda chỉ dùng được biến cục bộ effectively final? this trong lambda trỏ tới đâu?"
level: mid
access: free
order: 730
subtopic: lambda-streams
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
quiz:
  question: "`int count = 0; list.forEach(x -> count++);` Kết quả?"
  options:
    - "Chạy được, `count` bằng số phần tử"
    - "Lỗi biên dịch: `count` không effectively final"
    - "Chạy được, nhưng `count` vẫn bằng 0 vì lambda sửa bản copy"
    - "Ném `ConcurrentModificationException`"
  answer: 1
  why: "Lambda chỉ capture bản copy của biến cục bộ effectively final, nên không được sửa nó. Cần đếm thì dùng `count()` của stream hoặc `AtomicInteger`."
---

## Trả lời ngắn

**Effectively final** là biến không khai báo `final` nhưng **không bị gán lại** sau khi khởi tạo. Lambda chỉ capture được loại biến này vì nó **nhận bản copy giá trị lúc tạo**; **`this` trong lambda là object của class bao ngoài**.

```mermaid
flowchart TD
  V["int count = 0<br/>trong stack frame"] -->|"lambda capture"| C["bản copy giá trị"]
  V -->|"count++ trong lambda"| E["lỗi biên dịch"]
  C --> L["lambda chạy sau<br/>trên executor"]
  L -->|"this"| O["object class bao ngoài"]
```

**3 ý phải nói:**

1. **Effectively final** = không khai báo `final` nhưng **không bị gán lại** sau khởi tạo.
2. Lambda **capture bản copy** vì biến cục bộ mất khi method return còn lambda có thể sống lâu hơn; **field/static** không bị giới hạn nhưng đa luồng vẫn cần đồng bộ.
3. **`this` trong lambda là class bao ngoài**, trong anonymous class là chính instance đó; cần đếm thì dùng `count()` hoặc `AtomicInteger`.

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

## Câu hỏi nối tiếp

- **Mẹo mảng 1 phần tử `int[] c = {0}` có ổn không?** Qua mặt compiler được, nhưng không thread-safe trong parallel stream; dùng `reduce`/`count`/`Collectors`.
- **Lambda dùng `this` có rủi ro gì?** Nó capture cả object bao ngoài; đưa vào cache hay thread sống lâu có thể giữ object không được GC.
- **Lambda không capture gì thì sao?** JVM có thể dùng lại một instance duy nhất.
- **Bẫy:** "Effectively final nghĩa là object không đổi." Chỉ tham chiếu không gán lại; nội dung object vẫn sửa được.
