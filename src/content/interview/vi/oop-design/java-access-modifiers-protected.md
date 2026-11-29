---
title: "Bốn access modifier trong Java là gì? protected thực sự cho truy cập từ đâu?"
level: junior
access: free
order: 120
subtopic: oop-basics
tags: [oop, encapsulation, access-modifier]
posts: [lap-trinh-huong-doi-tuong]
related: [oop-four-pillars-java, java-class-object-constructor]
---

## Trả lời ngắn

Từ hẹp đến rộng: **`private`** (chỉ trong class), **package-private/default** (cùng package), **`protected`** (cùng package + lớp con ở package khác), **`public`** (mọi nơi). Điểm hay bị hỏi: lớp con ở package khác chỉ truy cập được member `protected` **qua tham chiếu kiểu của chính nó** (hoặc lớp con của nó), **không qua biến kiểu lớp cha**.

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

## Tóm tắt

- `private` < default < `protected` < `public`.
- `protected` = cùng package + lớp con khác package.
- Lớp con khác package chỉ truy cập qua tham chiếu kiểu của chính nó.
- Field `private`; ranh giới module bằng package-private.

## Câu hỏi nối tiếp

- **Thực thi ranh giới module thế nào?** Package-private + Java module (`exports`), thay vì mọi thứ `public`.
- **Vì sao không nên lạm dụng `protected`?** Mọi lớp con, kể cả ngoài package, phụ thuộc vào nó; đổi là phá lớp con.
- **Constructor `private` dùng khi nào?** Singleton, class tiện ích chỉ có method static, hoặc buộc tạo object qua static factory (`User.of(...)`).
- **Bẫy:** "`protected` chỉ cho lớp con." Cùng package cũng truy cập được; nó rộng hơn default.
