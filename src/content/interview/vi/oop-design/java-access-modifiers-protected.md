---
title: "Bốn access modifier trong Java là gì? protected thực sự cho truy cập từ đâu?"
level: junior
access: free
order: 130
subtopic: oop-basics
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
quiz:
  question: "`package a; public class Base { protected int x; }` và `package b; class Sub extends Base`. Trong một method của `Sub`, dòng nào lỗi compile?"
  options:
    - "`this.x = 1;`"
    - "`Sub s = new Sub(); s.x = 1;`"
    - "`super.x = 1;`"
    - "`Base b = new Base(); b.x = 1;`"
  answer: 3
  why: "Lớp con ở package khác chỉ truy cập member `protected` qua tham chiếu kiểu của chính nó (hoặc lớp con của nó). Qua biến kiểu `Base` thì không được."
  wrong:
    - "`x` được kế thừa nên `Sub` dùng được trên chính object của nó, dù `Base` ở package khác."
    - "Biến `s` có kiểu `Sub`, đúng kiểu của lớp đang truy cập, nên `protected` cho phép."
    - "`super.x` vẫn là field của chính object hiện tại, phần kế thừa từ `Base`, nên hợp lệ."
---

## Trả lời ngắn

Từ hẹp đến rộng: **`private`**, **default** (cùng package), **`protected`** (thêm lớp con ở package khác), **`public`**. Bẫy: lớp con khác package chỉ dùng `protected` **qua tham chiếu kiểu của chính nó**.

```mermaid
flowchart TD
  B["Lớp con khác package<br/>dùng member protected"] --> Q["Qua tham chiếu kiểu gì?"]
  Q -->|"kiểu chính nó, this"| OK["Được"]
  Q -->|"kiểu lớp cha"| NO["Lỗi compile"]
```

**3 ý phải nói:**

1. `private` < default < `protected` < `public`.
2. `protected` cũng mở cho cùng package.
3. Field luôn để `private`.

## 1. Bốn modifier cho truy cập từ đâu?

Giống các phòng trong nhà: phòng ngủ (`private`), phòng khách cho người trong nhà (default), phòng thờ cho cả họ hàng (`protected`), sân trước cho mọi người (`public`).

| Modifier | Cùng class | Cùng package | Lớp con khác package | Nơi khác |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (có điều kiện) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. "Có điều kiện" nghĩa là gì?

```java
public class Dog extends a.Animal {          // khác package với Animal
    void test(Dog other, a.Animal any) {
        age = 1;        // OK: của chính this
        other.age = 2;  // OK: tham chiếu kiểu Dog
        any.age = 3;    // lỗi compile: Animal có thể là Cat
    }
}
```

Lớp con chỉ được đụng phần "của mình", không đọc state của lớp anh em chỉ vì cùng cha.

## 3. Thực tế dùng thế nào?

- **Field**: gần như luôn `private`.
- **Default (package-private)**: giấu phần bên trong module, chỉ API là `public`.
- **`protected`**: dùng tiết kiệm, vì mọi lớp con đều phụ thuộc vào nó.

## Câu hỏi nối tiếp

- **Override có được thu hẹp quyền không?** Không: `public` không thể thành `protected`.
- **Constructor `private` dùng khi nào?** Singleton, class tiện ích, hoặc buộc tạo qua static factory.
- **Bẫy:** "`protected` chỉ cho lớp con." Cùng package cũng truy cập được; nó rộng hơn default.
