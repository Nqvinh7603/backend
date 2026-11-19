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

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · [2. Remote, tag và backup](/posts/git-remote-tag-va-backup) · **3. Branching, merge, rebase và PR**

[Phần 1](/posts/git) đã nói commit là snapshot, branch chỉ là con trỏ tới commit, HEAD trỏ tới branch hiện tại. Phần này dùng nền đó cho làm việc nhóm: gộp branch, conflict, merge hay rebase, hoàn tác, chiến lược branching, reflog và Pull Request. Đọc xong, bạn biết lệnh nào an toàn trên nhánh chung và lệnh nào chỉ dùng trên nhánh riêng.

:::summary
- Fast-forward chỉ dời con trỏ; khi cả hai nhánh có commit mới, Git tạo merge commit có hai cha. `--no-ff` ép tạo merge commit.
- Resolve conflict xong phải build và chạy test: sạch cú pháp vẫn có thể sai logic.
- Merge giữ lịch sử thật; rebase cho lịch sử thẳng nhưng tạo commit mới (hash mới).
- Bẫy số 1: rebase commit đã push lên nhánh người khác đang dùng. Nếu phải đẩy lại nhánh riêng, dùng `--force-with-lease`.
- Trên nhánh chung, hoàn tác bằng `revert` (thêm commit ngược), không dùng `reset` (viết lại lịch sử).
- Git Flow hợp sản phẩm nhiều phiên bản song song; trunk-based hợp dịch vụ deploy liên tục, đổi lại cần CI và feature flag.
- Reflog cứu được gần như mọi commit "đã mất", trừ thay đổi chưa từng commit hay stage.

**Hình dung:** branch là bookmark trong một cuốn sổ chung. Merge viết thêm một trang "gộp hai mạch", rebase chép lại các trang của bạn ra sau trang mới nhất, còn reflog là lịch sử trình duyệt ghi mọi lần bạn lật trang.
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

**Ý chính:** branch cho mỗi người một ngữ cảnh riêng để làm song song, xong việc thì gộp lại. Vì branch chỉ là con trỏ, tạo và xoá branch gần như không tốn gì.

Ví dụ trong slide: Dev A làm Hotel, Dev B làm Room, cùng commit trên một dòng phát triển, nên code lỗi của A làm hỏng luôn phần của B.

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
`git checkout` làm quá nhiều việc: đổi branch, khôi phục file, và detached HEAD (HEAD trỏ thẳng vào commit thay vì vào branch). Git 2.23 tách ra `git switch` (đổi branch) và `git restore` (khôi phục file). Slide dùng `checkout` vẫn đúng, nhưng nên quen cả hai.
:::

### Đặt tên branch

**Ý chính:** đặt tên theo loại việc, khớp commit type: `feature/`, `fix/`, `refactor/`, `chore/`, `docs/`, thường kèm mã ticket như `feature/BK-123-search-by-city`.

Tách branch từ đâu (release gần nhất, `develop` hay `main`) tuỳ chiến lược branching — xem mục 4.

### Fast-forward và merge commit

**Ý chính:** nếu nhánh đích đứng yên, Git chỉ dời con trỏ; nếu cả hai cùng đi tiếp, Git tạo một commit gộp.

:::tradeoff[Fast-forward vs merge commit (`--no-ff`)]{level=mid}
Khi bạn `git merge feature/x` vào `main`:

- `main` chưa có commit mới kể từ lúc tách: Git dời con trỏ `main` lên đầu `feature/x`. Đó là **fast-forward**, không có commit mới.
- Cả hai đều có commit mới: Git tìm **merge base** (tổ tiên chung gần nhất), làm *three-way merge* (so mỗi bên với merge base để biết ai đổi gì) và tạo **merge commit** có hai cha.

`git merge --no-ff` ép luôn tạo merge commit để giữ dấu vết "đây là một feature".
:::

## 2. Merge conflict

**Ý chính:** conflict là lúc Git không tự quyết được nên lấy bên nào, nên bạn phải sửa tay. Sửa xong vẫn phải build và chạy test.

Ba trường hợp điển hình:

- Hai nhánh cùng sửa **cùng một vùng dòng** trong cùng file.
- Một nhánh **sửa** file X, nhánh kia **xoá** file X (*modify/delete conflict*).
- Hai nhánh đổi tên một file thành hai tên khác nhau (*rename/rename*).

