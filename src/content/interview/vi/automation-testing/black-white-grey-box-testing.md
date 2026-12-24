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

**Black box**: test theo đặc tả, không nhìn code. **White box**: dựa vào cấu trúc code. **Grey box**: test từ ngoài, biết một phần bên trong (DB, API, log).

| Kiểu | Biết gì | Ai hay làm |
|---|---|---|
| Black box | đầu vào, đầu ra | tester |
| White box | code, nhánh | developer |
| Grey box | kiến trúc, DB, API | tester kỹ thuật |

**3 ý phải nói:**

1. Black box tìm lỗi so với yêu cầu.
2. White box tìm nhánh code chưa chạy.
3. Grey box giúp kiểm kết quả tận gốc.

## 1. Ví dụ

Như kiểm tra máy pha cà phê: bấm nút xem ra đúng ly (black box); mở máy xem từng ống (white box); bấm nút và nhìn đồng hồ áp suất (grey box).

## 2. Kỹ thuật đi kèm

- Black box: phân vùng tương đương, giá trị biên, bảng quyết định.
- White box: độ phủ câu lệnh, độ phủ nhánh, unit test.
- Grey box: thao tác UI rồi kiểm bằng SQL, đọc log, gọi API.

## Câu hỏi nối tiếp

- **Tester manual có cần biết code?** Không bắt buộc, nhưng đọc được log, SQL, API giúp báo bug chính xác hơn nhiều.
- **Độ phủ 100% là hết bug?** Không; code chạy qua chưa chắc đã kiểm đúng kết quả.
- **Bẫy:** coi black box là "test bừa không cần kỹ thuật". Nó có kỹ thuật thiết kế ca test rõ ràng.
