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

`git cherry-pick <commit>` lấy **thay đổi của một commit**, **áp lên nhánh hiện tại thành commit mới** (hash khác). Dùng khi cần **vài commit cụ thể**, như đưa bản sửa từ `main` xuống nhánh release.

```mermaid
flowchart TD
  M["main: commit sửa bug F"] -->|"git cherry-pick -x F"| R["release: commit F' hash mới"]
  R --> C{"Conflict?"}
  C -->|"không"| D["Xong"]
  C -->|"có"| S["Sửa, git add<br/>cherry-pick --continue"]
  C -->|"bỏ cuộc"| A["cherry-pick --abort"]
```



**3 ý phải nói:**

1. Sao chép thành commit mới.
2. Dùng `-x` để ghi nguồn.
3. Sửa trên `main` rồi pick xuống.

## 1. Dùng thế nào?

Giống chép một công thức hay từ sổ của bạn sang sổ mình: sổ bạn vẫn còn nguyên, sổ mình có một bản chép mới.

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # -x ghi "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # nhiều commit theo thứ tự
git cherry-pick A^..B               # từ A tới B, gồm cả A
```

Gặp conflict: sửa file, `git add`, rồi `git cherry-pick --continue`; muốn huỷ thì `--abort`.

## 2. Hướng nào là đúng?

| Cách | Đánh giá |
|---|---|
| Sửa trên `main` → pick xuống `release` | nên: bản sửa luôn có ở nhánh chính |
| Sửa trên `release` → pick lên `main` | dễ quên, lần release sau lỗi quay lại |
| Pick hàng chục commit định kỳ | không nên: dùng merge hoặc rebase |

## 3. Vì sao hay conflict?

Commit được chọn có thể **dựa vào commit trước đó** mà nhánh đích chưa có. Khi đó phải pick cả commit nền, hoặc sửa tay.

## Câu hỏi nối tiếp

- **Merge `main` vào release cho nhanh?** Không; nó kéo theo mọi tính năng chưa phát hành.
- **Kiểm commit đã pick sang chưa?** `git cherry -v release/2.3 main`: dòng `+` là commit của `main` chưa có bản tương đương trên release, dòng `-` là đã có.
- **Pick một merge commit?** Phải chỉ nhánh cha bằng `-m 1`; thường pick từng commit gốc sẽ rõ hơn.
- **Bẫy:** "Cherry-pick là chuyển commit sang nhánh khác." Nó **sao chép**, commit gốc vẫn ở nhánh cũ.