Git đánh dấu chỗ xung đột ngay trong file:

```java
public BigDecimal totalPrice(Booking b) {
<<<<<<< HEAD
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights()));
=======
    return b.nightlyPrice().multiply(BigDecimal.valueOf(b.nights())).subtract(b.discount());
>>>>>>> feature/coupon
}
```

Các bước giải quyết:

1. Mở file bị conflict (`git status` liệt kê là "both modified").
2. Giữ bên hiện tại, giữ bên kia, hoặc **kết hợp** cả hai. Kết hợp thường đúng nhất: ví dụ trên cần cả discount.
3. **Xoá hết các dấu** `<<<<<<<`, `=======`, `>>>>>>>`.
4. `git add <file>` rồi `git commit` (hoặc `git rebase --continue` nếu đang rebase).

:::pitfall[Conflict đã resolve sạch vẫn có thể sai logic]{level=junior}
**Build và chạy test sau khi resolve merge conflict.** Conflict "sạch" về cú pháp vẫn có thể sai về logic, ví dụ gọi một hàm mà nhánh kia đã đổi chữ ký.
:::

:::pitfall[Khi rebase, "ours" và "theirs" bị đảo ngược]{level=mid}
`git checkout --ours file` / `--theirs file` lấy nguyên một bên. **Lưu ý:** khi rebase, hai chữ này bị đảo: ours là nhánh bạn đang rebase lên, theirs là commit của bạn đang được chép lại.
:::

- `git merge --abort` / `git rebase --abort` quay về trạng thái trước khi bắt đầu.
- **Phòng hơn chữa**: branch sống ngắn, đưa `main` vào thường xuyên, tách refactor lớn ra PR riêng, thống nhất formatter để không conflict vì khoảng trắng.

::::deep[Công cụ hỗ trợ resolve: zdiff3 và rerere]
:::til[`merge.conflictstyle zdiff3` hiện cả nội dung gốc khi conflict]{level=mid}
Bật `git config --global merge.conflictstyle zdiff3` để conflict marker hiện cả **nội dung gốc** ở merge base (tổ tiên chung) bên cạnh hai phía. Nhờ đó biết mỗi bên đã đổi gì so với ban đầu.
:::

`git rerere` (reuse recorded resolution) ghi nhớ cách bạn đã resolve một conflict để tự áp dụng lại lần sau gặp đúng conflict đó.
::::

## 3. Merge vs rebase

**Ý chính:** cả hai đều đưa thay đổi của nhánh này vào nhánh kia. Merge giữ lịch sử như đã xảy ra; rebase viết lại commit của bạn để lịch sử thẳng — chỉ làm thế với commit chưa ai dùng.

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
Rebase nhánh feature (`X`, `Y`) lên `main` (`A - B - C`) cho lịch sử thẳng: `A - B - C - X' - Y'`. Dấu phẩy nghĩa là `X'` và `Y'` là **commit mới** với hash mới, vì cha của chúng đã đổi.

| | Merge | Rebase |
| --- | --- | --- |
| Lịch sử | Giữ đúng như đã xảy ra; có merge commit | Thẳng, như thể code được viết tuần tự |
| Viết lại commit | Không | Có (hash mới) |
| An toàn với nhánh đã chia sẻ | An toàn | **Nguy hiểm** — người khác đang dựa trên commit cũ |
| Resolve conflict | Một lần cho cả nhánh | Có thể phải resolve ở từng commit |
| `git bisect`, `git log` | Rối hơn khi nhiều merge | Gọn |
| Truy vết "feature này vào lúc nào" | Rõ nhờ merge commit | Mất, trừ khi dùng `--no-ff` khi merge cuối |
:::

:::pitfall[Rebase commit đã chia sẻ làm hỏng nhánh của người khác]{level=mid}
**Quy tắc vàng:** *không rebase những commit đã push lên nhánh mà người khác đang dùng.* Rebase nhánh feature của riêng bạn thì thoải mái. Nếu đã push nó, đẩy lại bằng `git push --force-with-lease` (không phải `--force`): lệnh này từ chối ghi đè nếu remote có commit bạn chưa thấy.
:::

Cách làm mình thấy hiệu quả ở các team:

- Trong lúc làm: `git pull --rebase` để cập nhật nhánh feature cá nhân.
- Trước khi mở PR: `git rebase -i main` để gộp, sửa commit cho sạch.
- Khi merge PR: *merge commit*, *squash and merge* (gộp cả PR thành một commit — phổ biến nhất với trunk-based), hoặc *rebase and merge*.

