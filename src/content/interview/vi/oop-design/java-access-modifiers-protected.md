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
---

## Trả lời ngắn

Từ hẹp đến rộng: **`private`**, **package-private** (cùng package), **`protected`** (cùng package + lớp con ở package khác), **`public`**. Bẫy hay hỏi: lớp con khác package chỉ truy cập member `protected` **qua tham chiếu kiểu của chính nó**, không qua biến kiểu lớp cha.

```mermaid
flowchart TD
  B["Lớp con khác package<br/>dùng member protected"] --> Q["Qua tham chiếu kiểu gì?"]
  Q -->|"kiểu chính nó, this"| OK["Được"]
  Q -->|"kiểu lớp cha"| NO["Lỗi compile"]
```

**3 ý phải nói:**

1. Hẹp đến rộng: **`private`** < **default** (cùng package) < **`protected`** < **`public`**.
2. **`protected` = cùng package + lớp con ở package khác**, nhưng chỉ **qua tham chiếu kiểu của chính lớp con** (hoặc lớp con của nó).
3. Thực tế: field **`private`**; dùng **package-private** làm ranh giới module.

## 1. Bốn modifier cho truy cập từ đâu?

| Modifier | Cùng class | Cùng package | Lớp con khác package | Nơi khác |
|---|---|---|---|---|
| `private` | ✓ | | | |
| (default) | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ (có điều kiện) | |
| `public` | ✓ | ✓ | ✓ | ✓ |

## 2. "Có điều kiện" nghĩa là gì?

```java
package a;
public class Animal { protected int age; }

package b;
public class Dog extends a.Animal {
    void test(Dog other, a.Animal any) {
        age = 1;          // OK: của chính this
        other.age = 2;    // OK: tham chiếu kiểu Dog
        any.age = 3;      // lỗi compile: Animal có thể là Cat
    }
}
```

`protected` cho lớp con truy cập **phần "của mình" kế thừa**, không cho đọc state của một lớp anh em (Cat) chỉ vì cùng cha.

## 3. Thực tế dùng modifier nào?

- **Field**: gần như luôn `private`.
- **Package-private**: rất hợp để giấu implementation trong package-by-feature; chỉ API của module là `public`.
- **`protected`**: dùng tiết kiệm, vì nó là một phần **API công khai với mọi lớp con**.

## 4. Còn quy tắc nào nên nhớ?

- **Override không được thu hẹp** quyền truy cập (`public` không thành `protected`).
- **Top-level class** chỉ có `public` hoặc package-private.

## Câu hỏi nối tiếp

- **Thực thi ranh giới module thế nào?** Package-private + Java module (`exports`), thay vì mọi thứ `public`.
- **Vì sao không nên lạm dụng `protected`?** Mọi lớp con, kể cả ngoài package, phụ thuộc vào nó; đổi là phá lớp con.
- **Constructor `private` dùng khi nào?** Singleton, class tiện ích chỉ có method static, hoặc buộc tạo object qua static factory (`User.of(...)`).
- **Bẫy:** "`protected` chỉ cho lớp con." Cùng package cũng truy cập được; nó rộng hơn default.
