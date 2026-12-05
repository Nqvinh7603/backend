---
title: "Git: commit là snapshot, staging area và object model"
description: "Vì sao một commit gọn quyết định bạn revert, bisect và review được hay không: ba vùng của Git, object model (blob, tree, commit), Conventional Commits, hoàn tác trong ngày bằng restore và amend, và cách duyệt commit do AI agent tạo."
date: 2026-11-17
area: devops-tooling
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> Cụm bài **Git**: **1. Commit và object model** · [2. Branching, merge, rebase và PR](/posts/git-branching-merge-rebase)

:::summary
```mermaid
flowchart TD
  W["Working directory"] -->|"git add"| S["Staging area"]
  S -->|"git commit"| C["Commit = snapshot"]
  C --> T["tree, blob theo hash"]
  B["Branch = file chứa hash"] --> C
```

- Git là VCS phân tán: mỗi bản clone có đủ lịch sử; commit, log, diff chạy offline.
- **Staging area** là bản nháp commit: chọn đúng thay đổi nào đi cùng nhau, kể cả từng đoạn với `git add -p`.
- Commit là **snapshot** cả cây; file không đổi dùng lại blob cũ vì cùng nội dung thì cùng hash.
- Branch chỉ là con trỏ; amend và rebase tạo commit **mới**, nên chỉ amend commit chưa push.
- Commit một ý, message `type(scope): description`; lỡ push secret thì **rotate ngay**, xoá lịch sử sau.

**Đọc tiếp nếu:** bạn để AI agent tự commit, hoặc từng không revert được một bug vì nó nằm chung commit với 300 dòng format.
:::

::::sheet
### Git là VCS phân tán
**VCS** (version control system) theo dõi thay đổi của file theo thời gian. Git là VCS **phân tán**: mỗi bản clone có đủ lịch sử trong thư mục `.git`.

| | Tập trung (SVN) | Phân tán (Git) |
| --- | --- | --- |
| Lịch sử nằm ở | Chỉ server | Mỗi máy |
| Làm offline | Gần như không | Commit, log, diff |
| Branch | Tốn, ít dùng | Rẻ, dùng liên tục |

### Ba vùng của Git
Sửa file ở **working directory**, chọn thay đổi bằng `git add` vào **staging area** (bản nháp commit), rồi `git commit` đóng gói thành một mốc trong **repository**.

```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| R["Repository (.git)"]
  S -->|"git restore --staged"| W
```

### Object model bên trong
Git là kho key-value **theo nội dung**: key là hash của nội dung. Commit là **snapshot** cả cây, không phải diff; file không đổi dùng lại đúng blob cũ.

- **blob**: nội dung một file, không có tên
- **tree**: thư mục, `tên → blob/tree`
- **commit**: tree gốc, commit cha, tác giả, message
- **branch**: file chứa hash; HEAD trỏ tới branch

### Conventional Commits
Message dạng `type(scope): description` để người và máy đều đọc được; tool tự tính version và sinh changelog. Mỗi commit một ý, build được, pass test.

```text
feat(search): filter hotels by price
fix(booking): reject end date before start
style: reformat with google-java-format
feat(api)!: drop v1 endpoints
```

### Hoàn tác trong ngày
Lịch sử **immutable**: amend tạo commit **mới** với hash mới. Chưa push thì sửa thoải mái; đã push thì thêm một commit sửa.

- `git restore file`: bỏ thay đổi chưa stage, mất hẳn
- `git restore --staged file`: bỏ stage, giữ thay đổi
- `git commit --amend`: sửa commit cuối
- Lỡ push secret: rotate key trước tiên

### Ghi nhớ
- Mỗi bản clone có đủ lịch sử.
- Commit là snapshot; cùng nội dung thì cùng hash.
- Branch chỉ là một file chứa hash.
- Chỉ amend commit chưa push.
### Điểm phỏng vấn
- Commit lưu snapshot hay diff? → Snapshot; file không đổi dùng lại blob cũ.
- Staging area để làm gì? → Chọn chính xác thay đổi nào vào commit.
- Lỡ push API key? → Coi như lộ, rotate ngay, xoá lịch sử sau.
### Lỗi thường gặp
- `git add .` stage nhầm file rác hoặc file chứa secret.
- Gọi sửa format là `refactor`; đúng phải là `style`.
- Amend commit đã push lên nhánh người khác đang dùng.
::::

