---
title: "Một agent mở PR 1.400 dòng, test xanh hết: bạn duyệt thế nào?"
level: senior
access: pro
order: 630
subtopic: ai-written-code
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
---

## Trả lời ngắn

**Không đọc từ dòng 1 tới dòng 1.400.** Trước hết để **máy chạy hết cổng kiểm** (compile, test, ArchUnit, linter, quét phụ thuộc và secret, lint migration). Rồi **phân loại theo rủi ro**: file chạm **tiền, quyền, dữ liệu cá nhân, migration, concurrency** đọc từng dòng; phần còn lại duyệt lướt. PR trộn **đổi tên máy móc với đổi logic** thì yêu cầu **chia**, và đòi **test đặc tả hành vi cũ** trước refactor.

## 1. Vì sao PR do AI viết khó duyệt?

- Code **trông đúng**: cú pháp chuẩn, tên đẹp, mô tả tự tin.
- Test do **cùng agent** viết hay kiểm lại đúng điều nó tin: xanh không có nghĩa là bắt được lỗi.
- Lỗi thường ở chỗ **diff không cho thấy**: bất biến nghiệp vụ, thiếu kiểm quyền, migration không tương thích với bản đang chạy, transaction mất khi tách hàm.

## 2. Quy trình duyệt?

1. **Mô tả PR theo mẫu**: nguồn, có đổi hành vi không, vùng rủi ro, migration và rollback, đã kiểm thế nào.
2. **Chia PR**: (a) đổi tên bằng IDE, (b) test đặc tả, merge trước, (c) thay đổi logic.
3. **Mutation test (PIT)** cho gói quan trọng: mutant sống sót là test chưa kiểm.
4. **AI duyệt lượt đầu** để tóm tắt và tìm lỗi phổ biến; **người ký** cho vùng rủi ro cao.

## 3. Phân loại rủi ro thế nào?

| Vùng | Cách duyệt |
|---|---|
| Tiền, quyền, PII, migration, concurrency | Đọc từng dòng |
| Logic nghiệp vụ thường | Đọc theo test đặc tả |
| Đổi tên, format, import | Duyệt lướt, máy đã kiểm |

## Tóm tắt

- Máy kiểm trước: compile, test, ArchUnit, lint, quét secret.
- Đọc kỹ vùng rủi ro cao, lướt phần còn lại.
- Chia PR: đổi tên / test đặc tả / logic.
- Mutation test cho test do AI viết; người ký vùng rủi ro.

## Câu hỏi nối tiếp

- **Nhờ một AI khác duyệt có đủ không?** Hữu ích cho lượt đầu, nhưng hay trượt cùng loại lỗi và không chịu trách nhiệm.
- **Giảm lỗi lặp lại thế nào?** Biến quy ước thành test (ArchUnit) để agent đọc lỗi và tự sửa.
- **Bẫy:** "212 test xanh nghĩa là không đổi hành vi." Test có thể chỉ khẳng định lại code mới.

::::deep[Vì sao test đặc tả phải merge trước refactor]
Test đặc tả (characterization test) ghi lại hành vi **hiện tại** của code cũ, kể cả các góc lạ. Merge nó trước, trên code cũ, chứng minh test đúng với hành vi đang chạy. Sau đó PR refactor chỉ được xanh nếu giữ nguyên hành vi đó. Nếu test và refactor nằm chung một PR do cùng agent viết, không có gì đảm bảo test mô tả hành vi cũ chứ không phải hành vi mới.
::::
