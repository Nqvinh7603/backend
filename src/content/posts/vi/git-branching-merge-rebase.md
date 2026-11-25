---
title: "Git: branching, merge vs rebase, conflict, reflog và quy trình Pull Request"
description: "Branch và fast-forward, giải quyết merge conflict, merge hay rebase, interactive rebase, cherry-pick, revert, reset, Git Flow vs trunk-based, reflog, bisect và quy trình review qua Pull Request."
date: 2026-11-17
area: devops-tooling
level: mid
kind: concept
series: backend-fundamentals
tags: [branching-strategy, merge-vs-rebase, merge-conflict, reflog, git-bisect, pull-request]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · **2. Branching, merge, rebase và PR**

[Phần 1](/posts/git) đã nói commit là snapshot, branch chỉ là con trỏ tới commit. Phần này dùng nền đó cho làm việc nhóm: merge, conflict, rebase, hoàn tác, chiến lược branching, reflog và Pull Request, kèm lệnh nào an toàn trên nhánh chung.

:::summary
- Fast-forward chỉ dời con trỏ; hai nhánh cùng đi tiếp thì có merge commit hai cha.
- Resolve conflict xong phải build và chạy test.
- Merge giữ lịch sử thật; rebase cho lịch sử thẳng bằng commit mới.
- Bẫy số 1: rebase commit người khác đang dùng; nhánh riêng thì `--force-with-lease`.
- Nhánh chung hoàn tác bằng `revert`, không `reset`.
- Git Flow cho nhiều phiên bản song song; trunk-based cho deploy liên tục.
- Reflog cứu gần như mọi commit "đã mất", trừ thay đổi chưa commit hay stage.

**Hình dung:** branch là bookmark; merge thêm trang "gộp hai mạch", rebase chép trang của bạn ra sau trang mới nhất.
:::

::::sheet
### Branch là con trỏ
**Branch** cho mỗi người một ngữ cảnh riêng để làm song song, xong thì gộp lại. Branch chỉ là con trỏ tới commit, nên tạo và xoá gần như miễn phí.

- Tạo và chuyển nhánh: `git switch -c feature/BK-123-search`
- Đặt tên theo loại việc: `feature/`, `fix/`, `chore/`
- Kèm mã ticket để truy vết

### Fast-forward hay merge commit
Nhánh đích đứng yên thì Git chỉ **dời con trỏ** (fast-forward). Cả hai cùng có commit mới thì Git tạo **merge commit** có hai cha; `--no-ff` ép tạo luôn.

```mermaid
flowchart TD
  A["git merge feature"] --> B{"main có commit mới?"}
  B -->|không| C["Fast-forward: dời con trỏ"]
  B -->|có| D["Merge commit hai cha"]
  D --> E{"Sửa cùng vùng dòng?"}
  E -->|có| F["Conflict: sửa tay, build, test"]
```

### Merge hay rebase
Cả hai đưa thay đổi sang nhánh kia. Merge giữ lịch sử thật; **rebase** chép commit của bạn lên đầu nhánh đích, tạo **hash mới**, lịch sử thẳng.

| | Merge | Rebase |
| --- | --- | --- |
| Viết lại commit | Không | Có, hash mới |
| Nhánh đã chia sẻ | An toàn | Nguy hiểm |
| Resolve conflict | Một lần | Có thể từng commit |

### Hoàn tác: revert, reset, reflog
Trên nhánh chung, hoàn tác bằng **`revert`** (thêm commit ngược). **`reset`** viết lại lịch sử, chỉ dùng trên nhánh riêng. **Reflog** ghi mọi lần HEAD di chuyển.

- `reset --soft`: giữ staging và file
- `reset --mixed` (mặc định): bỏ staging, giữ file
- `reset --hard`: ghi đè cả file
- Lỡ tay: `git reflog` tìm hash, tạo branch tại đó

