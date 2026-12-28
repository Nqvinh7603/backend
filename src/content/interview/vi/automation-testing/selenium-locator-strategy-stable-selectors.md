---
title: "Chọn locator thế nào cho bền: id, CSS hay XPath? data-testid để làm gì?"
level: junior
access: pro
order: 320
subtopic: selenium-basics
tags: [selenium, locator, css-selector, xpath, data-testid]
posts: [test-flaky-selenium-7-nguyen-nhan, lo-trinh-automation-test-java]
related: [selenium-webdriver-architecture-w3c, page-object-model-vs-page-factory, selenium-stale-element-flaky-tests]
quiz:
  question: "Locator nào ít hỏng nhất khi team frontend đổi giao diện?"
  options:
    - "[data-testid='checkout-submit'] do dev gắn riêng cho test"
    - "/html/body/div[2]/div/form/button[1]"
    - "Class do công cụ build CSS sinh ra như .css-1x2y3z"
    - "XPath theo chữ trên nút: //button[text()='Thanh toán']"
  answer: 0
  why: "data-testid là hợp đồng giữa dev và tester: không đổi theo layout, CSS hay bản dịch. XPath tuyệt đối hỏng khi thêm một thẻ div, class sinh tự động đổi mỗi lần build, chữ trên nút đổi khi sửa nội dung hoặc đổi ngôn ngữ."
  wrong:
    - "XPath tuyệt đối phụ thuộc cả cây DOM, thêm hay bớt một thẻ `div` phía trên là hỏng."
    - "Class sinh tự động có thể đổi mỗi lần build hoặc khi sửa style, dù giao diện trông không đổi."
    - "Chữ trên nút đổi khi sửa nội dung hoặc đổi ngôn ngữ, lúc đó locator không còn khớp."
---

## Trả lời ngắn

Locator tốt vẫn đúng khi giao diện đổi. Ưu tiên `data-testid` hoặc id ổn định, sau đó tới CSS ngắn, cuối cùng mới là XPath tương đối.

| Locator | Độ bền | Dùng khi |
|---|---|---|
| `data-testid`, id | cao | luôn ưu tiên |
| CSS ngắn | khá | chưa có test id |
| XPath tương đối | vừa | tìm theo chữ, đi lên cha |
| XPath tuyệt đối, class sinh | thấp | không dùng |

**3 ý phải nói:**

1. Locator bám ý nghĩa, không bám bố cục.
2. Xin dev gắn `data-testid` cho phần tử test cần.
3. Giữ locator ở một chỗ (Page Object).

## 1. Độ bền của `data-testid`, id và XPath

Form được bọc thêm một `div` để căn giữa. Người dùng vẫn đăng nhập bình thường, nhưng `/html/body/div[2]/form/button` không còn trỏ tới nút nữa. Bốn cách tìm dưới đây xếp từ bền tới dễ vỡ:

```java
By.cssSelector("[data-testid='login-submit']");   // tốt: hợp đồng với dev
By.id("email");                                    // tốt nếu id không sinh tự động
By.xpath("//tr[td[text()='ORD-42']]//button");     // tạm được: tìm theo chữ trong bảng
By.xpath("/html/body/div[2]/form/button");         // xấu: thêm một div là vỡ
```

`data-testid` là thuộc tính dev gắn riêng cho test. Đổi CSS hay dịch sang tiếng khác đều không đụng tới nó. Class do công cụ build sinh, kiểu `.css-1x2y3z`, thì lần build sau có thể đã khác.

## 2. Tìm nút trong bảng bằng XPath

Bảng có mười đơn, mười nút Huỷ giống nhau. Muốn đúng nút thì tìm ô có chữ `ORD-42`, lấy dòng chứa nó rồi xuống nút trong dòng đó. XPath làm được trong một biểu thức. CSS có `:has()` để chọn thẻ cha nhưng không tìm theo chữ được. Viết XPath thì giữ ngắn và bắt đầu bằng `//`.

## 3. Kiểm tra locator trong DevTools

Mở Console, gõ `$$("[data-testid='login-submit']")` cho CSS hoặc `$x("//button")` cho XPath. Kết quả phải có đúng một phần tử. Ra ba thì `findElement` lặng lẽ lấy cái đầu tiên, có thể nhầm nút.

## Câu hỏi nối tiếp

- **CSS hay XPath nhanh hơn?** Chênh lệch nhỏ, độ bền đáng quan tâm hơn.
- **Trang không có id, dev bận?** Tự mở PR nhỏ thêm `data-testid`; rẻ hơn sửa test vỡ mỗi tuần.
- **Bẫy:** XPath copy từ DevTools thường bám vị trí thẻ, kiểu `div[2]/form/button`. Lúc copy thì chạy, lần đổi bố cục sau là vỡ.
