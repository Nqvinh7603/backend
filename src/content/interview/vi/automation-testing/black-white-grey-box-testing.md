---
title: "Black box, white box và grey box testing khác nhau thế nào?"
level: junior
access: pro
order: 120
subtopic: manual-basics
tags: [black-box, white-box, grey-box, manual-testing]
related: [verification-vs-validation-testing, equivalence-partitioning-boundary-value, sql-for-testers-verify-data]
quiz:
  question: "Tester test màn chuyển tiền qua giao diện, sau đó mở database kiểm bảng giao dịch và log. Đó là kiểu gì?"
  options:
    - "Black box, vì test qua giao diện"
    - "White box, vì đọc từng dòng code"
    - "Unit testing"
    - "Grey box: test từ ngoài nhưng biết một phần bên trong"
  answer: 3
  why: "Grey box kết hợp: thao tác như người dùng nhưng dùng hiểu biết về bên trong (DB, API, log) để chọn ca test và kiểm kết quả. White box là dựa vào cấu trúc code, như độ phủ nhánh."
  wrong:
    - "Black box chỉ nhìn input và output từ bên ngoài. Mở database và log là đã dùng hiểu biết về bên trong."
    - "Tester ở đây không đọc code. White box là thiết kế test từ cấu trúc code, như phủ từng nhánh."
    - "Unit test kiểm một hàm hay class riêng lẻ trong code, không đi qua giao diện và database thật."
---

## Trả lời ngắn

Black box test theo đặc tả, không nhìn code. White box dựa vào cấu trúc code. Grey box test từ ngoài nhưng biết một phần bên trong (DB, log).

| Kiểu | Biết gì | Ai hay làm |
|---|---|---|
| Black box | đầu vào, đầu ra | tester |
| White box | code, nhánh | developer |
| Grey box | kiến trúc, DB, API | tester kỹ thuật |

**3 ý phải nói:**

1. Black box tìm lỗi so với yêu cầu.
2. White box tìm nhánh code chưa chạy.
3. Grey box giúp kiểm kết quả tận gốc.

## 1. Một lỗi phí chuyển tiền qua black, white và grey box

Đặc tả ghi: chuyển từ 50 triệu trở lên thì phí 10.000 đồng. Code viết thế này:

```java
long fee(long amount) {
    if (amount > 50_000_000) return 10_000;
    return 0;
}
```

Người test black box chỉ cầm đặc tả. Họ chuyển đúng 50 triệu, thấy phí bằng 0 và báo bug.

Developer test white box nhìn vào `if`, thấy hai nhánh và viết hai test: 60 triệu và 1 triệu. Cả hai xanh, độ phủ nhánh 100%, mà lỗi thiếu dấu `=` vẫn còn.

Người test grey box chuyển tiền trên màn hình rồi mở bảng giao dịch bằng SQL. Họ thấy cả thứ màn hình không hiện, như giao dịch ghi trùng.

## 2. Kỹ thuật của black box, white box và grey box

Black box có phân vùng tương đương, giá trị biên và bảng quyết định; chính giá trị biên đã bắt được lỗi ở trên. White box đo bằng độ phủ câu lệnh và nhánh, thường qua unit test. Grey box cần biết SQL, đọc log và gọi API.

Đi làm thì dùng cả ba: developer lo white box, tester lo black box, thêm grey box ở phần tiền.

## Câu hỏi nối tiếp

- **Tester manual có cần biết code không?** Không bắt buộc. Đọc log, viết được `SELECT` thì báo bug chính xác hơn.
- **Độ phủ 100% là hết bug chưa?** Chưa, như ví dụ trên. Độ phủ chỉ nói code đã chạy.
- **Bẫy:** Coi black box là bấm thử tuỳ hứng thì dễ bỏ sót đúng con số 50 triệu.