### Chọn chiến lược branching
Chọn theo cách bạn **release**. Nhiều phiên bản song song thì Git Flow; deploy liên tục với CI mạnh thì **trunk-based**, đổi lại cần feature flag.

| Chiến lược | Hợp với | Rủi ro |
| --- | --- | --- |
| Git Flow | Mobile, thư viện, on-premise | Nhánh dài, merge hell |
| GitHub Flow | Web app deploy thường xuyên | Cần CI tốt |
| Trunk-based | CI/CD mạnh, deploy nhiều lần | Cần kỷ luật, feature flag |

### Ghi nhớ
- Branch chỉ là con trỏ, tạo xoá gần như miễn phí.
- Resolve conflict xong phải build và chạy test.
- Không rebase commit đã push lên nhánh người khác dùng.
- Nhánh chung: revert, không reset.
### Điểm phỏng vấn
- Merge khác rebase? → Merge giữ lịch sử; rebase tạo hash mới, lịch sử thẳng.
- `--force-with-lease` khác `--force`? → Từ chối nếu remote có commit bạn chưa thấy.
- Tìm commit gây bug trong 500 commit? → `git bisect`, khoảng 9 bước nhị phân.
### Lỗi thường gặp
- Tưởng conflict resolve sạch là đúng logic, không chạy test.
- Quên rằng khi rebase, "ours" và "theirs" bị đảo ngược.
- Mong reflog cứu thay đổi chưa từng commit hay stage.
::::

## 1. Branching

**Ý chính:** mỗi người một ngữ cảnh riêng để làm song song; branch chỉ là con trỏ nên tạo, xoá gần như miễn phí.

```mermaid
gitGraph
  commit id: "init"
  branch feature/hotel
  checkout feature/hotel
  commit id: "hotel entity"
  checkout main
  branch feature/room
  checkout feature/room
  commit id: "room entity"
  checkout feature/hotel
  commit id: "hotel api"
  checkout main
  merge feature/hotel
  merge feature/room
```

```bash
git checkout -b feature/hotel     # tạo và chuyển sang branch mới (cách cũ)
git switch -c feature/hotel       # cách mới, Git >= 2.23 — rõ nghĩa hơn
git checkout main                 # chuyển branch (cách cũ)
git switch main                   # cách mới
git merge feature/hotel           # gộp feature/hotel VÀO branch hiện tại
git branch -d feature/hotel       # xoá branch đã merge
```

:::til[Git 2.23 tách `git checkout` thành `git switch` và `git restore`]{level=junior}
`checkout` vừa đổi branch, vừa khôi phục file, vừa vào detached HEAD; giờ có `git switch` (đổi branch) và `git restore` (khôi phục file).
:::

**Đặt tên** theo loại việc, khớp commit type: `feature/`, `fix/`, `refactor/`, `chore/`, `docs/`, kèm mã ticket như `feature/BK-123-search-by-city`. Tách từ đâu tuỳ chiến lược (mục 4).

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
| Khi `git merge feature/x` vào `main`, mà `main`... | Git làm gì |
| --- | --- |
| Chưa có commit mới | **Fast-forward**: dời con trỏ, không có commit mới |
| Có commit mới | Tìm **merge base**, *three-way merge*, tạo **merge commit** hai cha |

`git merge --no-ff` ép luôn tạo merge commit để giữ dấu vết "đây là một feature".
:::

::::deep[Detached HEAD và three-way merge]
- Không có branch, Dev A (Hotel) và Dev B (Room) commit chung một dòng, nên code lỗi của A làm hỏng phần của B.
- Detached HEAD: HEAD trỏ thẳng vào commit thay vì vào branch. `checkout` vẫn chạy được, nhưng nên quen cả hai lệnh mới.
- Merge base là tổ tiên chung gần nhất; three-way merge so mỗi bên với merge base để biết ai đổi gì.
- Tách branch từ release gần nhất, `develop` hay `main` tuỳ chiến lược branching.
::::

