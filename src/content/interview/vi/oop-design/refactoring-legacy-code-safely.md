---
title: "Bạn refactor code legacy không có test thế nào cho an toàn, và khi nào không refactor?"
level: senior
access: pro
order: 270
tags: [refactoring, legacy-code, testing]
posts: [clean-code-loi-boundary-va-refactor, design-pattern-qua-refactor, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [code-complexity-and-dry, strategy-pattern-spring, clean-code-naming-and-functions]
---

## Trả lời ngắn

Khoá hành vi hiện tại trước bằng characterization test (ghi lại output thật trên nhiều input, kể cả các case "sai" mà hệ thống đang dựa vào), rồi refactor từng bước nhỏ, mỗi bước test vẫn xanh, qua nhiều PR nhỏ, và không bao giờ trộn refactor với thay đổi nghiệp vụ trong cùng commit. Không refactor khi code sắp bị bỏ, không ai cần sửa nó, hoặc chi phí rủi ro lớn hơn lợi ích.

## Giải thích sâu

### Các bước với một method 300 dòng `if/else`
1. **Tìm seam** để đưa vào test: tách dependency (thời gian, DB, HTTP) ra tham số hoặc interface.
2. **Characterization/golden master test**: chạy trên dữ liệu thật đã ẩn danh, lưu output, so sánh từng byte. Với logic tiền, so đến từng đồng.
3. **Refactor cơ học** có IDE hỗ trợ: extract method, rename, gom nhánh theo loại.
4. **Chuyển từng nhánh** sang strategy/class riêng, mỗi PR một nhánh.
5. **Shadow/parallel run** khi rủi ro cao: chạy cả cũ và mới, trả kết quả cũ, log chênh lệch; bật dần bằng feature flag.
6. Xoá code cũ khi số chênh lệch bằng 0 trong đủ lâu.

### Refactor làm lệch tổng tiền 1 đồng trên 338/20.000 đơn
Đây là **thay đổi hành vi**, không phải chi tiết: revert bước đó. Nguyên nhân thường là đổi thời điểm làm tròn (làm tròn từng dòng vs làm tròn tổng) hoặc `double` lẫn vào. Thời điểm và cách làm tròn là quy tắc nghiệp vụ: hỏi kế toán/owner, ghi thành đặc tả có test; nếu quyết định đổi thì làm trong thay đổi riêng, có thông báo và kế hoạch đối soát đơn cũ.

### Test cũng có thể cản refactor
Unit test mock mọi collaborator kiểm tra *cách gọi* (`verify(repo).save(...)`) chứ không phải kết quả, nên vỡ mỗi khi đổi cấu trúc nội bộ dù hành vi không đổi. Ưu tiên test hành vi qua API công khai, dùng fake/Testcontainers cho DB.

### Khi nào không refactor
Code ổn định không ai sửa; module sắp thay thế; ngay trước release lớn; không có cách kiểm tra hành vi. Áp dụng "boy scout rule": cải thiện phần mình đang chạm, không mở cuộc đại tu riêng nếu không có lý do kinh doanh.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đưa clean code vào team có codebase cũ: thống nhất vài quy tắc, tự động hoá bằng formatter/Sonar chỉ áp cho code mới (quality gate trên "new code"), refactor theo hotspot.
- Nhắc sách "Working Effectively with Legacy Code" (Feathers): định nghĩa legacy là code không có test.
- Senior: đo bằng số incident/rollback và lead time, không phải "điểm Sonar".
- **Hiểu lầm thường gặp:** "Refactor lớn một lần cho xong". Big-bang rewrite là nơi các dự án chết; đi từng bước, luôn deploy được.
