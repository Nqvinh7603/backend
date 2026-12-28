---
status: hidden
title: "Git cherry-pick là gì, dùng thế nào, và khi nào không nên dùng?"
level: junior
access: pro
order: 170
subtopic: git
tier: extended
tags: [git, cherry-pick, hotfix]
posts: [git, git-branching-merge-rebase]
related: [git-reset-revert-reflog-undo, git-branching-strategy-trunk-vs-gitflow, git-merge-vs-rebase]
quiz:
  question: "Một bug cần sửa cho cả `main` và nhánh `release/1.4`. Nên làm theo hướng nào?"
  options:
    - "Sửa trên `release/1.4` rồi cherry-pick ngược lên `main` khi rảnh"
    - "Sửa trên `main` rồi `cherry-pick -x` xuống `release/1.4`"
    - "Merge cả `main` vào `release/1.4` để lấy bản sửa"
    - "Cherry-pick giữ nguyên hash nên sửa ở nhánh nào cũng như nhau"
  answer: 1
  why: "Sửa trên `main` trước rồi pick xuống release để bản sửa không bị quên ở các bản sau; `-x` ghi lại commit nguồn. Merge `main` vào release kéo theo mọi feature chưa phát hành, và cherry-pick luôn tạo commit mới, hash mới."
  wrong:
    - "Chiều này dễ quên: để tới lúc rảnh mà không pick lên `main` thì bản phát hành sau dính lại bug."
    - "Merge `main` kéo theo mọi feature chưa phát hành vào nhánh release, không chỉ bản sửa."
    - "Cherry-pick luôn tạo commit mới với hash mới, nên phải có thứ tự rõ và `-x` để lần lại nguồn."
---

## Trả lời ngắn

`git cherry-pick <commit>` lấy thay đổi của một commit rồi tạo commit mới trên nhánh hiện tại. Dùng khi chỉ cần vài commit cụ thể, như đưa bản sửa từ `main` xuống nhánh release.

```mermaid
flowchart TD
  M["main: commit sửa bug F"] -->|"git cherry-pick -x F"| R["release: commit F' hash mới"]
  R --> C{"Conflict?"}
  C -->|"không"| D["Xong"]
  C -->|"có"| S["Sửa, git add<br/>cherry-pick --continue"]
  C -->|"bỏ cuộc"| A["cherry-pick --abort"]
```

**3 ý phải nói:**

1. Commit mới có hash khác.
2. `-x` ghi lại commit nguồn.
3. Sửa trên `main` rồi pick xuống.

## 1. Đưa một bản sửa lỗi từ `main` xuống `release/2.3`

Bản 2.3 đang chạy production và dính một lỗi đã được sửa trên `main` ở commit `4f2a9c1`. Trên `main` còn nhiều tính năng chưa phát hành, nên bạn chỉ lấy đúng commit đó:

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # -x ghi "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # nhiều commit theo thứ tự
git cherry-pick A^..B               # từ A tới B, gồm cả A
```

Commit gốc vẫn nằm trên `main`. Commit trên release có cha khác nên hash cũng khác, và dòng do `-x` thêm vào giúp người sau tìm lại nguồn.

## 2. Sửa trên `main` trước để bản sau không dính lại lỗi

Nếu sửa trên release rồi định pick ngược lên `main`, chỉ cần quên bước sau là bản phát hành kế tiếp lại có lỗi cũ. Sửa trên `main` trước thì nhánh chính luôn có bản sửa.

Nếu định kỳ phải pick hàng chục commit thì nên chuyển sang merge hoặc rebase.

## 3. Conflict do nhánh đích thiếu commit nền

Commit được chọn có thể sửa một hàm mà commit trước đó mới thêm vào, trong khi release chưa có hàm này. Bạn pick cả commit nền, hoặc sửa file bằng tay, `git add` rồi `git cherry-pick --continue`. Muốn huỷ thì dùng `--abort`.

## Câu hỏi nối tiếp

- **Merge `main` vào release cho nhanh được không?** Không nên, vì mọi tính năng chưa phát hành sẽ vào theo.
- **Kiểm commit đã pick sang chưa?** `git cherry -v release/2.3 main`: dòng `+` là commit chưa có bản tương đương trên release, dòng `-` là đã có.
- **Pick một merge commit?** Phải chỉ nhánh cha bằng `-m 1`; pick từng commit gốc thường rõ hơn.
- **Bẫy:** Cherry-pick sao chép commit chứ không chuyển nó đi. Commit nhầm nhánh thì pick xong vẫn phải tự xoá commit ở nhánh cũ.
