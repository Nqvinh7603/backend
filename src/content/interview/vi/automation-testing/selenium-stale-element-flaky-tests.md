---
title: "StaleElementReferenceException là gì? Vì sao test Selenium flaky và sửa thế nào?"
level: mid
access: pro
order: 510
subtopic: flaky-ci
tags: [selenium, stale-element, flaky-test, wait]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [selenium-implicit-explicit-fluent-wait, page-object-model-vs-page-factory, selenium-locator-strategy-stable-selectors]
quiz:
  question: "Test lưu WebElement của dòng đầu bảng, bấm Lọc, rồi đọc chữ của phần tử đó thì gặp StaleElementReferenceException. Vì sao?"
  options:
    - "Locator sai nên không tìm thấy phần tử"
    - "Trình duyệt bị đóng giữa chừng"
    - "Bảng vẽ lại sau khi lọc, phần tử cũ không còn trong DOM"
    - "Implicit wait quá ngắn"
  answer: 2
  why: "WebElement là tham chiếu tới một nút DOM cụ thể. Bấm Lọc làm frontend vẽ lại bảng, nút cũ bị bỏ dù trông giống hệt. Phải tìm lại phần tử sau khi bảng vẽ xong."
  wrong:
    - "Locator sai thì đã ném `NoSuchElementException` ngay lúc tìm. Ở đây phần tử từng được tìm thấy."
    - "Trình duyệt bị đóng thì lỗi là `NoSuchSessionException` hoặc `NoSuchWindowException`, không phải stale element."
    - "Implicit wait chỉ áp dụng lúc `findElement`. Nó không làm một tham chiếu đã lưu sống lại."
---

## Trả lời ngắn

Exception này báo phần tử bạn từng tìm được đã bị gỡ khỏi DOM, thường vì trang vẽ lại. Đừng giữ `WebElement` lâu, cần thì tìm lại.

| Nguyên nhân flaky | Sửa |
|---|---|
| Giữ `WebElement` qua lần vẽ lại | giữ `By`, tìm lúc dùng |
| Bấm khi chưa sẵn sàng | explicit wait đúng điều kiện |
| Dữ liệu dùng chung | mỗi test tự tạo dữ liệu |
| Phụ thuộc thứ tự test | test độc lập |

**3 ý phải nói:**

1. Stale là tham chiếu hết hạn, locator vẫn đúng.
2. Chờ trang ổn định rồi tìm lại.
3. Flaky có nguyên nhân; retry chỉ che nó đi.

## 1. Tìm lại phần tử sau khi trang vẽ lại

Biến `first` trỏ tới thẻ `<tr>` đầu bảng. Bấm Lọc, frontend dựng bảng mới và bỏ thẻ cũ. Dòng mới trông giống hệt, nhưng gọi `first.getText()` là gặp `StaleElementReferenceException`. Chờ thẻ cũ bị gỡ, rồi tìm lại bằng `By`:

```java
WebElement first = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(first));                 // bảng cũ đã bị thay
String text = wait.until(visibilityOfElementLocated(FIRST_ROW)).getText();
```

Trang nào giữ nguyên thẻ, chỉ thay chữ thì `stalenessOf` chờ tới hết giờ rồi fail. Khi đó hãy chờ bằng `textToBe(FIRST_ROW, "...")`.

## 2. Các bước tìm nguyên nhân test flaky

Chạy lại thấy xanh thì chưa biết được gì. Tìm nguyên nhân theo thứ tự:

1. Chạy lặp riêng test đó 20–50 lần. Fail 3 trong 50 lần là 6%, ghi lại để so sau khi sửa.
2. Mở screenshot, log console và video của lần fail, đối chiếu với bảng ở trên.
3. Chưa sửa được ngay thì cách ly để không chặn người khác, và sửa trong tuần.

Chạy riêng luôn xanh mà chạy cả suite lại đỏ thì hãy nghi dữ liệu dùng chung hoặc thứ tự test.

## Câu hỏi nối tiếp

- **Bắt exception rồi thử lại có được không?** Được trong wait, bằng `ignoring(...)`. Đừng bọc cả bước test trong try-catch.
- **Test chỉ fail trên CI?** Thường do máy chậm hơn, cửa sổ headless nhỏ hơn, hoặc chạy song song.
- **Bẫy:** Tăng timeout khắp nơi chỉ làm test fail chậm hơn. Tham chiếu đã hết hạn thì chờ bao lâu cũng vậy.
