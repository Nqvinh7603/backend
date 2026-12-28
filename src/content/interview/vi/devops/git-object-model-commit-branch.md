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

Git lưu object theo hash: blob là nội dung file, tree là thư mục, commit trỏ tới tree gốc và commit cha. Branch là một file nhỏ chứa hash của commit mới nhất.

```mermaid
flowchart TD
  H["HEAD"] --> B["refs/heads/main"]
  B --> C2["commit c2"]
  C2 -->|"parent"| C1["commit c1"]
  C2 --> T["tree gốc"]
  T --> F["blob: nội dung file"]
```

**3 ý phải nói:**

1. Blob, tree, commit gọi theo hash.
2. Commit lưu snapshot, không lưu diff.
3. Branch là con trỏ.

## 1. Commit lưu snapshot và dùng lại blob cũ

Repo có 500 file ở thư mục gốc, bạn sửa một file rồi commit. Git ghi một blob cho nội dung mới, một tree mới và một commit. Trong tree mới, 499 file còn lại vẫn trỏ về blob cũ, vì nội dung không đổi thì hash không đổi.

```bash
git cat-file -p HEAD        # xem commit: tree, parent, tác giả, message
```

Git có nén phần giống nhau khi đóng packfile, nhưng chỉ để tiết kiệm đĩa.

## 2. Branch là file chứa một hash trong `refs/heads`

`refs/heads/main` chỉ giữ hash của một commit. Tạo branch là ghi thêm một file như vậy, nên repo 2 GB cũng xong ngay. Khi bạn commit, Git ghi hash mới vào branch đang dùng.

## 3. HEAD và trạng thái detached HEAD

HEAD thường trỏ tới branch đang dùng. Checkout thẳng một commit thì HEAD giữ luôn hash, gọi là detached HEAD. Commit tạo lúc này không thuộc branch nào, muốn giữ thì chạy `git switch -c ten-nhanh`.

## 4. Staging area quyết định nội dung commit kế tiếp

`git commit` chỉ ghi những gì đã được `git add` vào staging area. Khi một file có cả sửa lỗi lẫn đổi tên biến, `git add -p` cho chọn từng đoạn để tách thành hai commit.

## Câu hỏi nối tiếp

- **Hash commit tính từ gì?** Tree, commit cha, tác giả, người commit, thời gian và message. Đổi một thứ là ra commit mới.
- **Git khác GitHub thế nào?** Git là công cụ chạy ở máy bạn; GitHub lưu repo, có thêm pull request, review và CI.
- **Bẫy:** `git show` in ra diff nên nhiều người tưởng commit lưu diff. Thật ra Git so hai snapshot lúc bạn xem.
