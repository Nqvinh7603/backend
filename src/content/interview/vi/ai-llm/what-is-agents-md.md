---
title: "AGENTS.md là gì, khác README và CLAUDE.md thế nào, và nên viết gì trong đó?"
level: mid
access: free
order: 350
tags: [agents-md, ai-agent, claude-code, developer-experience]
posts: [codebase-than-thien-voi-ai-agent]
related: [where-to-enforce-conventions-for-agents, agent-disables-flaky-tests, function-calling-who-executes-tools]
---

## Trả lời ngắn

**AGENTS.md** là định dạng Markdown mở, giống **một README dành cho coding agent**: lệnh build, test, cấu trúc, quy ước. Nhiều công cụ đọc nó (Codex, Copilot coding agent, Cursor, Gemini CLI…), và **file gần thư mục đang sửa nhất được ưu tiên**. Claude Code đọc AGENTS.md khi repo **không có CLAUDE.md**, hoặc import bằng dòng **`@AGENTS.md`**. Viết **ngắn, cụ thể, kiểm được**.

## 1. Khác README thế nào?

| | README | AGENTS.md |
|---|---|---|
| Cho ai | Người | Coding agent |
| Nội dung | Giới thiệu, cài đặt, đóng góp | Lệnh chính xác kèm thời gian chạy, ví dụ code để bắt chước, quy ước, việc không được làm |

Định dạng do **Agentic AI Foundation** thuộc Linux Foundation quản lý.

## 2. Với Claude Code thì sao?

- Đọc AGENTS.md khi **không có CLAUDE.md** ở thư mục làm việc hay thư mục cha (từ v2.1.277).
- Repo đã có CLAUDE.md thì thêm **`@AGENTS.md`** để import: **một nguồn** cho mọi công cụ.
- Tài liệu khuyên mỗi file **dưới 200 dòng**; file dài tốn ngữ cảnh và bị tuân theo kém hơn.
- CLAUDE.md là **ngữ cảnh**, không phải cấu hình bắt buộc; muốn chặn một hành động thì dùng **hook**.

## 3. Nên có gì?

| Mục | Ví dụ |
|---|---|
| Lệnh | `./mvnw -q -pl order test` (khoảng 20 s) |
| Cấu trúc | Package theo feature, file mẫu để bắt chước |
| Quy ước | "controller gọi service" (kèm: được kiểm bởi ArchitectureTest) |
| Không làm | Không sửa migration đã có trên `main`, không thêm `@Disabled` |

## 4. Không nên có gì?

- Câu **chung chung** ("viết code sạch").
- **README chép lại**.
- **Secret** hay chuỗi kết nối.

## Tóm tắt

- AGENTS.md: README cho agent, định dạng mở, nhiều công cụ đọc.
- File gần nhất được ưu tiên; repo nhiều module có file riêng từng module.
- Claude Code: đọc khi không có CLAUDE.md, hoặc import `@AGENTS.md`.
- Ngắn (< 200 dòng), cụ thể, có lệnh kèm thời gian chạy.

## Câu hỏi nối tiếp

- **AGENTS.md đủ để agent theo quy ước chưa?** Chưa: quy tắc bắt buộc phải có check tự động.
- **Nhiều file mâu thuẫn thì sao?** File gần nhất thắng; yêu cầu trực tiếp trong chat ghi đè tất cả.
- **Bẫy:** "Càng nhiều quy tắc càng tốt." File dài bị tuân theo kém hơn và tốn ngữ cảnh.

::::deep[Vì sao ghi thời gian chạy của từng lệnh]
Agent lặp vòng sửa → chạy → đọc lỗi nhiều lần trong một việc. Biết `./mvnw -q -pl order test` mất 20 s còn toàn bộ `verify` mất 14 phút, agent sẽ chạy lệnh nhanh trong vòng lặp và chỉ chạy lệnh đầy đủ ở cuối. Không có con số, agent hoặc chạy lệnh chậm sau mỗi sửa đổi (rất lâu), hoặc bỏ qua test (rủi ro).
::::