## 2. Merge conflict

**Ý chính:** Git không tự quyết được thì bạn sửa tay; sửa xong vẫn phải build và chạy test.

Conflict hay gặp nhất: hai nhánh sửa **cùng một vùng dòng**.

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

| # | Bước |
| --- | --- |
| 1 | Mở file "both modified" trong `git status` |
| 2 | Giữ một bên hoặc **kết hợp** (ví dụ trên cần cả discount) |
| 3 | **Xoá hết các dấu** `<<<<<<<`, `=======`, `>>>>>>>` |
| 4 | `git add <file>` rồi `git commit` (hoặc `git rebase --continue`) |

:::pitfall[Conflict đã resolve sạch vẫn có thể sai logic]{level=junior}
Ví dụ gọi một hàm mà nhánh kia đã đổi chữ ký. **Build và chạy test sau khi resolve merge conflict.**
:::

:::pitfall[Khi rebase, "ours" và "theirs" bị đảo ngược]{level=mid}
Với `git checkout --ours file` / `--theirs file` khi rebase: ours là nhánh bạn rebase lên, theirs là commit của bạn đang được chép lại.
:::

`git merge --abort` / `git rebase --abort` quay về như trước. Phòng hơn chữa: branch sống ngắn, đưa `main` vào thường xuyên, tách refactor lớn ra PR riêng, thống nhất formatter.

::::deep[Các loại conflict, zdiff3 và rerere]
- Ngoài cùng vùng dòng: một nhánh sửa file X, nhánh kia xoá X (*modify/delete conflict*); hai nhánh đổi tên một file thành hai tên khác nhau (*rename/rename*).
- `--ours` / `--theirs` lấy nguyên một bên. Formatter thống nhất để không conflict vì khoảng trắng.

:::til[`merge.conflictstyle zdiff3` hiện cả nội dung gốc khi conflict]{level=mid}
Bật `git config --global merge.conflictstyle zdiff3` để conflict marker hiện cả **nội dung gốc** ở merge base (tổ tiên chung) bên cạnh hai phía. Nhờ đó biết mỗi bên đã đổi gì so với ban đầu.
:::

`git rerere` (reuse recorded resolution) ghi nhớ cách bạn đã resolve một conflict để tự áp dụng lại lần sau gặp đúng conflict đó.
::::

## 3. Merge vs rebase

**Ý chính:** merge giữ lịch sử như đã xảy ra; rebase viết lại commit để lịch sử thẳng, chỉ làm với commit chưa ai dùng.

```bash
# Đang ở feature/coupon, main đã có commit mới
git merge main      # tạo merge commit trên feature/coupon
git rebase main     # "nhấc" các commit của feature/coupon, đặt lại lên đầu main
```

```mermaid
gitGraph
  commit id: "A"
  commit id: "B"
  branch feature
  checkout feature
  commit id: "X"
  commit id: "Y"
  checkout main
  commit id: "C"
  checkout feature
  merge main id: "merge main"
```

:::tradeoff[Merge vs rebase]{level=mid}
Rebase `X`, `Y` lên `A - B - C` cho `A - B - C - X' - Y'`: `X'`, `Y'` là **commit mới** vì cha đã đổi.

| | Merge | Rebase |
| --- | --- | --- |
| Lịch sử | Giữ đúng như đã xảy ra; có merge commit | Thẳng, như viết tuần tự |
| Viết lại commit | Không | Có (hash mới) |
| Nhánh đã chia sẻ | An toàn | **Nguy hiểm** |
| Resolve conflict | Một lần cho cả nhánh | Có thể ở từng commit |
| `git bisect`, `git log` | Rối hơn khi nhiều merge | Gọn |
| "Feature vào lúc nào" | Rõ nhờ merge commit | Mất, trừ khi dùng `--no-ff` khi merge cuối |
:::

