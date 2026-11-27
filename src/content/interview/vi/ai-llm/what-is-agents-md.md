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

AGENTS.md là định dạng Markdown mở, giống một README dành cho coding agent: lệnh build, test, cấu trúc, quy ước. Nhiều công cụ đọc nó (Codex, Copilot coding agent, Cursor, Gemini CLI...), và file gần thư mục đang sửa nhất được ưu tiên. Claude Code đọc AGENTS.md khi repo không có CLAUDE.md, hoặc import bằng dòng `@AGENTS.md`. Viết ngắn, cụ thể, kiểm được.

## Giải thích sâu

### Khác README

README cho người: giới thiệu, cài đặt, đóng góp. AGENTS.md cho agent: lệnh chính xác kèm thời gian chạy, ví dụ code để bắt chước, quy ước, những việc không được làm. Định dạng do Agentic AI Foundation thuộc Linux Foundation quản lý.

### Với Claude Code

- Đọc AGENTS.md khi không có CLAUDE.md ở thư mục làm việc hay thư mục cha (từ v2.1.277).
- Repo đã có CLAUDE.md thì thêm `@AGENTS.md` để import, một nguồn cho mọi công cụ.
- Tài liệu khuyên mỗi file dưới 200 dòng; file dài tốn ngữ cảnh và bị tuân theo kém hơn.
- CLAUDE.md là ngữ cảnh, không phải cấu hình bắt buộc; muốn chặn một hành động thì dùng hook.

### Nên có

| Mục | Ví dụ |
| --- | --- |
| Lệnh | `./mvnw -q -pl order test` (khoảng 20 s) |
| Cấu trúc | package theo feature, file mẫu để bắt chước |
| Quy ước | "controller gọi service" (kèm: được kiểm bởi ArchitectureTest) |
| Không làm | không sửa migration đã có trên `main`, không thêm `@Disabled` |

### Không nên có

Câu chung chung ("viết code sạch"), README chép lại, secret hay chuỗi kết nối.

## Mẹo trả lời / Câu hỏi nối tiếp

- Repo nhiều module: AGENTS.md riêng cho từng module; yêu cầu trực tiếp trong chat ghi đè tất cả.
- Nối tiếp: "AGENTS.md đủ để agent theo quy ước chưa?" → chưa; quy tắc bắt buộc phải có check tự động.
- Ghi thời gian chạy của từng lệnh để agent chọn lệnh nhanh khi lặp.
