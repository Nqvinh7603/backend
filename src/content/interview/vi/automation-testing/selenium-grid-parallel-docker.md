---
title: "Chạy test Selenium song song với Selenium Grid và Docker thế nào? Cần chú ý gì?"
level: senior
access: pro
order: 540
subtopic: flaky-ci
tags: [selenium-grid, parallel, docker, remotewebdriver]
related: [testng-vs-junit5-automation, selenium-headless-ci-github-actions, selenium-webdriver-architecture-w3c]
quiz:
  question: "Grid trong Docker hay báo trình duyệt crash khi mở trang nặng. Cấu hình nào hay bị quên?"
  options:
    - "Chưa bật implicit wait trên node"
    - "Bộ nhớ chia sẻ /dev/shm quá nhỏ: cần shm_size 2g"
    - "Chưa cài Java trong container node"
    - "Thiếu cổng 22 cho SSH"
  answer: 1
  why: "Chrome dùng /dev/shm, mặc định trong Docker chỉ 64MB nên tab nặng làm trình duyệt crash. Đặt shm_size: 2gb cho container node (hoặc mount /dev/shm)."
  wrong:
    - "Implicit wait chỉ quyết định chờ tìm phần tử bao lâu, và đặt từ code test. Nó không làm trình duyệt crash."
    - "Image node chính thức của Selenium đã có sẵn Java. Thiếu Java thì node không khởi động được, chứ không crash lúc mở trang."
    - "Grid nói chuyện qua HTTP, không dùng SSH. Cổng 22 không liên quan tới việc trình duyệt crash."
---

## Trả lời ngắn

Test xin trình duyệt qua `RemoteWebDriver`, Grid chuyển yêu cầu tới node còn trống. Dựng Grid bằng Docker. Chạy song song chỉ có ích khi các test độc lập.

```mermaid
flowchart LR
  T["Test, 8 thread"] -->|"RemoteWebDriver"| R["Grid :4444<br/>router + hàng đợi"]
  R --> N1["Node Chrome x4"]
  R --> N2["Node Firefox x4"]
```

**3 ý phải nói:**

1. Grid chia phiên trình duyệt cho các node.
2. Mỗi thread một driver, mỗi test dữ liệu riêng.
3. Số phiên tuỳ CPU và RAM.

## 1. Kết nối Selenium Grid bằng `RemoteWebDriver`

Thay `new ChromeDriver()` bằng đoạn dưới là Chrome không còn mở trên máy chạy test. Grid ở cổng 4444 tìm node rảnh rồi mở phiên ở đó, hết chỗ thì yêu cầu nằm chờ trong hàng đợi.

```java
var options = new ChromeOptions();
WebDriver driver = new RemoteWebDriver(URI.create("http://grid:4444").toURL(), options);
```

Trong Docker Compose, khai một container `selenium/hub` và vài container `selenium/node-chrome`. Thử nhanh thì chỉ cần `selenium/standalone-chrome`.

## 2. Tăng `shm_size` để Chrome không crash

Docker mặc định chỉ cho 64 MB bộ nhớ chia sẻ `/dev/shm`, mà Chrome dùng nhiều vùng này. Gặp trang nặng là trình duyệt crash. Đặt `shm_size: 2gb` cho từng node Chrome.

## 3. Chọn số phiên theo CPU và RAM

Mỗi Chrome cần khoảng 1 CPU và 1 GB RAM. Máy 4 CPU mở 8 phiên thì chúng giành CPU của nhau, test chậm rồi timeout. Chạy suite ở từng mức, chọn mức nhanh nhất mà không đỏ thêm.

## 4. Tách driver và dữ liệu cho từng test

Hai test chung giỏ hàng chạy cùng lúc thì test này xoá mất món test kia vừa thêm. Trước khi bật song song, rà lại:

- Driver nằm trong `ThreadLocal`, quit ở bước after.
- Dữ liệu có hậu tố duy nhất, không dùng chung tài khoản.
- Test upload file có `LocalFileDetector`.

## Câu hỏi nối tiếp

- **Grid trên Kubernetes tự co giãn?** Được, KEDA tăng node theo độ dài hàng đợi.
- **Grid tự dựng hay dịch vụ cloud?** Cloud có Safari thật và nhiều phiên bản; tự dựng rẻ hơn, dữ liệu không ra ngoài.
- **Bẫy:** Bật song song khi test B còn cần dữ liệu test A để lại. Suite nhanh hơn thật, nhưng đỏ ngẫu nhiên mỗi lần một chỗ.