:::pitfall[Rebase commit đã chia sẻ làm hỏng nhánh của người khác]{level=mid}
**Không rebase commit đã push lên nhánh người khác đang dùng.** Đẩy lại nhánh riêng bằng `git push --force-with-lease` (không phải `--force`): nó từ chối ghi đè nếu remote có commit bạn chưa thấy.
:::

Nhịp làm hay dùng: đang làm thì `git pull --rebase`, trước PR thì `git rebase -i main`, merge PR bằng *merge commit*, *squash and merge* hoặc *rebase and merge*.

| Lệnh | Làm gì |
| --- | --- |
| **Squash** | Gộp commit (`git rebase -i HEAD~4`, `pick` thành `squash` hoặc `fixup`) |
| **Cherry-pick** | Chép một commit sang nhánh khác; hợp cho hotfix |
| **Revert** | Commit ngược, an toàn trên `main` |

::::deep[Rebase người khác đang dùng và cherry-pick]
- Lý do: người khác đang dựa trên commit cũ. Rebase nhánh feature của riêng bạn thì thoải mái.
- Squash and merge gộp cả PR thành một commit, phổ biến nhất với trunk-based. `git pull --rebase` dùng để cập nhật nhánh feature cá nhân; `rebase -i` để gộp, sửa commit cho sạch.
- Cherry-pick không nên là cách tích hợp chính vì sinh commit trùng nội dung ở hai nhánh.
::::

::::deep[Lệnh chi tiết: rebase -i, fixup/autosquash, cherry-pick -x, revert merge commit]
Lệnh chi tiết cho ba khái niệm trên:

```bash
git rebase -i HEAD~4
# Mở editor:
# pick   1a2b3c feat(booking): add entity
# squash 4d5e6f wip            -> gộp vào commit phía trên
# fixup  7a8b9c fix typo       -> gộp, bỏ message
# reword 0c1d2e add api        -> sửa message

git commit --fixup=1a2b3c         # đánh dấu commit này là bản sửa cho 1a2b3c
git rebase -i --autosquash main   # tự xếp và gộp các commit fixup

git cherry-pick 9f8e7d            # chép một commit cụ thể sang nhánh hiện tại (vd: đưa hotfix sang nhánh release)
git cherry-pick -x 9f8e7d         # thêm dòng "cherry picked from ..." để truy vết

git revert 9f8e7d                 # tạo commit MỚI đảo ngược 9f8e7d — an toàn trên nhánh chung
git revert -m 1 <merge-commit>    # revert một merge commit, giữ cha thứ nhất
```
::::

### reset — ba chế độ

:::tradeoff[reset vs revert để hoàn tác commit]{level=mid}
```bash
git reset --soft HEAD~1    # bỏ commit cuối, thay đổi vẫn nằm trong staging
git reset --mixed HEAD~1   # (mặc định) bỏ commit, thay đổi về working directory
git reset --hard HEAD~1    # bỏ commit VÀ xoá thay đổi — cẩn thận
```

`reset` dời con trỏ branch, tức viết lại lịch sử; `git revert <hash>` tạo commit mới đảo ngược. Trên nhánh chung, dùng `revert`.
:::

## 4. Chiến lược branching: Git Flow vs trunk-based

**Ý chính:** chọn theo cách release: nhiều phiên bản song song thì Git Flow, deploy liên tục với CI tốt thì trunk-based.

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Nhánh sống lâu | `main`, `develop` | `main` | `main` (trunk) |
| Nhánh tạm | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Rất ngắn (< 1–2 ngày) hoặc commit thẳng |
| Release | Cắt `release/x.y` từ `develop`, merge vào `main` + tag | Merge vào `main` là deploy | `main` luôn deploy được |
| Tính năng dở | Feature branch dài ngày | Feature branch | Ẩn sau **feature flag** |
| Hợp với | Mobile app, thư viện, on-premise, nhiều version | Web app nhỏ/vừa | CI/CD mạnh, deploy nhiều lần/ngày |
:::

