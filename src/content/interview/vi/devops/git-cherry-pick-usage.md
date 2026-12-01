---
title: "Git cherry-pick là gì, dùng thế nào, và khi nào không nên dùng?"
level: junior
access: free
order: 150
subtopic: git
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
---

## Trả lời ngắn

`git cherry-pick <commit>` lấy **diff của một commit** so với commit cha và **áp lên nhánh hiện tại thành commit mới** (hash khác). Dùng khi cần **vài commit cụ thể**, như đưa hotfix từ `main` xuống nhánh release, không dùng để đồng bộ hai nhánh thường xuyên.

```mermaid
flowchart TD
  M["main: commit sửa bug F"] -->|"git cherry-pick -x F"| R["release: commit F' hash mới"]
  R --> C{"Conflict?"}
  C -->|"không"| D["Xong"]
  C -->|"có"| S["Sửa, git add<br/>cherry-pick --continue"]
  C -->|"bỏ cuộc"| A["cherry-pick --abort"]
```

**3 ý phải nói:**

1. Cherry-pick **sao chép** thay đổi thành **commit mới, hash mới**; commit gốc vẫn ở nhánh cũ.
2. Dùng **`-x`** để ghi nguồn; `A^..B` để lấy cả A; conflict thì `--continue`, `--skip`, `--abort`.
3. **Sửa trên `main` rồi pick xuống release**, để bản sửa không bị quên; pick hàng loạt định kỳ thì dùng merge hoặc rebase.

## 1. Các cách dùng hay gặp?

```bash
git switch release/2.3
git cherry-pick -x 4f2a9c1          # một commit; -x ghi "(cherry picked from commit 4f2a9c1)"
git cherry-pick a1b2c3d e4f5a6b     # nhiều commit, theo thứ tự viết
git cherry-pick A..B                # các commit sau A tới B (KHÔNG gồm A)
git cherry-pick A^..B               # gồm cả A
git cherry-pick -n 4f2a9c1          # áp thay đổi nhưng chưa commit, để gộp hoặc sửa thêm
```

## 2. Gặp conflict thì làm gì?

```bash
# sửa file conflict
git add <file>
git cherry-pick --continue    # tiếp commit kế
git cherry-pick --skip        # bỏ commit đang lỗi
git cherry-pick --abort       # huỷ cả đợt, về trạng thái trước
```

Conflict hay xảy ra khi commit được chọn **phụ thuộc vào commit trước đó** mà nhánh đích chưa có: phải pick cả commit nền, hoặc sửa tay.

## 3. Hướng cherry-pick nào là đúng?

| Cách | Đánh giá |
|---|---|
| Sửa trên `main` → pick xuống `release` | Nên: bản sửa luôn có trên nhánh chính, không bị quên |
| Sửa trên `release` → pick lên `main` | Dễ quên pick, lần release sau bug quay lại |
| Pick hàng chục commit định kỳ giữa hai nhánh | Không nên: dùng merge hoặc rebase |

## 4. Cherry-pick một merge commit được không?

Được, nhưng phải chỉ ra **commit cha nào làm gốc** để tính diff: `git cherry-pick -m 1 <merge-commit>` (cha 1 thường là nhánh được merge vào). Thường dễ hơn là pick từng commit trong nhánh đó.

## Câu hỏi nối tiếp

- **Sau này merge nhánh có commit đã pick thì sao?** Git thường nhận ra thay đổi giống hệt và không conflict, nhưng lịch sử có hai commit cùng nội dung; nếu code quanh đó đã đổi thì vẫn conflict.
- **Tìm commit đã pick sang nhánh khác chưa?** `git cherry -v release/2.3 main` liệt kê commit có trên `main` mà chưa có tương đương trên release (dấu `+`).
- **Bẫy:** "Cherry-pick là chuyển commit sang nhánh khác." Nó **sao chép**, commit gốc vẫn ở nhánh cũ.

::::deep[Hotfix production theo quy trình nhánh release]
1. Tạo nhánh sửa từ `main`, viết test tái hiện, sửa, merge PR vào `main` (chạy đủ CI).
2. `git switch release/2.3 && git cherry-pick -x <hash>`.
3. Chạy CI trên nhánh release, tag `v2.3.1`, deploy.
4. Ghi hash gốc và hash đã pick vào ticket để audit.

Nếu tool CI/CD hỗ trợ (GitHub Actions, GitLab), có thể tự động hoá bằng label "backport release/2.3" trên PR: bot tạo PR cherry-pick sang nhánh release, conflict thì báo người sửa.
::::