### Interactive rebase, squash, cherry-pick, revert

**Ý chính:** interactive rebase dọn commit trên nhánh riêng; cherry-pick chép một commit sang nhánh khác; revert hoàn tác bằng commit mới, an toàn trên `main`.

- **Squash**: gộp nhiều commit thành một (`git rebase -i HEAD~4`, đổi `pick` thành `squash` hoặc `fixup`).
- **Cherry-pick**: áp thay đổi của một commit lên nhánh khác, tạo commit mới với hash khác. Hợp cho hotfix, không nên là cách tích hợp chính vì sinh commit trùng nội dung ở hai nhánh.
- **Revert**: thêm commit ngược lại, không viết lại lịch sử. Đây là cách đúng để hoàn tác trên `main`.

::::deep[Lệnh chi tiết: rebase -i, fixup/autosquash, cherry-pick -x, revert merge commit]
Slide gợi ý đọc thêm ba khái niệm này, nên mình viết luôn:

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

**Ý chính:** `reset` kéo con trỏ branch lùi lại, ba chế độ khác nhau ở chỗ thay đổi còn nằm đâu. Vì viết lại lịch sử, chỉ dùng trên nhánh riêng.

:::tradeoff[reset vs revert để hoàn tác commit]{level=mid}
```bash
git reset --soft HEAD~1    # bỏ commit cuối, thay đổi vẫn nằm trong staging
git reset --mixed HEAD~1   # (mặc định) bỏ commit, thay đổi về working directory
git reset --hard HEAD~1    # bỏ commit VÀ xoá thay đổi — cẩn thận
```

`reset` di chuyển con trỏ branch, nên là viết lại lịch sử. `git revert <hash>` thì tạo commit mới đảo ngược thay đổi, không viết lại lịch sử. Trên nhánh chung, dùng `revert`.
:::

## 4. Chiến lược branching: Git Flow vs trunk-based

**Ý chính:** chọn theo cách bạn release. Phải duy trì nhiều phiên bản song song thì Git Flow; deploy liên tục với CI tốt thì trunk-based.

:::tradeoff[Git Flow vs GitHub Flow vs trunk-based development]{level=senior}
| | Git Flow | GitHub Flow | Trunk-based development |
| --- | --- | --- | --- |
| Nhánh sống lâu | `main`, `develop` | `main` | `main` (trunk) |
| Nhánh tạm | `feature/*`, `release/*`, `hotfix/*` | `feature/*` | Nhánh rất ngắn (< 1–2 ngày) hoặc commit thẳng |
| Release | Cắt `release/x.y` từ `develop`, ổn định rồi merge vào `main` + tag | Merge vào `main` là deploy | `main` luôn deploy được; release từ trunk hoặc nhánh release cắt ra |
| Tính năng dở dang | Nằm trên feature branch dài ngày | Nằm trên feature branch | Ẩn sau **feature flag** (công tắc bật/tắt tính năng lúc chạy) |
| Hợp với | Sản phẩm có phiên bản (mobile app, thư viện, phần mềm on-premise), nhiều version hỗ trợ song song | Web app nhỏ/vừa, deploy thường xuyên | Team có CI/CD mạnh, test tự động tốt, deploy nhiều lần/ngày |
| Rủi ro | Branch dài → merge hell, tích hợp muộn | Cần CI tốt | Cần kỷ luật: test, feature flag, review nhanh |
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

Câu "tách branch từ release gần nhất" trong slide đúng với Git Flow hay mô hình release branch. Với trunk-based, bạn luôn tách từ `main` mới nhất. Pipeline đi kèm trunk-based (CI trên PR, merge vào `main` là lên staging, release bằng tag) có ở [CI/CD cho backend](/posts/ci-cd-pipeline-cho-backend).

Góc nhìn senior: nghiên cứu DORA (sách *Accelerate*) cho thấy team hiệu suất cao thường dùng branch ngắn và tích hợp liên tục. Git Flow không "sai", nhưng chi phí của nó (merge muộn, conflict lớn, release chậm) chỉ đáng khi phải duy trì nhiều phiên bản. Khi chọn, hỏi ba câu: *deploy bao lâu một lần? có phải hỗ trợ nhiều version cùng lúc không? test tự động có đủ tin để `main` luôn xanh không?*

