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

Để máy chạy hết cổng kiểm, yêu cầu tách đổi tên khỏi đổi logic, rồi đọc từng dòng ở vùng tiền, quyền, dữ liệu cá nhân, migration.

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

## 1. Một dấu `>=` lẫn giữa hàng trăm dòng đổi tên

Agent đổi `getUser` thành `findUser` ở khắp repo, và trong cùng PR sửa điều kiện miễn phí ship từ `>=` thành `>`. Thế là đơn vừa chạm mức 500.000 đồng lại phải trả ship. Đọc lần lượt từ đầu thì tới dòng đó mắt đã mỏi.

Nên trả PR lại, xin tách làm hai: một PR chỉ đổi tên, một PR đổi logic. PR đổi tên có compiler và test kiểm gần hết, bạn chỉ cần lướt.

## 2. Việc của máy, việc của người

Trước khi mở diff, CI phải xong:

- compile, test, linter
- ArchUnit
- quét secret và thư viện
- lint migration

Phần còn lại xếp theo thiệt hại nếu sai. Tiền, quyền, dữ liệu cá nhân, migration và code chạy đồng thời thì đọc từng dòng, phải có người ký. Logic nghiệp vụ thường thì đọc kỹ rồi chạy thử. Format và tài liệu thì lướt.

## 3. Bộ test xanh do chính agent viết

Agent viết `>` rồi viết test theo code đó, nên test xác nhận luôn cái sai. Đòi test hành vi cũ trước refactor: đơn 500.000 đồng được miễn ship, xanh trên code cũ. Vùng quan trọng thì thêm mutation test (PIT): nó tự sửa code xem test có đỏ không.

## Câu hỏi nối tiếp

- **AI duyệt PR được không?** Được ở lượt đầu. Vùng rủi ro cao vẫn cần người ký.
- **Vì sao PR do AI viết khó duyệt?** PR to, trộn nhiều loại thay đổi, code gọn nên chỗ sai trông như đúng.
- **Bẫy:** Thấy test xanh hết là bấm merge. Nếu test và code cùng một agent viết, màu xanh chỉ cho biết chúng khớp nhau.
