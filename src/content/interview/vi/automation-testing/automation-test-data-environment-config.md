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
  why: "Dữ liệu dùng chung là nguồn flaky lớn khi chạy song song. Mỗi test tự tạo dữ liệu (qua API, email có UUID) thì không giẫm nhau và chạy lẻ được. Xoá DB hay xếp thứ tự chỉ che vấn đề và không chạy song song được."
  wrong:
    - "Chạy lại chỉ che triệu chứng: hai test vẫn có thể đăng ký trùng email ở lần chạy sau."
    - "Xoá DB trước suite không ngăn hai test trong cùng lần chạy dùng chung một email."
    - "Chạy song song thì không có thứ tự cố định, và các test khác dùng cùng email vẫn giẫm nhau."
---

## Trả lời ngắn

**Cấu hình** tách khỏi code, chọn môi trường bằng một biến. Mỗi test **tự tạo dữ liệu riêng** (tốt nhất qua API), không dùng chung tài khoản.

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

## 1. Đọc cấu hình

Như vali đi công tác: cùng vali, đổi đồ theo nơi đến.

```java
String env = System.getProperty("env", "dev");
Properties p = load("config/" + env + ".properties");
String baseUrl = p.getProperty("baseUrl");
String password = System.getenv("TEST_USER_PASSWORD");
```

## 2. Tạo dữ liệu thế nào?

- Gọi API tạo user, đơn hàng trước khi mở trình duyệt: nhanh, ít vỡ.
- Thêm hậu tố duy nhất: `lan+` + UUID + `@test.local`.
- Dùng **builder** (`aUser().gold().build()`) để test chỉ ghi điều nó quan tâm.

## 3. Dọn dẹp

Xoá dữ liệu mình tạo ở `@AfterMethod`, hoặc gắn nhãn `autotest` và có job dọn hằng đêm.

## Câu hỏi nối tiếp

- **Đọc dữ liệu từ Excel?** Được cho bảng đầu vào; logic tạo dữ liệu vẫn nên ở code.
- **Môi trường staging bị team khác sửa dữ liệu?** Đừng dựa vào dữ liệu có sẵn; tự tạo.
- **Bẫy:** một tài khoản test dùng chung cho cả suite. Chạy song song là đăng xuất nhau, giỏ hàng lẫn nhau.