## 1. Vấn đề

AI agent sửa bug tính phí trong **3 dòng**, nhưng formatter đổi thêm 300 dòng ở 14 file, rồi `git add .` kéo luôn `.env`. Commit "fix stuff" lên `main`. Ba ngày sau cần revert riêng phần sửa phí thì không tách được, còn key cổng thanh toán đã lộ.

## 2. Ý chính

Đơn vị để revert, bisect, review là **một commit**: trộn hai ý thì không gỡ riêng được.

Git là kho key-value theo nội dung. **Blob** là nội dung một file, **tree** là một thư mục, **commit** trỏ tới tree gốc và commit cha. Hash commit tính từ tree, cha, tác giả, message, nên sửa bất cứ thứ gì là ra hash mới.

| Thao tác | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `git add -p` (stage từng đoạn) | một lần sửa chứa hai ý | thay đổi đã gọn một ý |
| `git add .` | vừa đọc `git status`, `.gitignore` tốt | chưa xem `git status`, có file lạ |
| `git commit --amend` | sửa commit cuối **chưa push** | commit đã push lên nhánh người khác dùng |
| Commit `style` riêng cho formatter | formatter đổi nhiều dòng | format nằm đúng dòng bạn sửa |

### 2.1 Message viết thế nào?

Theo **Conventional Commits**: `type(scope): description`. Đặc tả chỉ định nghĩa `feat` và `fix`; `style`, `refactor`, `perf`, `test` là quy ước phổ biến (Angular, commitlint). Dấu `!` hoặc footer `BREAKING CHANGE:` nghĩa là tăng major.

- Subject thể mệnh lệnh, khoảng 72 ký tự: "add", không "added".
- Body giải thích **vì sao**; diff đã cho thấy cái gì.

## 3. Trong thực tế

Đọc lại đúng thứ sắp commit trước khi commit; mọi thói quen khác xoay quanh việc đó.

```bash
git status                     # file nào sửa, stage, chưa theo dõi
git add -p                     # chọn từng đoạn: chỉ phần sửa phí
git diff --staged              # đọc đúng thứ sắp vào commit
git commit -m "fix(fee): apply member discount before express surcharge"
git add -p && git commit -m "style: reformat with google-java-format"
git restore --staged .env      # lỡ stage: bỏ stage, file vẫn còn
git commit --amend --no-edit   # gộp thay đổi đang stage vào commit cuối (chưa push)
git log --oneline --graph --decorate
```

IntelliJ và VS Code cũng cho stage từng dòng.

::::deep[Object model: tự kiểm chứng bằng lệnh]
```bash
git init -b main lab && cd lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt && git commit -qam "second"
git cat-file -p HEAD^{tree}     # a.txt trỏ cùng blob với commit đầu
git ls-tree HEAD~1 a.txt        # cùng hash blob
cat .git/refs/heads/main        # branch chỉ là một dòng hash
```

- File không đổi không bị lưu lần hai: repo không phình theo số commit.
- Branch chỉ chứa một hash nên tạo nhánh gần như miễn phí; `HEAD` trỏ tới branch đang đứng.
- Ý tưởng định danh theo nội dung không riêng Git: layer Docker image cũng dùng digest `sha256:`.
::::

## 4. Làm việc với AI

Agent viết code nhanh nhưng commit tham: nó stage mọi thứ đã đổi. Bạn giữ quyền quyết định cái gì đi chung một commit.

**Giao cho AI:** soạn message từ `git diff --staged`, đề xuất cách tách một đống thay đổi thành vài commit.

**Tự kiểm trong commit AI tạo:**

- [ ] `git diff --staged --name-only` không có `.env`, file build, log.
- [ ] Mỗi commit một ý; formatter nằm ở commit `style` riêng.
- [ ] Type khớp diff: "refactor" mà đổi hành vi là sai.
- [ ] Agent không `--amend` hay `push --force` commit đã push.
- [ ] Commit nào cũng build và pass test, để `git bisect` dùng được.

