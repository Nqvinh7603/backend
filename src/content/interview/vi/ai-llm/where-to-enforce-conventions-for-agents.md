---
title: "40% PR của coding agent bị trả về vì sai quy ước mà “ai trong team cũng biết”. Bạn đặt các quy ước đó ở đâu?"
level: senior
access: pro
order: 640
subtopic: ai-written-code
tags: [ai-agent, archunit, architecture-test, guardrails]
posts: [codebase-than-thien-voi-ai-agent]
related: [agent-disables-flaky-tests, how-to-test-llm-output, function-calling-who-executes-tools]
---

## Trả lời ngắn

Mỗi quy tắc đặt ở **mức rẻ nhất mà vẫn đủ chắc**: thứ cần hiểu vào **AGENTS.md**, thứ phải luôn đúng vào **check tự động** (ArchUnit, linter), thứ không được làm vào **hook, quyền hoặc CI chặn cứng**, còn phán đoán thiết kế để **người review**. Quy ước chỉ nằm trong đầu người review thì **với agent nó không tồn tại**. Một nhận xét review lặp lại **lần thứ ba** thì viết thành check.

## 1. Bốn mức đặt quy tắc?

| Mức | Dùng cho |
|---|---|
| AGENTS.md | Lệnh, cấu trúc, "sửa X thì xem package Y" |
| Check tự động | Bất biến kiến trúc, API bị cấm, định dạng |
| Hook, quyền, branch protection | Không sửa migration đã chạy, không đọc `.env`, không push thẳng `main` |
| Người review | Thiết kế, nghiệp vụ, đánh đổi |

## 2. ArchUnit có lý do trông thế nào?

```java
@ArchTest
static final ArchRule controllersGoThroughServices =
    noClasses().that().resideInAPackage("..web..")
        .should().dependOnClassesThat().resideInAPackage("..persistence..")
        .because("controller gọi service, không gọi repository");

@ArchTest
static final ArchRule noSystemClock =
    noClasses().should().callMethod(LocalDateTime.class, "now")
        .because("inject java.time.Clock để test điều khiển được thời gian");
```

- **`because(...)`** biến lỗi đỏ thành **hướng dẫn sửa**; agent đọc và tự sửa vòng sau.
- Code cũ còn vi phạm: **`FreezingArchRule`** chỉ chặn vi phạm mới.

## 3. Vì sao tốc độ của check quan trọng?

- Check vô dụng nếu chạy chậm: agent **không chạy bộ test 14 phút** sau mỗi lần sửa.
- Đưa test module **xuống dưới 60 giây**, ghi lệnh trong AGENTS.md.
- Đo hiệu quả: **tỉ lệ PR của agent merge không cần sửa**, **số vòng CI mỗi PR**.

## Tóm tắt

- Hiểu → AGENTS.md; luôn đúng → check; cấm → hook/CI; phán đoán → người.
- Nhận xét lặp lần ba thì thành check.
- `because()` cho thông báo lỗi tự giải thích.
- Check phải nhanh để agent chạy trong vòng lặp.

## Câu hỏi nối tiếp

- **Chặn cứng "không sửa Flyway migration đã có trên `main`"?** Bước CI so nội dung file và hook chặn sửa; một dòng AGENTS.md chỉ là lời nhắc.
- **Ngôn ngữ khác dùng gì?** dependency-cruiser hoặc eslint-plugin-boundaries cho TypeScript, import-linter cho Python.
- **AGENTS.md là gì?** Định dạng Markdown mở, như một README cho coding agent (lệnh build/test, cấu trúc, quy ước); nhiều công cụ đọc nó, file gần thư mục đang sửa nhất được ưu tiên.
- **Bẫy:** "Viết thêm quy tắc vào file ngữ cảnh là đủ." File càng dài, agent càng dễ bỏ qua.

::::deep[FreezingArchRule cho codebase cũ]
Thêm một rule mới vào codebase có sẵn 300 vi phạm thì build đỏ ngay, và không ai sửa hết trong một PR. `FreezingArchRule.freeze(rule)` ghi lại các vi phạm hiện có vào một "violation store" (file trong repo); lần chạy sau chỉ fail khi có **vi phạm mới**, và tự xoá vi phạm cũ khỏi store khi chúng được sửa. Số vi phạm chỉ có thể giảm, không thể tăng.
::::

::::deep[Viết AGENTS.md / CLAUDE.md thế nào]
| Mục | Ví dụ |
|---|---|
| Lệnh | `./mvnw -q -pl order test` (khoảng 20 s) |
| Cấu trúc | Package theo feature, file mẫu để bắt chước |
| Quy ước | "controller gọi service" (kèm: được kiểm bởi ArchitectureTest) |
| Không làm | Không sửa migration đã có trên `main`, không thêm `@Disabled` |

- Ngắn (tài liệu Claude Code khuyên dưới 200 dòng), cụ thể; không câu chung chung ("viết code sạch"), không chép README, không secret.
- Claude Code đọc AGENTS.md khi repo không có CLAUDE.md, hoặc import bằng dòng `@AGENTS.md` để có một nguồn cho mọi công cụ. File ngữ cảnh không phải cấu hình bắt buộc; muốn chặn một hành động thì dùng hook.
- Ghi thời gian chạy của từng lệnh: agent lặp sửa → chạy → đọc lỗi nhiều lần, biết lệnh nào 20 s, lệnh nào 14 phút thì chạy lệnh nhanh trong vòng lặp và lệnh đầy đủ ở cuối.
::::
