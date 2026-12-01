---
title: "Bạn refactor code legacy không có test thế nào cho an toàn, và khi nào không refactor?"
level: senior
access: pro
order: 540
subtopic: clean-code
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
---

## Trả lời ngắn

**Khoá hành vi hiện tại trước** bằng **characterization test**, rồi **refactor từng bước nhỏ**, mỗi bước test vẫn xanh, qua **nhiều PR nhỏ**. **Không trộn refactor với thay đổi nghiệp vụ** trong cùng commit.

```mermaid
flowchart TD
  A["Characterization test<br/>khoá hành vi hiện tại"] --> B["Refactor một bước nhỏ"]
  B --> C["Test còn xanh?"]
  C -->|"Có"| D["PR nhỏ, merge"]
  C -->|"Không, lệch kết quả"| E["Revert, hỏi owner"]
  D --> B
```

**3 ý phải nói:**

1. **Khoá hành vi** bằng characterization test: ghi output thật trên nhiều input, kể cả các case "sai" mà hệ thống đang dựa vào.
2. **Bước nhỏ, PR nhỏ**, refactor tách khỏi thay đổi nghiệp vụ; rủi ro cao thì **shadow run + feature flag**.
3. Lệch kết quả, dù 1 đồng, là **thay đổi hành vi**: revert và hỏi owner. Không refactor code **sắp bỏ hoặc không ai cần sửa**.

## 1. Method 300 dòng `if/else` không có test: làm theo bước nào?

1. **Tìm seam** (đường nối để chen test vào): tách dependency (thời gian, DB, HTTP) ra tham số hoặc interface.
2. **Characterization/golden master test**: chạy trên dữ liệu thật đã ẩn danh, lưu output, so từng byte. Logic tiền thì so đến từng đồng.
3. **Refactor cơ học** có IDE hỗ trợ: extract method, rename, gom nhánh theo loại.
4. **Chuyển từng nhánh** sang strategy/class riêng, mỗi PR một nhánh.
5. **Shadow/parallel run** khi rủi ro cao: chạy cả cũ và mới, trả kết quả cũ, log chênh lệch; bật dần bằng feature flag.
6. **Xoá code cũ** khi chênh lệch bằng 0 trong đủ lâu.

## 2. Refactor làm lệch tổng tiền 1 đồng trên 338/20.000 đơn thì sao?

Đây là **thay đổi hành vi**, không phải chi tiết: **revert bước đó**.
- **Nguyên nhân thường gặp**: đổi thời điểm làm tròn (từng dòng vs tổng), hoặc `double` lẫn vào.
- **Thời điểm và cách làm tròn là quy tắc nghiệp vụ**: hỏi kế toán/owner, ghi thành đặc tả có test.
- **Muốn đổi**: làm trong thay đổi riêng, có thông báo và kế hoạch đối soát đơn cũ.

## 3. Test có thể cản refactor không?

Có. Unit test **mock mọi collaborator** kiểm tra **cách gọi** (`verify(repo).save(...)`) chứ không phải kết quả, nên vỡ mỗi khi đổi cấu trúc nội bộ dù hành vi không đổi. Ưu tiên **test hành vi qua API công khai**, dùng fake/Testcontainers cho DB.

## 4. Khi nào không nên refactor?

- Code **ổn định, không ai sửa**.
- Module **sắp bị thay thế**.
- **Ngay trước release lớn**.
- **Không có cách kiểm tra hành vi**.

Áp dụng **boy scout rule**: cải thiện phần mình đang chạm, không mở cuộc đại tu riêng nếu không có lý do kinh doanh.

## Câu hỏi nối tiếp

- **Đưa clean code vào team có codebase cũ?** Thống nhất vài quy tắc; formatter/Sonar chỉ áp cho code mới (quality gate trên "new code"); refactor theo hotspot.
- **Đo thành công bằng gì?** Số incident/rollback và lead time, không phải "điểm Sonar".
- **Sách nên nhắc?** "Working Effectively with Legacy Code" (Feathers): legacy là code không có test.
- **Bẫy:** "Refactor lớn một lần cho xong." Big-bang rewrite là nơi dự án chết; đi từng bước, luôn deploy được.