## 5. Reflog: phao cứu sinh

**Ý chính:** Git ghi lại mọi lần HEAD và branch di chuyển, nên commit "mất" vì `reset --hard`, xoá nhầm branch hay rebase hỏng gần như luôn tìm lại được.

Reflog chỉ nằm trên máy bạn, mặc định giữ mục còn truy cập được khoảng 90 ngày, mục không còn truy cập được 30 ngày. Giống lịch sử trình duyệt: tab đã đóng vẫn mở lại được.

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
Reflog **không** cứu được thay đổi chưa từng commit hoặc stage: file chỉ nằm trong working directory mà bị `reset --hard` là mất. Thay đổi đã `git add` thì còn blob "lơ lửng", tìm bằng `git fsck --lost-found`. Bài học: commit sớm, commit thường trên nhánh của mình, dọn sau bằng rebase.
:::

Một công cụ nữa đáng biết: `git bisect` tìm commit gây bug bằng tìm kiếm nhị phân — mỗi bước loại một nửa số commit.

```bash
git bisect start
git bisect bad                 # commit hiện tại lỗi
git bisect good v1.2.0         # tag này còn chạy đúng
git bisect run ./mvnw -q test -Dtest=BookingPriceTest   # tự động chạy test ở từng bước
git bisect reset
```

## 6. Quy trình code review với Pull Request

**Ý chính:** mọi thay đổi vào `main` đi qua một PR nhỏ, có CI xanh và ít nhất một người duyệt. Reviewer ưu tiên thiết kế và tính đúng, để style cho máy lo.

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

**Đề (diễn đạt lại):** Tạo một repo GitHub chứa bài tập của khoá. Mỗi buổi học có một nhánh riêng (ví dụ "toán tử và điều kiện", "mảng, chuỗi, I/O"). Từ nhánh buổi học, tạo nhánh con cho từng bài, đưa code vào, rồi merge các nhánh bài về nhánh buổi học.

Gợi ý: đừng đặt nhánh bài là `<nhánh buổi>/01` — Git không cho branch `a/b` và `a/b/c` cùng tồn tại (xem lời giải).

::::deep[Lời giải: repo bài tập theo buổi và nhánh bài]
:::pitfall[Branch `a/b` không thể tồn tại cùng branch `a/b/c`]{level=junior}
Đặt nhánh buổi là `feature/03-operators-conditions` và nhánh bài là `feature/03-operators-conditions/01` thì Git báo lỗi:

```text
fatal: cannot lock ref 'refs/heads/feature/03-operators-conditions/01':
'refs/heads/feature/03-operators-conditions' exists; cannot create 'refs/heads/feature/03-operators-conditions/01'
```

Lý do: branch được lưu dưới dạng file trong `.git/refs/heads/`. `feature/03-operators-conditions` đã là **file**, nên không thể đồng thời là **thư mục** chứa `01`. Cách sửa: đặt nhánh buổi ở "lá" khác, ví dụ `lesson/03-operators-conditions` và nhánh bài `exercise/03-operators-conditions/01`, hoặc dùng gạch: `feature/03-operators-conditions-ex01`. (Đề ghi hai tên repo hơi khác nhau, mình chọn một tên thống nhất.)
:::

```bash
mkdir f01-homework && cd f01-homework
git init -b main
cat > .gitignore <<'EOF'
target/
out/
*.class
.idea/
*.iml
.DS_Store
EOF
echo "# Homework - Fundamentals of Backend" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"

gh repo create f01-homework --private --source=. --remote=origin --push
# hoặc tạo trên web rồi: git remote add origin <url> && git push -u origin main

# --- Buổi 03 ---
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

# --- Buổi 05: lặp lại với exercise/05-arrays-text-io/02 ---
git switch -c lesson/05-arrays-text-io main
git switch -c exercise/05-arrays-text-io/02
# ... copy code, add, commit, push, switch về lesson, merge --no-ff

git log --oneline --graph --all     # kiểm tra cấu trúc
```

Giải thích:

- `--no-ff` giữ lại merge commit, nên `git log --graph` cho thấy rõ bài nào gộp vào buổi nào — đúng mục đích bài tập.
- Thực tế, bước merge nên đi qua **Pull Request** trên GitHub (exercise → lesson) để luyện quy trình review, thay vì merge ở máy.
- `.gitignore` có ngay commit đầu nên không lỡ đẩy file `.class` hay cấu hình IDE lên.
::::