```mermaid
gitGraph
  commit id: "v1.0" tag: "v1.0"
  branch develop
  checkout develop
  commit id: "dev"
  branch feature/search
  checkout feature/search
  commit id: "search"
  checkout develop
  merge feature/search
  branch release/1.1
  checkout release/1.1
  commit id: "bump version"
  checkout main
  merge release/1.1 tag: "v1.1"
  checkout develop
  merge release/1.1
```

Hỏi: *deploy bao lâu một lần? hỗ trợ nhiều version cùng lúc không? test có đủ tin để `main` luôn xanh?* Pipeline trunk-based ở [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).

::::deep[DORA và chi phí của Git Flow]
- Rủi ro: Git Flow có branch dài nên merge hell, tích hợp muộn; GitHub Flow cần CI tốt; trunk-based cần kỷ luật test, feature flag, review nhanh.
- Feature flag là công tắc bật/tắt tính năng lúc chạy. Trunk-based release từ trunk hoặc nhánh release cắt ra. Git Flow ổn định nhánh release rồi mới merge.
- "Tách branch từ release gần nhất" đúng với Git Flow hay mô hình release branch; trunk-based luôn tách từ `main` mới nhất.
- Nghiên cứu DORA (sách *Accelerate*): team hiệu suất cao thường dùng branch ngắn và tích hợp liên tục. Git Flow không "sai", nhưng chi phí (merge muộn, conflict lớn, release chậm) chỉ đáng khi phải duy trì nhiều phiên bản.
- Pipeline trunk-based: CI trên PR, merge vào `main` là lên staging, release bằng tag.
::::

## 5. Reflog: phao cứu sinh

**Ý chính:** Git ghi mọi lần HEAD và branch di chuyển, nên commit "mất" vì `reset --hard`, xoá nhầm branch hay rebase hỏng gần như luôn tìm lại được.

Reflog chỉ nằm trên máy bạn, giữ mục còn truy cập được khoảng 90 ngày, mục không còn truy cập được 30 ngày.

```bash
git reflog
# 3f2a1b0 HEAD@{0}: reset: moving to HEAD~3
# 9c8d7e6 HEAD@{1}: commit: feat(booking): add cancel api
# ...

git switch -c rescue 9c8d7e6       # tạo branch tại commit tưởng đã mất
# hoặc
git reset --hard HEAD@{1}          # quay về trạng thái ngay trước lần reset

git reflog show feature/coupon     # reflog của riêng một branch
git branch feature/coupon <hash>   # khôi phục branch đã xoá
```

:::pitfall[Reflog không cứu được thay đổi chưa từng commit]{level=mid}
File chỉ nằm trong working directory mà bị `reset --hard` là mất. Đã `git add` thì còn blob, tìm bằng `git fsck --lost-found`. Commit sớm, dọn sau bằng rebase.
:::

`git bisect` tìm commit gây bug bằng tìm kiếm nhị phân, mỗi bước loại một nửa số commit.

```bash
git bisect start
git bisect bad                 # commit hiện tại lỗi
git bisect good v1.2.0         # tag này còn chạy đúng
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # tự động chạy test ở từng bước
git bisect reset
```

::::deep[Reflog như lịch sử trình duyệt]
Reflog giống lịch sử trình duyệt: tab đã đóng vẫn mở lại được. Mặc định giữ như trên. Blob của thay đổi đã stage là blob "lơ lửng". Commit thường trên nhánh của mình.
::::

## 6. Quy trình code review với Pull Request

**Ý chính:** mọi thay đổi vào `main` đi qua một PR nhỏ, CI xanh, ít nhất một người duyệt; reviewer lo thiết kế và tính đúng, style để máy lo.

