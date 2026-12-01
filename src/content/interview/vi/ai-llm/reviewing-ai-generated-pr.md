---
title: "Một agent mở PR 1.400 dòng, test xanh hết: bạn duyệt thế nào?"
level: senior
access: pro
order: 730
subtopic: ai-written-code
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
quiz:
  question: "Agent mở PR 1.400 dòng, test xanh hết, trộn đổi tên với đổi logic. Cách duyệt hợp lý?"
  options:
    - "Đọc kỹ từ dòng đầu tới dòng cuối, vì AI có thể sai ở bất kỳ đâu"
    - "Merge luôn vì test xanh, có lỗi thì sửa sau"
    - "Cho máy chạy hết cổng kiểm, chia PR, đọc kỹ vùng rủi ro cao"
    - "Nhờ một agent khác duyệt và để nó ký thay người"
  answer: 2
  why: "Máy chạy cổng kiểm trước (test, ArchUnit, quét secret, lint migration), PR trộn đổi tên với logic thì chia, rồi người đọc từng dòng vùng tiền, quyền, PII, migration. AI duyệt được lượt đầu nhưng người ký vùng rủi ro cao."
---

## Trả lời ngắn

**Không đọc từ dòng 1 tới dòng 1.400.** Để **máy chạy hết cổng kiểm** trước, rồi **phân loại theo rủi ro**: vùng tiền, quyền, PII, migration, concurrency đọc từng dòng, phần còn lại duyệt lướt.

```mermaid
flowchart TD
  A["PR 1.400 dòng"] --> B["Máy chạy cổng kiểm"]
  B --> C["Chia: đổi tên, test, logic"]
  C --> D["Phân loại rủi ro"]
  D -->|"tiền, quyền, PII"| E["Đọc từng dòng"]
  D -->|"đổi tên, format"| F["Duyệt lướt"]
```

**3 ý phải nói:**

1. Máy kiểm trước: **compile, test, ArchUnit, linter, quét phụ thuộc và secret, lint migration**.
2. PR trộn **đổi tên với đổi logic** thì **chia**; đòi **test đặc tả hành vi cũ** merge trước refactor.
3. Test cùng agent viết hay kiểm lại điều nó tin: dùng **mutation test (PIT)**; AI duyệt lượt đầu, **người ký** vùng rủi ro cao.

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

## Câu hỏi nối tiếp

- **Nhờ một AI khác duyệt có đủ không?** Hữu ích cho lượt đầu, nhưng hay trượt cùng loại lỗi và không chịu trách nhiệm.
- **Giảm lỗi lặp lại thế nào?** Biến quy ước thành test (ArchUnit) để agent đọc lỗi và tự sửa.
- **Bẫy:** "212 test xanh nghĩa là không đổi hành vi." Test có thể chỉ khẳng định lại code mới.

::::deep[Vì sao test đặc tả phải merge trước refactor]
Test đặc tả (characterization test) ghi lại hành vi **hiện tại** của code cũ, kể cả các góc lạ. Merge nó trước, trên code cũ, chứng minh test đúng với hành vi đang chạy. Sau đó PR refactor chỉ được xanh nếu giữ nguyên hành vi đó. Nếu test và refactor nằm chung một PR do cùng agent viết, không có gì đảm bảo test mô tả hành vi cũ chứ không phải hành vi mới.
::::
