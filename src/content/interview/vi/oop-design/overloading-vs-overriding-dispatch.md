---
title: "Overloading và overriding khác nhau thế nào? JVM chọn method để gọi ra sao?"
level: mid
access: pro
order: 50
tags: [oop, polymorphism, jvm]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [oop-four-pillars-java, liskov-substitution-principle]
---

## Trả lời ngắn

Overloading là nhiều method cùng tên khác tham số trong một class, compiler chọn bản nào **lúc compile** dựa trên kiểu khai báo của đối số (static binding). Overriding là lớp con định nghĩa lại method của cha với cùng signature, JVM chọn bản nào **lúc runtime** dựa trên kiểu thực tế của object (dynamic dispatch). Method `static`, `private`, `final` không override được.

## Giải thích sâu

### Với `Animal a = new Dog();`
- Compile: `a` chỉ gọi được method khai báo trong `Animal` (kiểu tham chiếu quyết định *có gọi được không*).
- Runtime: nếu `Dog` override thì chạy bản của `Dog` (kiểu object quyết định *chạy bản nào*).
- Downcast `(Dog) a` an toàn khi đã kiểm tra; Java 16+ dùng pattern matching `if (a instanceof Dog d)`. Sai kiểu thì `ClassCastException`.

### Luật override
Cùng tên và tham số; kiểu trả về giống hoặc là subtype (covariant); không thu hẹp access; không ném checked exception rộng hơn. `static` chỉ bị hide, `private` không nhìn thấy nên là method mới, `final` bị cấm. Luôn ghi `@Override` để compiler bắt lỗi gõ sai signature.

### Chọn overload khi nhiều bản cùng khớp
Ba pha: (1) khớp không cần boxing/varargs (widening `int` lên `long` được ưu tiên), (2) cho phép boxing/unboxing, (3) varargs. Trong cùng pha chọn bản *cụ thể nhất*; không phân định được thì lỗi ambiguous.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1); // chọn f(long): widening thắng boxing
```

### Chi phí dynamic dispatch
JVM dùng vtable (itable cho interface). JIT dùng inline cache: call site chỉ thấy 1–2 kiểu (monomorphic/bimorphic) sẽ được inline, gần như miễn phí; megamorphic (3+ kiểu) mới tốn thêm một lần tra bảng. `super.method()` không phá đa hình: compile thành `invokespecial`, gọi cố định bản của cha.

## Mẹo trả lời / Câu hỏi nối tiếp

- Câu bẫy: `equals(Dog other)` là overload chứ không override `equals(Object)` — `HashSet` sẽ không dùng nó.
- Overload với `null` có thể ambiguous giữa `f(String)` và `f(Integer)`.
- Senior: nói được `invokevirtual`, `invokeinterface`, `invokespecial`, `invokestatic` và inline cache của JIT.
- **Hiểu lầm thường gặp:** "Method static override được". Nó bị hide; gọi theo kiểu khai báo.
