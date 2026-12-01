---
title: "Git Flow hay trunk-based development? Chọn chiến lược branching cho team thế nào?"
level: mid
access: free
order: 170
subtopic: git
tags: [git, branching, trunk-based]
posts: [git-branching-merge-rebase, ci-cd-pipeline-cho-backend, git]
related: [git-merge-vs-rebase, ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment]
quiz:
  question: "Team làm một web service deploy nhiều lần mỗi ngày, chỉ có một phiên bản đang chạy. Chọn branching thế nào, việc dở dang xử lý ra sao?"
  options:
    - "Git Flow với `develop` và `release/*`, việc dở để trên nhánh dài"
    - "Mỗi feature một nhánh sống vài tuần, merge khi làm xong hẳn"
    - "Push thẳng lên `main` không qua PR để tránh conflict"
    - "Trunk-based: nhánh ngắn merge vào `main`, việc dở sau feature flag"
  answer: 3
  why: "Chỉ một phiên bản đang chạy thì trunk-based hợp: nhánh sống giờ tới ngày, `main` luôn deploy được, việc dở ẩn sau feature flag, vẫn có PR review. Git Flow chỉ đáng khi phải duy trì nhiều phiên bản song song."
---

## Trả lời ngắn

**Trunk-based**: merge **nhánh ngắn** (vài giờ tới 1–2 ngày) vào `main`, `main` **luôn deploy được**, việc dở ẩn sau **feature flag**. **Git Flow** (`develop`, `release/*`, `hotfix/*`) chỉ hợp khi phải **duy trì nhiều phiên bản song song**.

```mermaid
flowchart TD
  Q["Phải duy trì nhiều<br/>phiên bản song song?"] -->|"có: thư viện, app mobile"| G["Git Flow"]
  Q -->|"không: web service"| T["Trunk-based / GitHub Flow"]
  T --> P["PR ngắn + CI bắt buộc"]
  P --> M["main luôn deploy được"]
  M --> F["Việc dở sau feature flag"]
```

**3 ý phải nói:**

1. **Trunk-based**: nhánh sống giờ tới ngày, conflict **nhỏ và thường xuyên**, phát hành liên tục từ `main`.
2. Đòi hỏi **CI nhanh**, **branch protection**, cách ly flaky test; vẫn có **PR review**, không push thẳng.
3. **Git Flow** khi duy trì nhiều phiên bản phát hành; **Conventional Commits** giúp tự sinh changelog và version.

## 1. Hai cách so với nhau thế nào?

| | Trunk-based / GitHub Flow | Git Flow |
|---|---|---|
| Tuổi nhánh | Giờ – ngày | Tuần |
| Merge conflict | Nhỏ, thường xuyên | Lớn, dồn cục |
| Phát hành | Liên tục từ `main` | Theo đợt qua `release/*` |
| Yêu cầu | CI nhanh, test tốt, feature flag | Quy trình, nhiều nhánh dài hạn |

Chiến lược phụ thuộc **mô hình phát hành**, không phải sở thích.

## 2. Trunk-based đòi hỏi gì ở pipeline?

- Mỗi merge vào `main` **deploy được**: CI **dưới 10 phút** và đáng tin.
- **Branch protection**: bắt buộc review và check xanh.
- Test bất ổn (**flaky**) phải bị cách ly ngay.
- Đổi lại: feedback nhanh, ít "merge hell", **lead time ngắn**, đúng những chỉ số DORA tốt.

## 3. Commit message có quan trọng không?

**Conventional Commits** (`feat:`, `fix:`, `feat!:` cho breaking change):

- Đọc lịch sử dễ hơn.
- Công cụ **sinh changelog** và **tăng semantic version** tự động.
- Lọc commit theo loại khi điều tra.

## Câu hỏi nối tiếp

- **Tính năng làm 3 tuần?** Chia nhỏ, merge liên tục sau feature flag hoặc branch by abstraction, không giữ nhánh dài.
- **Hotfix trong trunk-based?** Sửa trên `main` rồi deploy; có nhánh release thì cherry-pick từ `main` xuống.
- **Bẫy:** "Trunk-based là push thẳng lên `main` không review." Vẫn có PR ngắn và CI bắt buộc.

::::deep[Branch by abstraction cho thay đổi lớn]
Khi phải thay một thành phần lớn (ví dụ đổi thư viện ORM) mà không giữ nhánh dài: thêm một interface trước code cũ, chuyển mọi chỗ gọi sang interface, viết implementation mới sau interface đó, bật dần bằng flag, rồi xoá implementation cũ. Mỗi bước là một PR nhỏ merge vào `main` mà hệ thống vẫn chạy được.
::::
