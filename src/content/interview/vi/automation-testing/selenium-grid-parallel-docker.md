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

**Selenium Grid** nhận yêu cầu mở trình duyệt qua `RemoteWebDriver` và chuyển tới **node** còn trống. Dựng bằng **Docker**; test phải **độc lập** thì song song mới có ích.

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

## 1. Dựng và nối

Như tổng đài taxi: khách gọi một số, tổng đài điều xe rảnh.

```java
var options = new ChromeOptions();
WebDriver driver = new RemoteWebDriver(URI.create("http://grid:4444").toURL(), options);
```

Docker Compose: một container `selenium/hub`, vài container `selenium/node-chrome` (đặt `shm_size: 2gb`). Thử nhanh thì `selenium/standalone-chrome`.

## 2. Bao nhiêu phiên song song?

Mỗi Chrome cần khoảng 1 CPU và 1 GB RAM. Tăng thread vượt sức máy làm test chậm và flaky hơn. Đo thời gian suite ở 2, 4, 8 phiên rồi chọn.

## 3. Trước khi bật song song

- Driver trong `ThreadLocal`, quit ở after.
- Dữ liệu có hậu tố duy nhất, không dùng chung tài khoản.
- Upload file dùng `LocalFileDetector`.

## Câu hỏi nối tiếp

- **Grid trên Kubernetes tự co giãn?** Được, node tăng theo độ dài hàng đợi (KEDA).
- **Grid tự dựng hay dịch vụ cloud?** Cloud có Safari thật, nhiều phiên bản; tự dựng rẻ và dữ liệu không ra ngoài.
- **Bẫy:** bật song song cho suite có test phụ thuộc nhau. Suite nhanh hơn nhưng đỏ ngẫu nhiên.
