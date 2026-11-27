---
title: "40% PR của coding agent bị trả về vì sai quy ước mà “ai trong team cũng biết”. Bạn đặt các quy ước đó ở đâu?"
level: senior
access: pro
order: 360
tags: [ai-agent, archunit, architecture-test, guardrails]
posts: [codebase-than-thien-voi-ai-agent]
related: [what-is-agents-md, agent-disables-flaky-tests, how-to-test-llm-output]
---

## Trả lời ngắn

Mỗi quy tắc đặt ở mức rẻ nhất mà vẫn đủ chắc: thứ cần hiểu vào AGENTS.md, thứ phải luôn đúng vào check tự động như ArchUnit hay linter, thứ không được làm vào hook, quyền hoặc CI chặn cứng, còn phán đoán thiết kế để người review. Quy ước chỉ nằm trong đầu người review thì với agent nó không tồn tại. Một nhận xét review lặp lại lần thứ ba thì viết thành check.

## Giải thích sâu

### Bốn mức

| Mức | Dùng cho |
| --- | --- |
| AGENTS.md | lệnh, cấu trúc, "sửa X thì xem package Y" |
| Check tự động | bất biến kiến trúc, API bị cấm, định dạng |
| Hook, quyền, branch protection | không sửa migration đã chạy, không đọc `.env`, không push thẳng `main` |
| Người review | thiết kế, nghiệp vụ, đánh đổi |

### ArchUnit có lý do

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

`because(...)` biến lỗi đỏ thành hướng dẫn sửa; agent đọc và tự sửa trong vòng tiếp theo. Code cũ còn vi phạm thì dùng `FreezingArchRule` để chỉ chặn vi phạm mới.

### Vòng phản hồi

Check vô dụng nếu chạy chậm: agent không chạy bộ test 14 phút sau mỗi lần sửa. Đưa test module xuống dưới 60 giây, ghi lệnh trong AGENTS.md. Đo hiệu quả bằng tỉ lệ PR của agent được merge không sửa và số vòng CI mỗi PR.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ví dụ chặn cứng: "không sửa Flyway migration đã có trên `main`" cần bước CI so nội dung file và hook chặn sửa; một dòng AGENTS.md chỉ là lời nhắc.
- Ngôn ngữ khác: dependency-cruiser hoặc eslint-plugin-boundaries cho TypeScript, import-linter cho Python.
- **Hiểu lầm thường gặp:** viết thêm quy tắc vào file ngữ cảnh là đủ. File càng dài, agent càng dễ bỏ qua.
