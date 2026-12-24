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

**Trunk-based**: merge **nhánh ngắn** (vài giờ tới 1–2 ngày) vào `main`, `main` **luôn deploy được**, việc dở ẩn sau **feature flag**. **Git Flow** chỉ hợp khi **duy trì nhiều phiên bản song song**.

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

## 1. Hai cách so với nhau thế nào?

Giống viết chung một cuốn sách: góp từng đoạn nhỏ mỗi ngày thì ít đụng nhau; mỗi người viết riêng một chương suốt một tháng rồi mới ghép thì sửa nhau mệt.

| | Trunk-based | Git Flow |
|---|---|---|
| Tuổi nhánh | giờ – ngày | tuần |
| Conflict | nhỏ, thường xuyên | lớn, dồn cục |
| Phát hành | liên tục từ `main` | theo đợt qua `release/*` |

Chọn theo **cách phát hành**, không theo sở thích.

## 2. Trunk-based đòi hỏi gì?

- CI **dưới 10 phút** và đáng tin, vì mỗi lần merge đều phải deploy được.
- **Branch protection**: bắt buộc review và check xanh.
- Test chập chờn (flaky) phải bị tách riêng ngay.

## 3. Commit message có quan trọng không?

**Conventional Commits** (`feat:`, `fix:`, `feat!:` cho thay đổi phá vỡ) giúp đọc lịch sử dễ và cho công cụ tự sinh changelog, tự tăng version.

## Câu hỏi nối tiếp

- **Tính năng làm 3 tuần?** Chia nhỏ, merge liên tục sau feature flag, không giữ nhánh dài.
- **Hotfix trong trunk-based?** Sửa trên `main` rồi deploy; có nhánh release thì cherry-pick xuống.
- **Feature flag có giá gì?** Flag cũ không gỡ thành nợ: thêm nhánh code, tổ hợp bật/tắt không ai test hết. Gỡ flag ngay khi đã bật cho 100%.
- **Bẫy:** "Trunk-based là push thẳng lên `main` không review." Vẫn có PR ngắn và CI bắt buộc.