**Bài thêm (tự đặt):** luyện conflict và reflog — tạo hai nhánh cùng sửa một dòng, merge cả hai vào `main`, resolve, rồi "lỡ tay" `reset --hard` và cứu lại.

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

- Giải thích được khi nào merge là fast-forward, khi nào Git tạo merge commit, và `--no-ff` để làm gì.
- Biết khi nào rebase an toàn, khi nào không, và vì sao dùng `--force-with-lease` thay cho `--force`.
- Chọn được giữa `reset` và `revert`, và nói được ba chế độ của `reset`.
- Lập luận được Git Flow hay trunk-based cho một team dựa trên tần suất deploy, số version và độ tin của test.
- Biết cứu commit bằng reflog và giới hạn của nó, và tìm commit gây bug bằng `git bisect`.

## Câu hỏi phỏng vấn

### Junior

:::interview[Merge conflict xảy ra khi nào và giải quyết thế nào?]{level=junior}
**Khi Git không tự quyết được bên nào đúng: hai nhánh sửa cùng vùng dòng, hoặc một bên sửa còn bên kia xoá/đổi tên file.**

Mở file, giữ một bên hoặc kết hợp, xoá các marker `<<<<<<< ======= >>>>>>>`, `git add`, rồi `commit` (hoặc `rebase --continue`). Sau đó build và chạy test, vì conflict có thể sai logic dù đúng cú pháp.
:::

:::interview[Fast-forward merge là gì? Khi nào Git tạo merge commit?]{level=junior}
**Fast-forward là khi Git chỉ dời con trỏ nhánh đích lên, không tạo commit mới; merge commit xuất hiện khi cả hai nhánh đều có commit mới.**

Nếu nhánh đích chưa có commit mới kể từ lúc tách nhánh, Git dời con trỏ lên commit cuối của nhánh feature. Nếu cả hai đều đi tiếp, Git làm three-way merge dựa trên merge base và tạo merge commit có hai cha. `git merge --no-ff` ép tạo merge commit kể cả khi fast-forward được, để giữ dấu vết của feature.
:::

:::interview[Detached HEAD là gì, có nguy hiểm không?]{level=junior}
**HEAD trỏ thẳng vào một commit thay vì vào một branch, thường do `git checkout <hash>` hoặc checkout một tag. Xem code thì an toàn; nguy hiểm là commit mới tạo ở trạng thái này không thuộc branch nào và dễ bị bỏ quên.**

- Muốn giữ việc vừa làm: `git switch -c fix/from-tag` trước khi chuyển đi chỗ khác.
- Lỡ chuyển đi rồi: commit vẫn nằm trong `git reflog` (mặc định giữ 90 ngày với commit còn reachable từ reflog, 30 ngày với commit unreachable), tạo branch từ hash đó là cứu được.
- CI hay checkout ở trạng thái detached (theo một commit cụ thể); đó là bình thường.
:::

### Mid

:::interview[Merge và rebase khác nhau thế nào? Khi nào dùng cái nào?]{level=mid}
**Merge giữ nguyên lịch sử bằng merge commit; rebase chép lại commit của bạn lên đầu nhánh đích, tạo hash mới và lịch sử thẳng.**

Dùng rebase cho nhánh cá nhân chưa chia sẻ (cập nhật từ main, dọn commit trước PR). Dùng merge (hoặc squash merge qua PR) để đưa vào nhánh chung. Không rebase commit mà người khác đã dựa vào.
:::

:::interview[revert và reset khác nhau thế nào?]{level=mid}
**`reset` viết lại lịch sử, chỉ an toàn trên nhánh cá nhân; `revert` thêm commit ngược, an toàn trên nhánh chung.**

`reset` di chuyển con trỏ branch về commit cũ. `revert` tạo một commit mới đảo ngược thay đổi của commit cũ, không đụng tới lịch sử đã có, nên dùng được trên `main`.
:::

:::interview[--force-with-lease khác --force thế nào?]{level=mid}
**`--force` ghi đè remote bất kể trên đó có gì; `--force-with-lease` từ chối nếu remote đã có commit bạn chưa thấy.**

`--force-with-lease` chỉ ghi đè khi remote vẫn ở đúng commit bạn biết lần cuối (theo remote-tracking branch — bản sao trên máy bạn của nhánh remote). Nếu ai đó vừa push thêm, lệnh bị từ chối, tránh xoá mất công của đồng đội.
:::

