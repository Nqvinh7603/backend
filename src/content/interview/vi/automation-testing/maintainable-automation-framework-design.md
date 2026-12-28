---
title: "Thiết kế một automation framework Java dễ bảo trì cho đội 5–10 tester thế nào?"
level: senior
access: pro_only
order: 660
subtopic: strategy
tags: [framework-design, page-object-model, automation-test, maintainability]
posts: [lo-trinh-automation-test-java]
related: [page-object-model-vs-page-factory, rest-assured-api-vs-ui-tests, selenium-vs-playwright-vs-cypress]
quiz:
  question: "Sau một năm, suite 1.200 test UI chạy 3 giờ và đỏ 5% mỗi đêm, không ai tin kết quả. Việc nào nên làm trước?"
  options:
    - "Thêm 3 lần retry cho mọi test"
    - "Mua thêm máy để chạy song song nhiều hơn"
    - "Viết thêm test để tăng độ phủ"
    - "Đo test flaky và chậm nhất, cách ly, chuyển phần kiểm logic xuống API"
  answer: 3
  why: "Suite không được tin thì vô giá trị. Đo để biết test nào gây nhiễu, cách ly và sửa, đẩy kiểm logic xuống API cho nhanh và ổn định. Retry và thêm máy chỉ giấu vấn đề và tốn tiền hơn."
  wrong:
    - "Retry làm test flaky thành xanh và suite còn chạy lâu hơn. Lỗi thật lúc có lúc không cũng bị che luôn."
    - "Thêm máy thì chạy nhanh hơn nhưng vẫn đỏ 5%, nên kết quả vẫn không ai tin."
    - "Thêm test vào suite đang nhiễu chỉ làm nó chậm và đỏ nhiều hơn. Phải lấy lại niềm tin trước."
---

## Trả lời ngắn

Tách lớp: test gọi page object, page object gọi phần lõi (driver, wait, cấu hình), API client đứng cạnh. Test tự tạo dữ liệu, chạy độc lập, không `sleep`.

```mermaid
flowchart TD
  T["Test: kịch bản nghiệp vụ"] --> P["Page / component object"]
  T --> A["API client, data builder"]
  P --> C["Lõi: DriverFactory, Wait, Config"]
  A --> C
  C --> R["Allure, screenshot, log"]
```

**3 ý phải nói:**

1. Lớp tách bạch, test đọc như kịch bản.
2. Logic xuống API, UI giữ luồng chính.
3. Theo dõi tỉ lệ flaky và thời gian suite.

## 1. Chia thư mục theo lớp: test, page, API

Frontend đổi id nút Thanh toán. 80 test tự tìm nó thì phải sửa 80 chỗ, còn locator nằm trong `CheckoutPage` thì sửa một dòng. Thư mục chia theo ý đó:

```text
src/test/java/
  tests/checkout/        kịch bản, chỉ gọi page và API
  pages/, components/    locator + hành động
  api/, data/            REST Assured client, builder
  core/                  DriverFactory, Waits, Config, listener
```

Code trong `tests/` không đụng tới `WebDriver` hay `By`. Cần sẵn một đơn hàng thì gọi `api/` để tạo, khỏi bấm qua giao diện.

## 2. Quy tắc viết test cho cả đội

Không chốt luật từ đầu thì vài tháng sau mỗi người một kiểu. Tối thiểu cần:

- ArchUnit hoặc lint chặn `Thread.sleep`; code test được review như code sản phẩm.
- PR chạy smoke dưới 10 phút, ban đêm chạy regression song song.
- Retry tối đa một lần và phải ghi lại. Test flaky vào danh sách cách ly, có tên người sửa.

## 3. Xử lý suite có nhiều test flaky

Suite 1.200 test đỏ 5% là 60 test mỗi đêm. Không ai xem hết, nên bug thật nằm trong đó cũng trôi qua. Hãy ngừng viết thêm, đo xem test nào flaky và chậm nhất, cách ly rồi sửa. Test chỉ kiểm logic thì chuyển xuống API.

Sau đó theo dõi thời gian suite, tỉ lệ đỏ oan, số bug bắt trước release.

## Câu hỏi nối tiếp

- **Framework tự viết hay dùng sẵn (Serenity, Selenide)?** Dùng sẵn nếu hợp, rồi viết một lớp mỏng quanh nó.
- **Ai viết test UI?** Tester và dev cùng viết; `data-testid` là phần hai bên thoả thuận với nhau.
- **Bẫy:** Lấy số lượng test làm thành tích thì ai cũng viết thêm, còn test đỏ oan không ai sửa. 200 test luôn đúng có ích hơn 1.200 test không ai tin.