```mermaid
sequenceDiagram
  participant Dev
  participant GH as GitHub
  participant CI
  participant Rev as Reviewer
  Dev->>Dev: git switch -c feature/BK-42-cancel-booking
  Dev->>GH: git push -u origin feature/BK-42-cancel-booking
  Dev->>GH: Mở Pull Request (mô tả, cách test, ảnh/log)
  GH->>CI: Chạy build, test, lint, scan bảo mật
  CI-->>GH: Kết quả (bắt buộc xanh)
  Rev->>GH: Review, comment
  Dev->>GH: Push commit sửa (hoặc fixup)
  Rev->>GH: Approve
  GH->>GH: Squash/merge vào main, xoá branch
```

Hai thói quen quan trọng nhất: PR nhỏ (lý tưởng < 400 dòng thay đổi) và tự review diff của mình trước khi nhờ người khác.

::::deep[Checklist cho tác giả PR, reviewer và cấu hình bảo vệ trên GitHub]
**Tác giả PR:**

- PR nhỏ (lý tưởng < 400 dòng thay đổi). PR khổng lồ sẽ được review hời hợt.
- Mô tả: *vấn đề gì, giải pháp gì, vì sao chọn cách này, test thế nào, rủi ro gì*.
- Tự review diff của mình trước khi nhờ người khác.
- Tách refactor thuần và thay đổi hành vi ra hai PR.

**Reviewer**, theo thứ tự ưu tiên:

1. Thiết kế và tính đúng: giải quyết đúng vấn đề chưa, edge case, concurrency, transaction.
2. Bảo mật và dữ liệu: input validation, phân quyền, secret, migration có an toàn không (khoá bảng? rollback được không?).
3. Test: có test cho hành vi mới và bug vừa sửa không.
4. Khả năng đọc, đặt tên.
5. Style — để formatter/linter lo, đừng tốn công người.

Bảo vệ trên GitHub: *branch protection* cho `main` (cấm push thẳng, bắt buộc PR, CI xanh, ít nhất 1 approval) và file `CODEOWNERS` để tự gán người review theo thư mục.
::::

## Bài tập

**Đề:** Tạo một repo GitHub chứa bài tập lập trình của bạn. Mỗi chủ đề có một nhánh riêng (ví dụ "toán tử và điều kiện", "mảng, chuỗi, I/O"). Từ nhánh chủ đề, tạo nhánh con cho từng bài, đưa code vào, rồi merge các nhánh bài về nhánh chủ đề.

Gợi ý: đừng đặt nhánh bài là `<nhánh chủ đề>/01` — Git không cho branch `a/b` và `a/b/c` cùng tồn tại (xem lời giải).

::::deep[Lời giải: repo bài tập theo chủ đề và nhánh bài]
:::pitfall[Branch `a/b` không thể tồn tại cùng branch `a/b/c`]{level=junior}
Đặt nhánh chủ đề là `feature/03-operators-conditions` và nhánh bài là `feature/03-operators-conditions/01` thì Git báo lỗi:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

Lý do: branch được lưu dưới dạng file trong `.git/refs/heads/`. `feature/03-operators-conditions` đã là **file**, nên không thể đồng thời là **thư mục** chứa `01`. Cách sửa: đặt nhánh chủ đề ở "lá" khác, ví dụ `lesson/03-operators-conditions` và nhánh bài `exercise/03-operators-conditions/01`, hoặc dùng gạch: `feature/03-operators-conditions-ex01`.
:::

```bash
mkdir f01-exercises && cd f01-exercises
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Exercises - Git basics" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-exercises --private --source=. --remote=origin --push
# hoặc tạo trên web rồi: git remote add origin <url> && git push -u origin main

# --- Chủ đề 03 ---
git switch -c lesson/03-operators-conditions main
git push -u origin lesson/03-operators-conditions

git switch -c exercise/03-operators-conditions/01 lesson/03-operators-conditions
mkdir -p lesson03 && cp ~/old-code/lesson03/Ex01.java lesson03/
git add lesson03/Ex01.java
git commit -m "feat(lesson03): add exercise 01 - classify triangle"
git push -u origin exercise/03-operators-conditions/01

git switch lesson/03-operators-conditions
git merge --no-ff exercise/03-operators-conditions/01 -m "merge exercise 03/01 into lesson 03"
git push

# --- Chủ đề 05: lặp lại với exercise/05-arrays-text-io/02 ---
git switch -c lesson/05-arrays-text-io main
git switch -c exercise/05-arrays-text-io/02
# ... copy code, add, commit, push, switch về lesson, merge --no-ff

git log --oneline --graph --all     # kiểm tra cấu trúc
```