:::interview[Squash merge có ưu nhược điểm gì?]{level=mid}
**Ưu: mỗi PR là một commit, lịch sử gọn, revert cả tính năng bằng một lệnh. Nhược: mất commit nhỏ bên trong và dễ conflict lặp nếu nhánh feature còn được dùng tiếp.**

Mất chi tiết commit nhỏ làm khó bisect bên trong PR. Nếu nhánh feature tiếp tục được dùng sau khi squash, Git không nhận ra các commit của nó đã được merge, nên dễ sinh conflict lặp lại.
:::

:::interview[Cherry-pick dùng khi nào, có rủi ro gì?]{level=mid}
**Dùng khi cần đưa một commit cụ thể sang nhánh khác mà không merge cả nhánh, điển hình là đưa hotfix từ main sang nhánh release cũ.**

Rủi ro: commit trùng nội dung nhưng khác hash ở hai nhánh, về sau merge hai nhánh có thể conflict. Commit được pick cũng có thể phụ thuộc vào commit khác chưa có ở nhánh đích. Dùng `-x` để ghi nguồn gốc.
:::

:::interview[`git reset --soft`, `--mixed` và `--hard` khác nhau thế nào?]{level=mid}
**Cả ba đều dời branch hiện tại về commit đích; khác nhau ở chỗ có đụng vào staging area và working tree không: `--soft` giữ cả hai, `--mixed` (mặc định) xoá staging nhưng giữ file, `--hard` ghi đè cả file.**

| Lệnh | Branch/HEAD | Staging area | Working tree |
| --- | --- | --- | --- |
| `reset --soft HEAD~2` | lùi 2 commit | giữ, thay đổi của 2 commit nằm sẵn ở staged | giữ |
| `reset --mixed HEAD~2` | lùi 2 commit | khớp commit đích, thay đổi thành unstaged | giữ |
| `reset --hard HEAD~2` | lùi 2 commit | khớp commit đích | **ghi đè**, mất thay đổi chưa commit |

- `--soft` là cách nhanh để gộp vài commit cuối thành một: `reset --soft HEAD~3` rồi `commit`.
- Thay đổi chưa commit mất do `--hard` thì reflog không cứu được (chưa từng là commit); commit bị lùi thì cứu được bằng reflog.
- Branch đã push lên nhánh chung: dùng `revert`, không reset.
:::

### Senior

:::interview[Lỡ reset --hard mất 3 commit, hoặc xoá nhầm branch chưa merge. Bạn cứu thế nào?]{level=senior}
**Dùng `git reflog` tìm hash trước lần reset (hoặc commit cuối của branch đã xoá), rồi tạo branch tại đó hoặc reset về đó.**

Lệnh: `git branch rescue <hash>` hoặc `git reset --hard HEAD@{n}`. Commit vẫn còn trong object database cho đến khi bị gc (garbage collection, mặc định cỡ 30–90 ngày). Thay đổi chưa từng stage/commit thì reflog không cứu được.
:::

:::interview[Git Flow hay trunk-based? Bạn chọn thế nào cho một team?]{level=senior}
**Tuỳ cách release: nhiều version song song thì Git Flow, deploy liên tục với CI mạnh thì trunk-based.**

- Git Flow hợp sản phẩm có phiên bản (app mobile, thư viện, on-premise), đổi lại tích hợp muộn, conflict lớn.
- Trunk-based hợp dịch vụ web deploy liên tục: branch ngắn, main luôn deploy được, tính năng dở dang ẩn sau feature flag. Nó đòi hỏi CI nhanh, test tự động tin cậy, review nhanh.
- Mình xem tần suất deploy, số version cần duy trì và độ trưởng thành của test, và thường nghiêng về trunk-based + release branch khi cần hotfix bản cũ.
:::

:::interview[Làm sao để tìm commit nào gây ra một bug hồi quy trong 500 commit gần nhất?]{level=senior}
**Dùng `git bisect`: tìm kiếm nhị phân giữa một commit tốt và một commit xấu, khoảng log2(500) ≈ 9 bước.**

Mỗi bước bạn (hoặc một script qua `git bisect run`) báo commit đó tốt hay xấu, Git chia đôi khoảng còn lại. Bisect chỉ hiệu quả khi mỗi commit đều build và test được — đó là lý do commit hygiene quan trọng.
:::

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

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
