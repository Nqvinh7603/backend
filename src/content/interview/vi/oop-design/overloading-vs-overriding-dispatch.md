---
title: "Overloading và overriding khác nhau thế nào? JVM chọn method để gọi ra sao?"
level: junior
access: pro
order: 150
subtopic: oop-basics
tags: [oop, polymorphism, jvm]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [oop-four-pillars-java, liskov-substitution-principle]
quiz:
  question: "Có `void f(Object o)` và `void f(String s)`. Với `String s = readName(); Object x = s; f(x);`, bản nào được gọi?"
  options:
    - "`f(String)`, vì object thực tế là `String`"
    - "`f(Object)`, vì overload chọn theo kiểu khai báo lúc compile"
    - "Lỗi compile vì lời gọi mơ hồ giữa hai bản"
    - "Tuỳ JVM, vì overload được chọn lúc runtime"
  answer: 1
  why: "Overload được compiler chọn lúc compile theo kiểu khai báo của đối số (`Object`). Chọn theo kiểu thực tế lúc runtime là của overriding, không phải overloading."
---

## Trả lời ngắn

**Overloading** (cùng tên, khác tham số) được compiler chọn **lúc compile theo kiểu khai báo**; **overriding** (lớp con định nghĩa lại, cùng signature) được JVM chọn **lúc runtime theo kiểu thực tế của object**.

```mermaid
flowchart TD
  A["Animal a = new Dog"] --> C["Compile: kiểu khai báo<br/>gọi được gì, overload nào"]
  A --> R["Runtime: kiểu object<br/>chạy bản override nào"]
  R --> D["Chạy bản của Dog"]
```

**3 ý phải nói:**

1. **Overload: compile time**, theo kiểu khai báo của đối số (static binding).
2. **Override: runtime**, theo kiểu object (dynamic dispatch); method **`static`, `private`, `final` không override được**.
3. Nhiều overload cùng khớp thì chọn theo thứ tự **widening → boxing → varargs**.

## 1. Với `Animal a = new Dog();` thì sao?

- **Compile**: `a` chỉ gọi được method khai báo trong `Animal`; **kiểu tham chiếu quyết định có gọi được không**.
- **Runtime**: `Dog` override thì chạy bản của `Dog`; **kiểu object quyết định chạy bản nào**.
- **Downcast** `(Dog) a` an toàn khi đã kiểm tra; Java 16+ dùng `if (a instanceof Dog d)`. Sai kiểu thì `ClassCastException`.

## 2. Luật override là gì?

- **Cùng tên và tham số**; kiểu trả về giống hoặc là subtype (covariant).
- **Không thu hẹp access**; không ném checked exception rộng hơn.
- **`static`** chỉ bị hide, **`private`** không nhìn thấy nên là method mới, **`final`** bị cấm.
- Luôn ghi **`@Override`** để compiler bắt lỗi gõ sai signature.

## 3. Nhiều overload cùng khớp thì chọn bản nào?

Ba pha, dừng ở pha đầu tiên tìm được:
1. **Khớp không cần boxing/varargs** (widening `int` lên `long` được ưu tiên).
2. **Cho phép boxing/unboxing**.
3. **Varargs**.

Trong cùng pha chọn bản **cụ thể nhất**; không phân định được thì lỗi ambiguous.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // chọn f(long): widening thắng boxing
```

## 4. Dynamic dispatch có tốn không?

- JVM dùng **vtable** (itable cho interface).
- **JIT inline cache**: call site chỉ thấy 1–2 kiểu (monomorphic/bimorphic) được inline, gần như miễn phí; megamorphic (3+ kiểu) mới tốn thêm một lần tra bảng.
- **`super.method()`** compile thành `invokespecial`, gọi cố định bản của cha.

## Câu hỏi nối tiếp

- **`equals(Dog other)` có override `equals(Object)` không?** Không, đó là overload; `HashSet` sẽ không dùng nó.
- **Overload với `null`?** Có thể ambiguous giữa `f(String)` và `f(Integer)`.
- **Bytecode gọi method thế nào?** `invokevirtual`, `invokeinterface`, `invokespecial`, `invokestatic`.
- **Bẫy:** "Method static override được." Nó bị hide; gọi theo kiểu khai báo.
