---
title: "Một agent mở PR 1.400 dòng, test xanh hết: bạn duyệt thế nào?"
level: senior
access: pro_only
order: 740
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
  wrong:
    - "Chia đều sự chú ý cho 1.400 dòng thì tới vùng nguy hiểm đã mỏi; phần đổi tên máy kiểm nhanh và chắc hơn."
    - "Test xanh chỉ chứng minh điều test có kiểm. Lỗi ở tiền, quyền hay migration lên production thì sửa sau rất đắt."
    - "AI duyệt lượt đầu thì được, nhưng trách nhiệm ở vùng tiền, quyền, PII, migration vẫn phải do người ký."
---

## Trả lời ngắn

**Không đọc từ dòng 1 tới 1.400.** Để **máy chạy hết cổng kiểm**, rồi **phân loại theo rủi ro**: tiền, quyền, migration thì đọc từng dòng.

```mermaid
flowchart TD
  A["PR 1.400 dòng"] --> B["Máy chạy cổng kiểm"]
  B --> C["Chia: đổi tên, test, logic"]
  C --> D["Phân loại rủi ro"]
  D -->|"tiền, quyền, PII"| E["Đọc từng dòng"]
  D -->|"đổi tên, format"| F["Duyệt lướt"]
```

**3 ý phải nói:**

1. PR trộn đổi tên với đổi logic thì chia.
2. Đòi test hành vi cũ trước refactor.
3. Người ký vùng rủi ro cao.

## 1. Quy trình duyệt?

Giống kiểm hàng nhập kho: máy quét mã vạch kiểm số lượng trước, người chỉ mở kiểm kỹ những thùng hàng giá trị cao.

- Máy chạy: compile, test, ArchUnit, linter, quét secret và thư viện, lint migration.
- PR trộn đổi tên với đổi logic: yêu cầu tách thành hai PR.
- Người đọc kỹ vùng rủi ro, lướt phần còn lại.

## 2. Phân loại rủi ro thế nào?

| Mức | Vùng | Cách duyệt |
|---|---|---|
| Cao | tiền, quyền, dữ liệu cá nhân, migration, concurrency | đọc từng dòng |
| Vừa | logic nghiệp vụ thường | đọc kỹ, chạy thử |
| Thấp | đổi tên, format, tài liệu | duyệt lướt |

## 3. Test do agent viết có tin được không?

Test cùng agent viết sau code hay kiểm lại đúng điều nó tin, kể cả lỗi. Dùng mutation test (PIT) để xem test có thật sự bắt được thay đổi hành vi.

## Câu hỏi nối tiếp

- **AI duyệt PR được không?** Được ở lượt đầu, nhưng người ký vùng rủi ro cao.
- **Vì sao PR do AI viết khó duyệt?** To, trộn nhiều loại thay đổi, viết tự tin nên lỗi trông như đúng.
- **Bẫy:** "Test xanh hết nên merge được." Test cùng agent viết có thể khẳng định chính lỗi của nó.
