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

Overloading là nhiều method cùng tên khác tham số, compiler chọn theo kiểu khai báo. Overriding là lớp con viết lại method của lớp cha, JVM chọn lúc chạy theo kiểu thật của object.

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

## 1. Overload chọn theo kiểu khai báo, override theo object thật

Khi compile dòng `f(x)`, compiler chỉ biết `x` khai báo là `Object`. Nó chọn `f(Object)` và ghi luôn vào bytecode. Lúc chạy, `x` đang giữ chuỗi `"hi"` cũng không đổi được lựa chọn đó.

```java
void f(Object o) {}   void f(String s) {}
Object x = "hi";
f(x);                 // gọi f(Object): overload theo kiểu khai báo
Animal a = new Dog();
a.speak();            // chạy Dog.speak(): override theo object thật
```

Với `a.speak()`, compiler chỉ kiểm `Animal` có method này hay không. Chạy thân nào thì JVM chờ tới lúc gọi, thấy object là `Dog` nên chạy bản của `Dog`.

## 2. Thiếu `@Override`, gõ nhầm tên method vẫn compile

Gõ nhầm `speak()` thành `speek()` thì lớp con có thêm một method lạ, còn `a.speak()` lặng lẽ chạy bản của lớp cha. Ghi `@Override` thì compiler báo lỗi ngay. Nó kiểm theo các luật sau:

- Cùng tên, cùng tham số; kiểu trả về giống hoặc là kiểu con.
- Quyền truy cập không hẹp hơn, checked exception không rộng hơn.
- `final` thì cấm viết lại, `static` chỉ bị che, `private` thì lớp con tạo ra một method mới.

## 3. Thứ tự chọn overload: nới kiểu, boxing, varargs

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // chọn f(long): nới kiểu thắng boxing
```

Compiler thử nới kiểu trước, từ `int` lên `long`. Không có bản nào hợp nó mới boxing sang `Integer`, và varargs xếp cuối. Xoá `f(long)` đi thì lời gọi này chuyển sang `f(Integer)`.

## Câu hỏi nối tiếp

- **`equals(Dog other)` có override `equals(Object)` không?** Không, đó là overload; `HashSet` sẽ không dùng nó.
- **Gọi override có chậm không?** Hầu như không. JIT inline được khi chỗ gọi chỉ thấy một hai kiểu.
- **Bẫy:** Viết lại method `static` ở lớp con rồi gọi qua biến kiểu cha thì vẫn chạy bản của cha, vì `static` đi theo kiểu khai báo.
