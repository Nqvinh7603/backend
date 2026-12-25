---
status: hidden
title: "Git lưu dữ liệu thế nào? Commit, branch, staging area và HEAD thực chất là gì?"
level: junior
access: pro
order: 110
subtopic: git
tier: extended
tags: [git, internals]
posts: [git, git-branching-merge-rebase]
related: [git-merge-vs-rebase, git-reset-revert-reflog-undo]
quiz:
  question: "Tạo một branch mới trong repo 2 GB gần như tức thì. Vì sao?"
  options:
    - "Git chỉ copy những file đã đổi so với branch hiện tại"
    - "Branch chỉ là một file nhỏ chứa hash của một commit"
    - "Git tạo branch trước rồi copy dữ liệu dần ở chế độ nền"
    - "Git lưu repo dạng diff nên copy cả repo rất nhanh"
  answer: 1
  why: "Branch là con trỏ: một file nhỏ trong `refs/heads/` chứa hash commit mới nhất, nên tạo branch không copy dữ liệu. Commit lưu snapshot (blob, tree), không lưu diff; delta trong packfile chỉ là tối ưu lưu trữ."
  wrong:
    - "Tạo branch không copy file nào cả; branch mới trỏ vào đúng commit hiện tại."
    - "Không có việc copy nền nào. Ghi xong một file chứa hash là branch đã hoàn chỉnh."
    - "Commit lưu snapshot chứ không lưu diff, và tạo branch cũng không copy repo."
---

## Trả lời ngắn

Git lưu mọi thứ thành **object gọi theo hash**: **blob** là nội dung file, **tree** là thư mục, **commit** trỏ tới tree và commit cha. **Branch** chỉ là **file nhỏ chứa hash** commit mới nhất.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["tree gốc"]
  T --> F["blob: nội dung file"]
```



**3 ý phải nói:**

1. Blob, tree, commit theo hash.
2. Commit lưu ảnh chụp, không diff.
3. Branch là con trỏ.

## 1. Commit lưu ảnh chụp hay diff?

Giống album ảnh chụp nhà theo từng ngày: mỗi tấm là cả căn nhà, nhưng đồ không đổi thì dùng lại đúng tấm ảnh nhỏ cũ, nên album không phình.

- Commit lưu **ảnh chụp** cả cây thư mục.
- File không đổi thì tree mới **trỏ lại đúng blob cũ** (cùng hash).
- Nén khác biệt giữa các file chỉ xảy ra khi Git đóng gói, là tối ưu lưu trữ.

```bash
git cat-file -p HEAD        # xem commit: tree, parent, tác giả, message
```

## 2. Branch và HEAD là gì?

- `refs/heads/main` chứa **một hash**; commit mới chỉ dịch con trỏ này, nên tạo branch trong repo 2 GB vẫn tức thì.
- **HEAD** trỏ tới branch đang đứng.
- Checkout thẳng một commit thì HEAD trỏ vào hash (**detached HEAD**); commit tạo lúc đó cần `git switch -c` để giữ lại.

## 3. Staging area để làm gì?

Chọn thay đổi nào vào commit: `git add -p` chọn **từng đoạn**, tách một đống sửa đổi thành nhiều commit có nghĩa.

## Câu hỏi nối tiếp

- **Hash commit tính từ gì?** Tree, cha, tác giả, thời gian, message; đổi bất kỳ thứ gì là commit mới.
- **Git khác GitHub?** Git là công cụ chạy ở máy; GitHub là dịch vụ lưu repo kèm pull request, review, CI.
- **Bẫy:** "Commit lưu diff so với commit trước." Thực ra lưu ảnh chụp.
