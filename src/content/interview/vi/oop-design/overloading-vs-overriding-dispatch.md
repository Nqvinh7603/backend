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
  wrong:
    - "Kiểu thật của object chỉ quyết định overriding. Overload nhìn kiểu khai báo của `x`, là `Object`."
    - "Không mơ hồ: đối số có kiểu `Object` thì chỉ `f(Object)` nhận được, `f(String)` không áp dụng."
    - "Compiler đã chọn xong bản overload và ghi vào bytecode, nên JVM nào cũng gọi cùng một bản."
---

## Trả lời ngắn

**Overloading** (cùng tên, khác tham số) do compiler chọn **lúc compile theo kiểu khai báo**. **Overriding** (lớp con viết lại) do JVM chọn **lúc chạy theo kiểu thật của object**.

```mermaid
flowchart TD
  A["Animal a = new Dog"] --> C["Compile: kiểu khai báo<br/>gọi được gì, overload nào"]
  A --> R["Runtime: kiểu object<br/>chạy bản override nào"]
  R --> D["Chạy bản của Dog"]
```

**3 ý phải nói:**

1. Overload chọn lúc compile.
2. Override chọn lúc chạy theo object thật.
3. `static`, `private`, `final` không override được.

## 1. Khác nhau thế nào?

Giống gọi "Bác sĩ ơi!" trong bệnh viện: chữ "bác sĩ" (kiểu khai báo) quyết định ai được gọi; người thật ra khám (object thật) quyết định khám theo chuyên khoa nào.

```java
void f(Object o) {}   void f(String s) {}
Object x = "hi";
f(x);                 // gọi f(Object): overload theo kiểu khai báo
Animal a = new Dog();
a.speak();            // chạy Dog.speak(): override theo object thật
```

## 2. Luật override là gì?

- **Cùng tên, cùng tham số**; kiểu trả về giống hoặc là lớp con.
- **Không thu hẹp access**, không ném checked exception rộng hơn.
- `static` chỉ bị che, `private` thì thành method mới, `final` bị cấm.
- Luôn ghi **`@Override`** để compiler bắt lỗi gõ sai.

## 3. Nhiều overload cùng khớp thì chọn bản nào?

Thứ tự ưu tiên: **nới kiểu** (`int` lên `long`) → **boxing** (`int` lên `Integer`) → **varargs**.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // chọn f(long): nới kiểu thắng boxing
```

## Câu hỏi nối tiếp

- **`equals(Dog other)` có override `equals(Object)` không?** Không, đó là overload; `HashSet` sẽ không dùng nó.
- **Gọi override có chậm không?** Hầu như không: JIT inline được khi call site chỉ thấy 1–2 kiểu.
- **Bẫy:** "Method static override được." Nó chỉ bị che; gọi theo kiểu khai báo.
