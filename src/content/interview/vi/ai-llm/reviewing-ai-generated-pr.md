---
title: "Một agent mở PR 1.400 dòng, test xanh hết: bạn duyệt thế nào?"
level: senior
access: pro
order: 100
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
---

## Trả lời ngắn

Không đọc từ dòng 1 tới dòng 1.400. Trước hết để máy chạy hết cổng kiểm (compile, test, ArchUnit, linter, quét phụ thuộc và secret, lint migration). Rồi phân loại theo rủi ro: file chạm tiền, quyền, dữ liệu cá nhân, migration, concurrency được đọc từng dòng; phần còn lại duyệt lướt. PR trộn đổi tên máy móc với đổi logic thì yêu cầu chia, và đòi test đặc tả hành vi cũ trước refactor.

## Giải thích sâu

### Vì sao PR do AI viết khó duyệt

- Code trông đúng: cú pháp chuẩn, tên đẹp, mô tả tự tin.
- Test do cùng agent viết hay kiểm lại đúng điều nó tin; xanh không có nghĩa là bắt được lỗi.
- Lỗi thường ở chỗ diff không cho thấy: bất biến nghiệp vụ, thiếu kiểm quyền, migration không tương thích với bản đang chạy, transaction bị mất khi tách hàm.

### Quy trình

1. Mô tả PR theo mẫu: nguồn, có đổi hành vi không, vùng rủi ro, migration và rollback, đã kiểm thế nào.
2. Chia: (a) đổi tên bằng IDE, (b) test đặc tả, merge trước, (c) thay đổi logic.
3. Mutation test (PIT) cho gói quan trọng: mutant sống sót là test chưa kiểm.
4. AI duyệt lượt đầu để tóm tắt và tìm lỗi phổ biến; người ký cho vùng rủi ro cao.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Nhờ một AI khác duyệt có đủ không?" → hữu ích cho lượt đầu, nhưng hay trượt cùng loại lỗi và không chịu trách nhiệm.
- Ý ghi điểm: biến quy ước thành test (ArchUnit) để agent đọc được lỗi và tự sửa.
- **Hiểu lầm thường gặp:** "212 test xanh nghĩa là không đổi hành vi."
