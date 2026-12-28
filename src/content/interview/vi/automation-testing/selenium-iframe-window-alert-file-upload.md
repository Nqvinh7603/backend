---
title: "Xử lý iframe, nhiều tab, alert và upload file trong Selenium thế nào?"
level: mid
access: pro
order: 340
subtopic: selenium-basics
tags: [selenium, iframe, window-handle, alert, file-upload]
related: [selenium-implicit-explicit-fluent-wait, selenium-grid-parallel-docker]
quiz:
  question: "Test upload file chạy ổn ở máy local nhưng fail trên Selenium Grid. Nguyên nhân hay gặp nhất?"
  options:
    - "Grid không hỗ trợ thẻ input type=file"
    - "File nằm trên máy chạy test, node Grid không thấy: cần LocalFileDetector"
    - "Phải bấm nút Browse rồi chọn file bằng Robot class"
    - "Trình duyệt trên Grid luôn chặn upload"
  answer: 1
  why: "sendKeys(đường dẫn) gửi đường dẫn tới trình duyệt. Trên Grid, trình duyệt chạy ở máy khác nên không thấy file. setFileDetector(new LocalFileDetector()) làm client gửi nội dung file lên node trước."
  wrong:
    - "Grid chỉ chuyển lệnh WebDriver tới node, `sendKeys` vào `input type=file` vẫn chạy. Vấn đề là file nằm ở máy khác."
    - "`Robot` điều khiển bàn phím của máy chạy test, không với tới hộp thoại trên node. `sendKeys` đường dẫn là đủ."
    - "Trình duyệt trên node vẫn upload bình thường khi file có ở máy đó."
---

## Trả lời ngắn

Driver chỉ đứng ở một ngữ cảnh mỗi lúc. Cần iframe, tab hay alert thì `switchTo()` sang đó rồi quay về. Upload thì `sendKeys` đường dẫn vào `input[type=file]`.

| Tình huống | Lệnh |
|---|---|
| iframe | `switchTo().frame(...)`, xong `defaultContent()` |
| Tab mới | `getWindowHandles()` rồi `switchTo().window(h)` |
| Alert | `switchTo().alert().accept()` |
| Upload | `sendKeys("/abs/path")` vào input file |

**3 ý phải nói:**

1. Không thấy phần tử trong iframe: chưa switch.
2. Chờ bằng điều kiện rồi mới switch.
3. Hộp chọn file của hệ điều hành nằm ngoài Selenium.

## 1. Chuyển vào iframe để tìm phần tử

`findElement(By.name("cardNumber"))` ném `NoSuchElementException`, dù mở DevTools vẫn thấy ô đó. Trang thanh toán đặt ô số thẻ trong iframe, còn driver đang tìm ở trang bên ngoài.

```java
wait.until(ExpectedConditions.frameToBeAvailableAndSwitchToIt(By.cssSelector("iframe#payment")));
driver.findElement(By.name("cardNumber")).sendKeys("4111111111111111");
driver.switchTo().defaultContent();
```

Quên dòng cuối thì các lệnh sau vẫn tìm trong iframe và lại báo không thấy.

## 2. Chuyển sang tab mới bằng window handle

Mắt bạn thấy tab mới, còn driver vẫn ở tab cũ. Lưu handle hiện tại trước khi bấm, chờ `numberOfWindowsToBe(2)`, rồi chuyển sang handle còn lại. Xong việc thì `close()` và quay về handle đã lưu.

## 3. Xử lý alert trước khi gọi lệnh khác

Gọi `findElement` khi alert đang mở là gặp `UnhandledAlertException`. Xử lý alert trước:

```java
Alert alert = wait.until(ExpectedConditions.alertIsPresent());
alert.accept();   // hoặc dismiss(), getText()
```

## 4. Upload file trên Grid với `LocalFileDetector`

`sendKeys` vào input file chỉ gửi đường dẫn. Trên Grid, Chrome nằm ở máy khác và máy đó không có file. Thêm `((RemoteWebDriver) driver).setFileDetector(new LocalFileDetector())` để client gửi file sang node trước.

Chiều download thì đặt thư mục tải trong `ChromeOptions`, hoặc tải thẳng URL bằng HTTP client rồi kiểm nội dung.

## Câu hỏi nối tiếp

- **Input file bị ẩn?** Cứ `sendKeys` vào nó; mặc định WebDriver không đòi input file phải hiện, trừ khi bật `strictFileInteractability`.
- **iframe lồng iframe?** Switch từng lớp; `parentFrame()` lùi một lớp.
- **Bẫy:** Chọn file bằng `Robot` hay AutoIt chạy được trên máy bạn, rồi hỏng khi chạy headless hoặc trên Grid vì ở đó không có hộp thoại để bấm.
