---
title: "Git Flow hay trunk-based development? Chọn chiến lược branching cho team thế nào?"
level: mid
access: free
order: 120
tags: [git, branching, trunk-based]
posts: [git-branching-merge-rebase, ci-cd-pipeline-cho-backend, git]
related: [git-merge-vs-rebase, ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment]
---

## Trả lời ngắn

Trunk-based: mọi người merge nhánh ngắn (vài giờ tới 1–2 ngày) vào `main`, `main` luôn deploy được, tính năng dở dang ẩn sau feature flag. Git Flow có `develop`, `release/*`, `hotfix/*`, hợp khi phải duy trì nhiều phiên bản phát hành song song (thư viện, app mobile, phần mềm cài tại khách hàng). Với web service deploy liên tục, tôi chọn trunk-based hoặc GitHub Flow.

## Giải thích sâu

### So sánh

| | Trunk-based / GitHub Flow | Git Flow |
|---|---|---|
| Tuổi nhánh | Giờ – ngày | Tuần |
| Merge conflict | Nhỏ, thường xuyên | Lớn, dồn cục |
| Phát hành | Liên tục từ `main` | Theo đợt qua `release/*` |
| Yêu cầu | CI nhanh, test tốt, feature flag | Quy trình, nhiều nhánh dài hạn |

### Ảnh hưởng tới pipeline

Trunk-based đòi hỏi mỗi merge vào `main` deploy được: CI phải nhanh (dưới 10 phút) và đáng tin, branch protection bắt buộc review và check xanh, test bất ổn (flaky) phải bị cách ly ngay. Đổi lại, feedback nhanh, ít "merge hell", và lead time ngắn — đúng những chỉ số DORA tốt hay đi kèm.

### Commit message

Conventional Commits (`feat:`, `fix:`, `feat!:` cho breaking change) không chỉ giúp đọc lịch sử: công cụ sinh changelog và tăng semantic version tự động, lọc commit theo loại khi điều tra.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tính năng làm 3 tuần thì sao?" — chia nhỏ, merge liên tục sau feature flag hoặc branch by abstraction, không giữ nhánh dài.
- Ý ghi điểm: chiến lược phụ thuộc mô hình phát hành, không phải sở thích; nêu rõ khi nào Git Flow hợp lý.
- Hotfix trong trunk-based: sửa trên `main` rồi deploy; nếu có nhánh release thì cherry-pick từ `main` xuống.
- **Hiểu lầm thường gặp:** trunk-based nghĩa là push thẳng lên `main` không review; vẫn có PR ngắn và CI bắt buộc.