Giải thích:

- `--no-ff` giữ lại merge commit, nên `git log --graph` cho thấy rõ bài nào gộp vào chủ đề nào — đúng mục đích bài tập.
- Thực tế, bước merge nên đi qua **Pull Request** trên GitHub (exercise → lesson) để luyện quy trình review, thay vì merge ở máy.
- `.gitignore` có ngay commit đầu nên không lỡ đẩy file `.class` hay cấu hình IDE lên.
::::

**Bài thêm:** luyện conflict và reflog — tạo hai nhánh cùng sửa một dòng, merge cả hai vào `main`, resolve, rồi "lỡ tay" `reset --hard` và cứu lại.

::::deep[Lời giải bài thêm: conflict và reflog]
```bash
git switch -c a main && echo "price = 100" > p.txt && git add p.txt && git commit -m "a"
git switch -c b main && echo "price = 120" > p.txt && git add p.txt && git commit -m "b"
git switch main && git merge a && git merge b        # conflict ở p.txt
# sửa p.txt, xoá marker, git add p.txt, git commit
git reset --hard HEAD~2                              # "lỡ tay"
git reflog                                           # tìm lại hash merge commit
git reset --hard HEAD@{1}                            # cứu lại
```
::::

## Ghi nhớ

- [ ] Fast-forward khi nhánh đích đứng yên; `--no-ff` ép merge commit.
- [ ] Resolve conflict xong thì build và chạy test.
- [ ] Rebase chỉ trên nhánh riêng; đẩy lại bằng `--force-with-lease`.
- [ ] Nhánh chung dùng `revert`; `reset` có ba chế độ soft, mixed, hard.
- [ ] Chọn Git Flow hay trunk-based theo tần suất deploy, số version, độ tin của test.
- [ ] Reflog cứu commit đã mất, không cứu thay đổi chưa commit; `git bisect` tìm commit gây bug.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| merge conflict | /mɜːrdʒ ˈkɑːnflɪkt/ | xung đột khi gộp | "We hit a merge conflict because both teams edited the pricing logic." |
| rebase | /ˌriːˈbeɪs/ | đặt lại gốc nhánh | "I rebase my feature branch onto main before opening a pull request." |
| fast-forward | /ˌfæst ˈfɔːrwərd/ | tua thẳng con trỏ | "Since main hadn't moved, the merge was a fast-forward." |
| squash | /skwɑːʃ/ | gộp commit | "We squash each pull request into a single commit on main." |
| cherry-pick | /ˈtʃeri pɪk/ | chép một commit sang nhánh khác | "We cherry-picked the hotfix onto the release branch." |
| revert | /rɪˈvɜːrt/ | hoàn tác bằng commit ngược | "On a shared branch, revert is safer than reset." |
| reflog | /ˈriːflɑːɡ/ | nhật ký di chuyển của ref | "The reflog saved me after an accidental hard reset." |
| trunk-based development | /trʌŋk beɪst dɪˈveləpmənt/ | phát triển trên nhánh chính | "With trunk-based development, unfinished features hide behind flags." |
| feature flag | /ˈfiːtʃər flæɡ/ | cờ bật/tắt tính năng | "We merged the code behind a feature flag and enabled it gradually." |
| regression | /rɪˈɡreʃn/ | lỗi hồi quy | "I used git bisect to find the commit that introduced the regression." |
