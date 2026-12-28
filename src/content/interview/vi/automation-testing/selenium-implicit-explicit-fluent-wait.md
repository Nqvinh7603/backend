---
title: "Implicit wait, explicit wait và fluent wait khác nhau thế nào? Vì sao không nên trộn chúng?"
level: mid
access: pro
order: 330
subtopic: selenium-basics
tags: [selenium, wait, webdriverwait, flaky-test]
posts: [test-flaky-selenium-7-nguyen-nhan]
related: [selenium-stale-element-flaky-tests, selenium-locator-strategy-stable-selectors]
quiz:
  question: "Suite đặt implicit wait 10 giây và dùng thêm WebDriverWait 15 giây. Điều gì dễ xảy ra?"
  options:
    - "Selenium tự lấy giá trị nhỏ hơn nên test chạy nhanh hơn"
    - "Explicit wait ghi đè implicit wait, không có gì thay đổi"
    - "Test báo lỗi biên dịch vì hai loại wait xung đột"
    - "Thời gian chờ khó đoán, có lúc kéo dài hơn cả 15 giây"
  answer: 3
  why: "Mỗi lần explicit wait thử tìm phần tử, implicit wait lại chờ bên trong lệnh findElement. Hai bộ hẹn giờ chồng lên nhau nên thời gian chờ thật khó đoán và test hỏng chậm hơn. Tài liệu Selenium khuyên không trộn."
  wrong:
    - "Selenium không chọn một trong hai. Cả hai cùng chạy và chồng lên nhau, nên thường chờ lâu hơn."
    - "Explicit wait không tắt implicit wait: mỗi lần nó thử `findElement`, implicit wait vẫn chờ bên trong."
    - "Code vẫn biên dịch và chạy bình thường. Vấn đề chỉ lộ lúc chạy, ở thời gian chờ."
---

## Trả lời ngắn

Implicit wait áp cho mọi `findElement`. Explicit wait chờ một điều kiện cụ thể. Fluent wait là explicit tự chỉnh chu kỳ thử. Dùng explicit, để implicit bằng 0.

| Loại | Chờ cái gì | Nên dùng |
|---|---|---|
| Implicit | phần tử có trong DOM | không |
| Explicit | điều kiện cụ thể | có, mặc định |
| Fluent | điều kiện + chu kỳ riêng | khi cần chỉnh |
| `Thread.sleep` | đủ số giây | không bao giờ |

**3 ý phải nói:**

1. Chờ điều kiện, không chờ số giây.
2. Trộn implicit và explicit làm thời gian chờ khó đoán.
3. "Có trong DOM" chưa phải "bấm được".

## 1. Explicit wait chờ nút bấm được

Trang vừa tải xong, nút Thanh toán đã có trong DOM nhưng còn bị khoá vì giá đang tính. Explicit wait thử lại cho tới khi nút hiện và được bật, tối đa 10 giây:

```java
var wait = new WebDriverWait(driver, Duration.ofSeconds(10));
WebElement pay = wait.until(ExpectedConditions.elementToBeClickable(By.cssSelector("[data-testid='pay']")));
pay.click();
wait.until(ExpectedConditions.urlContains("/orders/"));
```

`WebDriverWait` thử mỗi 500 ms. Nút sẵn sàng sau 0,8 giây thì test đi tiếp ở khoảng giây thứ nhất.

## 2. Không trộn implicit và explicit wait

Suite đặt implicit 10 giây, chỗ này lại dùng `WebDriverWait` 15 giây. Phần tử không có, nên lần `findElement` đầu bị implicit giữ tới giây thứ 10. Explicit xem đồng hồ, chưa hết 15, thử lần nữa và lại bị giữ thêm 10. Tài liệu Selenium khuyên đừng trộn hai loại này.

## 3. Đổi chu kỳ thử với `FluentWait`

Cần đổi chu kỳ thử hoặc bỏ qua một exception thì dùng `FluentWait`:

```java
Wait<WebDriver> wait = new FluentWait<>(driver)
    .withTimeout(Duration.ofSeconds(30)).pollingEvery(Duration.ofMillis(500))
    .ignoring(StaleElementReferenceException.class);
```

500 ms là mức mặc định. Job nền chạy lâu thì giãn ra vài giây cho đỡ gọi nhiều.

## 4. Tránh dùng `Thread.sleep`

`Thread.sleep(3000)` trong 500 test là 1.500 giây, tức 25 phút. Gặp máy CI chậm, 3 giây vẫn có thể thiếu.

## Câu hỏi nối tiếp

- **Đặt timeout bao nhiêu?** 10–15 giây cho UI; cần lâu hơn thì nên kiểm qua API.
- **Spinner che nút thì chờ gì?** `invisibilityOfElementLocated(spinner)` rồi mới bấm, vì `elementToBeClickable` không biết nút đang bị che.
- **Bẫy:** `presenceOfElementLocated` qua được cả khi phần tử còn ẩn, nên lệnh `click()` ngay sau nó vẫn fail.
