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
    - "Test này sinh ra để khoá hành vi cũ; sửa nó cho khớp là tự tắt đúng cái chuông báo động."
    - "Với tiền, lệch 1 đồng nhân lên qua hàng triệu giao dịch, và bên đối soát có thể đang khớp từng đồng."
---

## Trả lời ngắn

**Khoá hành vi hiện tại trước** bằng **characterization test**, rồi **refactor từng bước nhỏ**, test luôn xanh, qua nhiều PR nhỏ. **Không trộn refactor với thay đổi nghiệp vụ**.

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

## 1. Method 300 dòng không có test: làm theo bước nào?

Giống sửa nhà đang có người ở: chụp ảnh hiện trạng trước, sửa từng phòng, phòng nào xong mới sang phòng khác.
1. **Characterization test**: chạy trên nhiều input thật, lưu output, kể cả case "sai" mà hệ thống đang dựa vào.
2. Tách phụ thuộc (thời gian, DB, HTTP) ra tham số để test được.
3. Refactor cơ học bằng IDE: extract method, rename.
4. Rủi ro cao: **chạy song song** cũ và mới, log chênh lệch, bật dần bằng feature flag.

## 2. Test lệch 1 đồng thì sao?

Đây là **thay đổi hành vi**: **revert bước đó** và hỏi owner.
- Nguyên nhân hay gặp: đổi chỗ làm tròn, hoặc `double` lẫn vào.
- Không sửa test cho khớp kết quả mới: test đó đang khoá hành vi.

## 3. Khi nào không nên refactor?

Code ổn định không ai sửa, module sắp bị thay, ngay trước release lớn, hoặc không có cách kiểm tra hành vi. Chỉ cải thiện phần mình đang chạm vào.

## Câu hỏi nối tiếp

- **Test có thể cản refactor không?** Có: test mock mọi thứ sẽ vỡ khi đổi cấu trúc dù hành vi không đổi.
- **Đo thành công bằng gì?** Số sự cố và rollback, không phải điểm Sonar.
- **Bẫy:** "Viết lại một lần cho xong." Viết lại toàn bộ là nơi dự án chết; đi từng bước, luôn deploy được.
