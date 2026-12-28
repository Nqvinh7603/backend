---
title: "Quản lý dữ liệu test và cấu hình nhiều môi trường (dev, staging) trong automation test thế nào?"
level: mid
access: pro
order: 440
subtopic: framework-basics
tags: [test-data, configuration, environment, automation-test]
related: [testng-vs-junit5-automation, rest-assured-api-vs-ui-tests, maintainable-automation-framework-design]
quiz:
  question: "Test chạy lẻ thì xanh, chạy cả suite song song thì đỏ ngẫu nhiên vì trùng email đăng ký. Cách sửa gốc?"
  options:
    - "Chạy lại test fail cho tới khi xanh"
    - "Mỗi test tự tạo dữ liệu riêng, có hậu tố duy nhất"
    - "Xoá sạch database trước mỗi lần chạy suite"
    - "Xếp thứ tự để test đăng ký luôn chạy đầu tiên"
  answer: 1
  why: "Dữ liệu dùng chung là nguồn flaky lớn khi chạy song song. Mỗi test tự tạo dữ liệu (qua API, email có UUID) thì không ảnh hưởng nhau và chạy lẻ được. Xoá DB hay xếp thứ tự chỉ che vấn đề và không chạy song song được."
  wrong:
    - "Chạy lại chỉ che triệu chứng: hai test vẫn có thể đăng ký trùng email ở lần chạy sau."
    - "Xoá DB trước suite không ngăn hai test trong cùng lần chạy dùng chung một email."
    - "Chạy song song thì không có thứ tự cố định, và các test khác dùng cùng email vẫn xung đột."
---

## Trả lời ngắn

Cấu hình để ngoài code, chọn môi trường bằng một biến. Mỗi test tự tạo dữ liệu của mình, tốt nhất qua API, không dùng chung tài khoản.

| Thứ | Để ở đâu |
|---|---|
| URL, timeout theo môi trường | `config/staging.properties` |
| Mật khẩu, token | biến môi trường, secret của CI |
| Dữ liệu cho từng test | tạo qua API lúc chạy |
| Dữ liệu tĩnh (danh mục) | seed sẵn, chỉ đọc |

**3 ý phải nói:**

1. `-Denv=staging` chọn môi trường, không sửa code.
2. Mỗi test tự tạo và tự dọn dữ liệu.
3. Không commit mật khẩu vào repo.

## 1. Chọn môi trường bằng `-Denv`

`mvn test -Denv=staging` chạy cùng bộ test, chỉ khác file cấu hình. Không truyền `env` thì lấy `dev`:

```java
String env = System.getProperty("env", "dev");
Properties p = load("config/" + env + ".properties");
String baseUrl = p.getProperty("baseUrl");
String password = System.getenv("TEST_USER_PASSWORD");
```

Mật khẩu đi riêng qua biến môi trường, trên CI lấy từ secret, nên file `.properties` commit được mà không lộ gì.

## 2. Mỗi test tự tạo dữ liệu riêng

Hai test cùng đăng ký `lan@test.local`, chạy lẻ đều xanh. Chạy song song thì test sau báo trùng email, mỗi lần đỏ một test khác. Xoá database trước đó không giúp được, vì hai test cùng một lượt chạy.

Cách sửa gốc là mỗi test tự tạo user với hậu tố duy nhất, kiểu `lan+<UUID>@test.local`. Tạo qua API nhanh và ít vỡ hơn bấm form. Có builder thì test chỉ ghi điều nó quan tâm: `aUser().gold().build()`.

## 3. Dọn dữ liệu test

Xoá ở `@AfterMethod` là gọn nhất, nhưng tiến trình bị kill giữa chừng thì bước này không chạy. Nên gắn thêm nhãn `autotest` và có job dọn hằng đêm.

## Câu hỏi nối tiếp

- **Đọc dữ liệu từ Excel được không?** Được, cho bảng đầu vào. Phần tạo user, đơn hàng vẫn để trong code.
- **Team khác sửa dữ liệu trên staging thì sao?** Test tự tạo dữ liệu thì không bị ảnh hưởng. Chỉ dùng sẵn thứ gần như không đổi, như danh mục.
- **Bẫy:** Cả suite chung một tài khoản thì khi chạy song song, test này đăng xuất test kia, giỏ hàng lẫn món.
