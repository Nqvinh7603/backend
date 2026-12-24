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
  question: "Locator nào ít vỡ nhất khi team frontend đổi giao diện?"
  options:
    - "[data-testid='checkout-submit'] do dev gắn riêng cho test"
    - "/html/body/div[2]/div/form/button[1]"
    - "Class do công cụ build CSS sinh ra như .css-1x2y3z"
    - "XPath theo chữ trên nút: //button[text()='Thanh toán']"
  answer: 0
  why: "data-testid là hợp đồng giữa dev và tester: không đổi theo layout, CSS hay bản dịch. XPath tuyệt đối vỡ khi thêm một thẻ div, class sinh tự động đổi mỗi lần build, chữ trên nút đổi khi sửa nội dung hoặc đổi ngôn ngữ."
  wrong:
    - "XPath tuyệt đối phụ thuộc cả cây DOM, thêm hay bớt một thẻ `div` phía trên là vỡ."
    - "Class sinh tự động có thể đổi mỗi lần build hoặc khi sửa style, dù giao diện trông không đổi."
    - "Chữ trên nút đổi khi sửa nội dung hoặc đổi ngôn ngữ, lúc đó locator không còn khớp."
---

## Trả lời ngắn

Locator tốt **không đổi khi giao diện đổi**. Ưu tiên **`data-testid` hoặc id ổn định**, rồi **CSS ngắn**, cuối cùng **XPath tương đối**.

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

## 1. Ví dụ tốt và xấu

Như tìm nhà theo số nhà thay vì "căn thứ ba sau cây xăng": cây xăng dời đi là lạc.

```java
By.cssSelector("[data-testid='login-submit']");   // tốt: hợp đồng với dev
By.id("email");                                    // tốt nếu id không sinh tự động
By.xpath("//tr[td[text()='ORD-42']]//button");     // tạm được: tìm theo chữ trong bảng
By.xpath("/html/body/div[2]/form/button");         // xấu: thêm một div là vỡ
```

## 2. Khi nào XPath đáng dùng?

Khi cần **tìm theo chữ** hoặc **đi từ con lên cha** (CSS chỉ có `:has()`, không tìm theo chữ được), ví dụ nút "Huỷ" trong đúng dòng có mã đơn `ORD-42`. Viết tương đối, ngắn, bắt đầu bằng `//`.

## 3. Kiểm locator trước khi viết code

Mở DevTools, gõ `$$("[data-testid='login-submit']")` hoặc `$x("//button")`. Phải ra **đúng một** phần tử.

## Câu hỏi nối tiếp

- **CSS hay XPath nhanh hơn?** Chênh lệch nhỏ; độ bền quan trọng hơn tốc độ.
- **Trang không có id, dev bận?** Mở PR nhỏ thêm `data-testid`; rẻ hơn sửa test vỡ mỗi tuần.
- **Bẫy:** copy XPath từ DevTools. Nó bám vị trí thẻ (`div[2]/form/button`), vỡ ngay lần đổi layout tiếp theo.