## 5. Bài tập

### Bài 1: Duyệt commit "chỉ refactor"

Agent báo: "Đã refactor phần tính phí cho gọn, không đổi hành vi." Trong `FeeCalculator.java` có `- if (subtotal >= 500_000)` thành `+ if (subtotal > 500_000)`. Tìm các vấn đề, nêu cách chứng minh, làm lại commit.

```text
refactor(fee): clean up FeeCalculator

 .env                                     |   2 +
 src/main/java/fee/FeeCalculator.java     |  41 ++---
 src/main/java/fee/MemberDiscount.java    | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |   6 +-
```

::::deep[Lời giải Bài 1]
1. **`.env` bị commit**: đã push thì coi như lộ, rotate key trước. Chưa push: `git restore --staged .env`, thêm vào `.gitignore`.
2. **Đổi hành vi giấu trong "refactor"**: giỏ đúng 500.000 mất miễn phí vận chuyển. Chứng minh bằng test ở biên `subtotal = 500_000`; test cũ bị sửa là dấu hiệu agent chỉnh test cho khớp code mới.
3. **212 dòng ở `MemberDiscount.java`** gần như chắc là format: tách commit `style`.

Làm lại: `git reset --soft HEAD~1` (chưa push), rồi `git add -p` thành `style: ...`, `refactor(fee): ...` (test cũ không sửa), và nếu `>` là cố ý thì `fix(fee): ...` kèm lý do.
::::

### Bài 2: Đọc sự cố key bị lộ

10:02 agent push commit có `.env` chứa key cổng thanh toán; 10:40 bạn phát hiện. Đồng nghiệp đề xuất "chạy `git filter-repo` xoá khỏi lịch sử rồi force push là xong". Việc làm trong 15 phút và sửa gốc?

::::deep[Lời giải Bài 2]
- **15 phút:** rotate key (thu hồi key cũ, cấp mới, cập nhật secret store), xem log truy cập của key cũ từ 10:02, báo người phụ trách bảo mật. Xoá lịch sử **không** thu hồi được key: mọi clone, fork, cache CI từ 10:02 vẫn có commit cũ.
- **Sau đó:** `git filter-repo` là dọn dẹp, không phải biện pháp chặn; báo mọi người clone lại.
- **Sửa gốc:** `.env` vào `.gitignore`, secret lấy từ secret manager, quét secret trong pre-commit và CI, agent không tự push nhánh chung.
::::

## Tóm tắt

- Commit là snapshot; file không đổi dùng lại blob theo hash.
- Branch là file chứa hash; amend, rebase tạo commit mới.
- Chỉ amend commit chưa push; đã push thì thêm commit sửa.
- Một commit một ý; đọc `git diff --staged` trước khi commit.
- Lỡ push secret: rotate ngay, xoá lịch sử sau.

Đọc thêm: [Phần 2: Branching, merge, rebase và PR](/posts/git-branching-merge-rebase).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| version control | /ˈvɜːʒn kənˈtroʊl/ | quản lý phiên bản | "Version control lets us see who changed what and roll back safely." |
| repository | /rɪˈpɑːzətɔːri/ | kho chứa code và lịch sử | "Each service lives in its own repository." |
| staging area | /ˈsteɪdʒɪŋ ˈeriə/ | vùng chuẩn bị commit | "I use the staging area to split my work into focused commits." |
| commit | /kəˈmɪt/ | ghi một mốc thay đổi | "Every commit on main should build and pass the tests." |
| snapshot | /ˈsnæpʃɑːt/ | ảnh chụp trạng thái | "A commit is a snapshot of the whole tree, not a diff." |
| hash | /hæʃ/ | mã băm định danh object | "Every object is identified by the hash of its content." |
| content-addressable | /ˈkɑːn.tent əˈdres.ə.bəl/ | định địa chỉ theo nội dung | "Git is a content-addressable store, so identical files share one blob." |
| amend | /əˈmend/ | sửa commit cuối | "I only amend commits that I haven't pushed yet." |
| imperative mood | /ɪmˈper.ə.tɪv muːd/ | thể mệnh lệnh | "I write commit subjects in the imperative mood, like 'add retry to the payment client'." |
