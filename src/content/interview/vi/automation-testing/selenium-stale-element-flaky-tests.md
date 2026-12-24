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

**Stale**: phần tử đã tìm **không còn trong DOM** vì trang vẽ lại. Sửa bằng cách **tìm lại sau khi trang ổn định**, không giữ `WebElement` lâu.

| Nguyên nhân flaky | Sửa |
|---|---|
| Giữ `WebElement` qua lần vẽ lại | giữ `By`, tìm lúc dùng |
| Bấm khi chưa sẵn sàng | explicit wait đúng điều kiện |
| Dữ liệu dùng chung | mỗi test tự tạo dữ liệu |
| Phụ thuộc thứ tự test | test độc lập |

**3 ý phải nói:**

1. Stale là tham chiếu hết hạn, không phải locator sai.
2. Chờ trang ổn định rồi tìm lại.
3. Flaky có nguyên nhân; retry không phải cách sửa.

## 1. Sửa ca lọc bảng

Như số ghế trong rạp: rạp xếp lại ghế thì vé cũ không còn đúng chỗ.

```java
WebElement first = driver.findElement(FIRST_ROW);
driver.findElement(FILTER).click();
wait.until(ExpectedConditions.stalenessOf(first));                 // bảng cũ đã bị thay
String text = wait.until(visibilityOfElementLocated(FIRST_ROW)).getText();
```

## 2. Điều tra test flaky

- Chạy lặp 20–50 lần một test để tái hiện.
- Xem screenshot, log console, video lúc fail.
- Ghi lại tỉ lệ fail mỗi test; test vượt ngưỡng thì đưa vào danh sách cách ly và sửa trong tuần.

## Câu hỏi nối tiếp

- **Bắt exception rồi thử lại có được không?** Chỉ trong wait (`ignoring`), không bọc cả bước bằng try-catch.
- **Test chỉ fail trên CI?** Thường do máy chậm hơn, màn hình nhỏ hơn khi headless, hoặc chạy song song.
- **Bẫy:** tăng timeout cho mọi chỗ. Test chậm đi mà gốc lỗi vẫn còn.
