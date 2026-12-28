---
title: "Bạn refactor code legacy không có test thế nào cho an toàn, và khi nào không refactor?"
level: senior
access: pro_only
order: 640
subtopic: clean-code
tier: extended
tags: [refactoring, legacy-code, testing]
posts: [clean-code-loi-boundary-va-refactor, design-pattern-qua-refactor, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [code-complexity-and-dry, strategy-pattern-spring, clean-code-naming-and-functions]
quiz:
  question: "Refactor hàm tính phí legacy; characterization test cho thấy một case lệch 1 đồng so với trước. Làm gì?"
  options:
    - "Coi là thay đổi hành vi: revert và hỏi owner"
    - "Giữ bản mới, vì có thể bản cũ vốn tính sai"
    - "Sửa characterization test cho khớp output mới"
    - "Bỏ qua, vì 1 đồng nằm trong sai số làm tròn"
  answer: 0
  why: "Lệch kết quả, dù 1 đồng, là thay đổi hành vi, có thể có hệ thống đang dựa vào. Sửa test cho khớp là phá đúng thứ test dùng để khoá hành vi."
  wrong:
    - "Refactor không được đổi kết quả. Bản cũ sai hay không là việc owner quyết, sửa ở một thay đổi riêng."
    - "Test này sinh ra để khoá hành vi cũ; sửa nó cho khớp thì không còn gì báo khi hành vi bị đổi."
    - "Với tiền, lệch 1 đồng nhân lên qua hàng triệu giao dịch, và bên đối soát có thể đang khớp từng đồng."
---

## Trả lời ngắn

Ghi lại hành vi hiện tại bằng characterization test rồi mới refactor từng bước nhỏ, test luôn xanh. Thay đổi nghiệp vụ để ở PR riêng.

```mermaid
flowchart TD
  A["Characterization test<br/>khoá hành vi hiện tại"] --> B["Refactor một bước nhỏ"]
  B --> C["Test còn xanh?"]
  C -->|"Có"| D["PR nhỏ, merge"]
  C -->|"Không, lệch kết quả"| E["Revert, hỏi owner"]
  D --> B
```

**3 ý phải nói:**

1. Ghi lại kết quả hiện tại trước khi sửa.
2. Bước nhỏ, PR nhỏ.
3. Lệch dù 1 đồng là thay đổi hành vi.

## 1. Các bước refactor method 300 dòng chưa có test

Trước khi sửa dòng nào, cho method tính phí chạy qua nhiều input thật và lưu output để làm characterization test. Giữ cả kết quả trông có vẻ sai, vì hệ thống khác có thể đang dựa vào. Giờ hệ thống, DB và HTTP thì đưa ra tham số để lần chạy nào cũng cùng kết quả.

Có test rồi thì dùng extract method và rename của IDE, xong mỗi bước lại chạy test. Phần rủi ro cao thì chạy song song code cũ và mới, log chênh lệch rồi chuyển dần bằng feature flag.

## 2. Characterization test lệch 1 đồng thì revert

Nguyên nhân hay gặp là đổi chỗ làm tròn. Ba dòng hàng, mỗi dòng 10.005 đồng, phí 10%: làm tròn từng dòng ra 3 × 1.001 = 3.003 đồng, làm tròn trên tổng ra 3.002.

Kết quả lệch nghĩa là hành vi đã đổi, nên revert bước đó và hỏi owner. Đừng sửa test theo output mới, vì test đó đang giữ hành vi cũ.

## 3. Khi nào không nên refactor?

Để yên code đang ổn định mà không ai sửa, module sắp bị thay, và mọi thứ khi sát ngày release lớn. Không kiểm tra được hành vi thì cũng chưa nên bắt đầu.

## Câu hỏi nối tiếp

- **Test có thể cản refactor không?** Có: test mock mọi thứ sẽ vỡ khi đổi cấu trúc dù hành vi không đổi.
- **Đo thành công bằng gì?** Số sự cố và rollback, không phải điểm Sonar.
- **Bẫy:** Viết lại toàn bộ trong một lần thì suốt thời gian đó không deploy được và dự án dễ bị bỏ dở. Hãy chia nhỏ.
