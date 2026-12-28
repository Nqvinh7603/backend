---
status: hidden
title: "Git Flow hay trunk-based development? Chọn chiến lược branching cho team thế nào?"
level: mid
access: pro
order: 190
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
  wrong:
    - "Git Flow sinh ra để nuôi nhiều bản phát hành song song; chỉ có một bản thì `develop` và `release/*` chỉ làm chậm deploy."
    - "Nhánh sống vài tuần lệch xa `main`, merge một lần là conflict lớn, không deploy nhiều lần mỗi ngày được."
    - "Bỏ PR là bỏ review và CI trước khi vào `main`; conflict vẫn còn, chỉ là gặp lúc push."
---

## Trả lời ngắn

Web service chỉ chạy một bản thì dùng trunk-based: nhánh sống tối đa 1–2 ngày, merge vào `main`, việc dở để sau feature flag. Git Flow dành cho sản phẩm duy trì nhiều phiên bản.

```mermaid
flowchart TD
  Q["Phải duy trì nhiều<br/>phiên bản song song?"] -->|"có: thư viện, app mobile"| G["Git Flow"]
  Q -->|"không: web service"| T["Trunk-based / GitHub Flow"]
  T --> P["PR ngắn + CI bắt buộc"]
  P --> M["main luôn deploy được"]
  M --> F["Việc dở sau feature flag"]
```

**3 ý phải nói:**

1. Nhánh sống giờ tới ngày.
2. Vẫn có PR review, CI bắt buộc.
3. Git Flow cho nhiều phiên bản.

## 1. Trunk-based chia tính năng lớn thành PR nhỏ

Nếu nhánh `feature/voucher` sống ba tuần, `main` nhận thêm nhiều code và conflict dồn hết vào ngày merge.

Trunk-based chia phần voucher thành nhiều PR nhỏ, mỗi nhánh merge trong một hai ngày. Conflict vẫn có nhưng mỗi lần chỉ một ít. Code voucher chưa xong vẫn vào `main`, nằm sau một flag đang tắt nên khách không thấy.

## 2. Khi nào nên dùng Git Flow

Git Flow có thêm nhánh `develop` và gom thay đổi thành từng đợt qua `release/*`. Thư viện hay app mobile cần vậy, vì bản 2.x đã ra mà bản 1.x còn người dùng và vẫn phải vá lỗi.

API deploy hằng ngày thì không có bản cũ nào phải duy trì. Thêm nhánh chỉ làm code lên production chậm hơn, nên chọn trunk-based.

## 3. Yêu cầu về CI khi merge hằng ngày

Mỗi lần merge là một lần có thể deploy. CI nên xong dưới 10 phút, branch protection bắt buộc có review và check xanh, test chập chờn (flaky) thì tách riêng ngay.

Commit message viết theo Conventional Commits (`feat:`, `fix:`, `feat!:` khi phá tương thích) thì công cụ tự sinh được changelog và tự tăng version.

## Câu hỏi nối tiếp

- **Tính năng làm 3 tuần?** Chia nhỏ, merge liên tục sau feature flag.
- **Hotfix trong trunk-based?** Sửa trên `main` rồi deploy; có nhánh release thì cherry-pick xuống.
- **Feature flag có giá gì?** Flag cũ để lại nhánh code và tổ hợp bật/tắt không ai test. Bật 100% rồi thì gỡ.
- **Bẫy:** Hiểu trunk-based là push thẳng lên `main` thì mất review và CI, một commit hỏng chặn cả team.
