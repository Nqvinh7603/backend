---
title: "Git: commit là snapshot, staging area và object model"
description: "Vì sao một commit gọn quyết định bạn revert, bisect và review được hay không: ba vùng của Git, object model (blob, tree, commit), Conventional Commits, hoàn tác trong ngày bằng restore và amend, và cách duyệt commit do AI agent tạo."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [staging-area, object-model, conventional-commits, commit-hygiene, git-amend]
---

> Cụm bài **Git**: **1. Commit và object model** · [2. Branching, merge, rebase và PR](/posts/git-branching-merge-rebase)

:::summary
```mermaid
flowchart TD
  W["Working directory"] -->|git add| S["Staging area"]
  S -->|git commit| C["Commit = snapshot"]
  C --> T["tree, blob theo hash"]
  B["Branch = file chứa hash"] --> C
```

- Git là VCS phân tán: mỗi bản clone có đủ lịch sử, commit, log, diff chạy offline.
- Staging area là bản nháp commit: chọn đúng thay đổi nào đi cùng nhau, kể cả từng đoạn với `git add -p`.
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
Lịch sử **bất biến**: amend tạo commit **mới** với hash mới. Chưa push thì sửa thoải mái; đã push thì thêm một commit sửa.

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

## 1. Vấn đề thật

AI agent sửa bug tính phí trong 3 dòng, nhưng formatter của nó đổi thêm 300 dòng ở 14 file, rồi `git add .` kéo luôn `.env`. Commit "fix stuff" lên `main`. Ba ngày sau cần revert riêng phần sửa phí thì không tách được, còn key cổng thanh toán đã lộ.

## 2. Vì sao commit phải gọn

**Ý chính:** lịch sử có ích khi trả lời được "ai đổi gì, khi nào, vì sao, quay lại thế nào". Git trả lời bằng snapshot định danh theo nội dung; đơn vị để revert, bisect, review là **một commit**.

```mermaid
flowchart TB
  MAIN(["refs/heads/main"]) --> C2["commit c2"]
  C2 --> C1["commit c1"]
  C2 --> T2["tree /"]
  C1 --> T1["tree /"]
  T2 --> B1["blob README.md"]
  T1 --> B1
  T2 --> B2["blob Fee.java (mới)"]
```

| Hệ quả | Vì sao | Nghĩa với bạn |
| --- | --- | --- |
| Commit là snapshot, không phải diff | file không đổi trỏ lại đúng blob cũ | repo không phình theo số commit |
| Lịch sử bất biến | hash commit tính từ tree, cha, tác giả, message | amend, rebase là tạo commit mới, hash mới |
| Branch gần như miễn phí | branch chỉ chứa một hash | tạo nhánh cho mọi việc nhỏ |
| Revert, bisect theo commit | công cụ chỉ thấy commit, không thấy "ý định" | trộn hai ý thì không gỡ riêng được |

Ý tưởng định danh theo nội dung không riêng Git: Docker image layer dùng digest `sha256:`, Mercurial cũng lưu lịch sử phân tán. GitHub hay GitLab chỉ là nơi host repo kèm PR, CI.

## 3. Mô hình tư duy

**Ý chính:** viết mỗi commit như một thay đổi người khác có thể revert một mình, đọc một mình, và `git bisect` dừng được ở đó.

| Thao tác | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `git add -p` (stage từng đoạn) | một lần sửa chứa hai ý: bug và đổi tên | thay đổi đã gọn một ý |
| `git add .` | repo có `.gitignore` tốt và bạn vừa đọc `git status` | chưa xem `git status`, có file lạ |
| `git commit --amend` | sửa commit cuối **chưa push**: quên file, sai message | commit đã push lên nhánh người khác dùng |
| `git restore <file>` | bỏ thay đổi chưa stage, chắc chắn không cần | còn muốn giữ: dùng `git stash` hoặc commit tạm |
| Squash các commit "wip" | trước khi mở PR | sau khi đã merge vào nhánh chung |
| Tách formatter ra commit `style` riêng | formatter đổi nhiều dòng | thay đổi format nằm đúng dòng bạn sửa |

## 4. Trong thực tế

**Ý chính:** đọc lại đúng thứ sắp commit trước khi commit; mọi thói quen khác xoay quanh việc đó.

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

Message theo [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): `type(scope): description`. Đặc tả chỉ định nghĩa `feat` và `fix`; `style`, `refactor`, `perf`, `test`… là quy ước Angular mà commitlint khuyến nghị. Dấu `!` hoặc footer `BREAKING CHANGE:` ứng với tăng major. Công cụ khác: Mercurial có `hg commit -i` tương tự `add -p`; IDE (IntelliJ, VS Code) cho stage từng dòng.

::::deep[Version control, VCS tập trung và phân tán, repository]
Version control system (VCS) theo dõi thay đổi của một tập file theo thời gian. Copy cả thư mục thành `project-v1`, `project-final`, `project-final-that-su`... vừa tốn dung lượng vừa không biết bản nào sửa gì, ai sửa, quay lại ra sao; thêm người thứ hai là sụp.

VCS cho lưu và đánh dấu phiên bản (version, tag), xem lại code cũ, diff và hoàn tác, biết ai sửa dòng nào, khi nào, vì sao (`git blame`, commit message).

:::tradeoff[VCS tập trung vs phân tán]{level=junior}
| | Tập trung (centralized) | Phân tán (distributed) |
| --- | --- | --- |
| Ví dụ | Subversion (SVN), CVS, Perforce | Git, Mercurial |
| Lịch sử nằm ở đâu | Chỉ trên server | Mỗi máy có bản đầy đủ |
| Làm việc offline | Gần như không | Commit, branch, log, diff đều offline |
| Branch | Tốn kém, ít dùng | Rẻ (chỉ là một con trỏ), dùng liên tục |
:::

Repository (repo) là code cộng toàn bộ lịch sử của nó, nằm trong thư mục `.git`. Xoá `.git` là mất lịch sử, code hiện tại vẫn còn. Thường một repo ứng với một ứng dụng. Ngoại lệ là *monorepo*: nhiều service trong một repo (Google, Meta dùng cách này).

```bash
mkdir booking-service && cd booking-service
git init            # tạo thư mục .git — đây chính là "repo"
git init -b main    # đặt tên nhánh mặc định là main (Git >= 2.28)
```

Không có `-b` và không cấu hình `init.defaultBranch`, Git 2.x vẫn đặt nhánh đầu là `master`; Git 3.0 dự kiến đổi sang `main` (chưa có ngày phát hành, xem Tham khảo).
::::

::::deep[Ba vùng của Git: sơ đồ và lệnh đầy đủ]
Bạn sửa file ở working directory, chọn thay đổi nào vào commit bằng `git add` (đưa vào staging area), rồi `git commit` đóng gói đúng những gì đang stage thành một mốc lịch sử.

Khác "Save", **commit** gói thay đổi trên nhiều file kèm tác giả, thời gian và lời giải thích. **Staging area** (*index*) là bản nháp của commit tiếp theo: đưa dần từng thay đổi đã xong vào trong lúc code.

```mermaid
flowchart LR
  WD[Working directory<br/>file trên máy] -- git add --> SA[Staging area<br/>index]
  SA -- git commit --> REPO[(Repository<br/>chuỗi commit)]
  REPO -- git restore / git switch --> WD
  SA -->|"git restore --staged"| WD
```

```bash
git status                 # file nào đã sửa, file nào đã stage, file nào chưa được theo dõi
git add src/Hotel.java     # stage một file
git add .                  # stage mọi thay đổi trong thư mục hiện tại
git add -p                 # stage từng đoạn (hunk) — senior hay dùng để tách commit sạch
git diff                   # working directory so với staging
git diff --staged          # staging so với commit gần nhất (cái sắp được commit)
git commit -m "feat(hotel): add search by city"
git log --oneline --graph --decorate
```

Mỗi commit có một **mã hash** tính từ nội dung: đổi một byte là ra hash khác. Mặc định là SHA-1 40 ký tự hex (ví dụ `a1b2c3d...`). Git đã hỗ trợ repo SHA-256 (64 ký tự) qua `git init --object-format=sha256`, và Git 3.0 dự kiến đặt SHA-256 làm mặc định cho repo mới; tới Git 2.56 (bản mình kiểm, tháng 11/2026) mặc định vẫn là SHA-1.

:::pitfall[`git add .` dễ stage nhầm file rác]{level=junior}
`git add .` dễ lỡ stage log, `.env`, file build. Có `.gitignore` từ commit đầu tiên và đọc lại `git status` trước khi commit.
:::
::::

::::deep[Object model: bốn loại object và các hệ quả]
Git là một kho key-value theo nội dung (content-addressable store — key là hash của nội dung, value là nội dung đã nén). Commit trỏ tới tree (thư mục), tree trỏ tới blob (nội dung file), còn branch chỉ là con trỏ tới commit. Đây là câu hỏi phỏng vấn senior kinh điển.

| Object | Chứa gì |
| --- | --- |
| **blob** | Nội dung một file (không có tên file) |
| **tree** | Danh sách `tên → blob/tree` kèm quyền — tức là một thư mục |
| **commit** | Trỏ tới một tree gốc + commit cha (0, 1 hoặc nhiều) + tác giả, committer, thời gian, message |
| **tag** (annotated) | Trỏ tới một object khác, có người tạo, message, có thể ký GPG |

```mermaid
flowchart TB
  C2[commit c2<br/>feat: add room] --> C1[commit c1<br/>init]
  C2 --> T2[tree /]
  T2 --> B1[blob README.md]
  T2 --> T3[tree src/]
  T3 --> B2[blob Hotel.java]
  T3 --> B3[blob Room.java]
  C1 --> T1[tree /]
  T1 --> B1
  MAIN([refs/heads/main]) --> C2
  HEAD([HEAD]) --> MAIN
```

| Hệ quả | Vì sao |
| --- | --- |
| **Commit là snapshot, không phải diff** | File không đổi dùng lại blob cũ nên repo không phình; Git còn nén vào *packfile* bằng delta |
| **Lịch sử bất biến** | Hash commit phụ thuộc hash cha; amend, rebase là *tạo commit mới*, commit cũ còn tới khi bị dọn rác |
| **Branch gần như miễn phí** | Với backend lưu ref mặc định (`files`) và SHA-1, `refs/heads/main` là file text 41 byte chứa hash. Git 2.45 thêm backend `reftable` (`git init --ref-format=reftable`), lưu ref trong file nhị phân; Git 3.0 dự kiến dùng nó làm mặc định |
| **HEAD** | Trỏ tới branch hiện tại, hoặc thẳng vào commit (*detached HEAD*) |

Lệnh tự soi object model:

```bash
echo "hello" | git hash-object --stdin   # ra hash của blob
git cat-file -t HEAD                     # commit
git cat-file -p HEAD                     # in ra tree, parent, author...
git cat-file -p HEAD^{tree}              # in ra nội dung thư mục gốc
cat .git/HEAD                            # ref: refs/heads/main
cat .git/refs/heads/main                 # một hash
```

**Hình dung:** Git là một kho ảnh chụp đánh số theo nội dung. Ảnh trùng chỉ cất một lần, còn branch là tờ giấy ghi "ảnh mới nhất là số mấy".
::::

::::deep[Conventional Commits: cú pháp, bảng type và ví dụ]
```text
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

**type** là loại thay đổi (`feat`, `fix`, `refactor`...), **scope** là domain bị ảnh hưởng (`user`, `booking`, `payment`), **description** là tóm tắt ngắn. Tool như semantic-release đọc message để tự tính version và sinh changelog.

| type | Khi nào dùng |
| --- | --- |
| `feat` | Thêm tính năng mới cho người dùng |
| `fix` | Sửa bug |
| `refactor` | Đổi cấu trúc code mà **không đổi hành vi** |
| `perf` | Tối ưu hiệu năng |
| `style` | Format, khoảng trắng, dấu chấm phẩy — không đổi logic |
| `test` | Thêm/sửa test |
| `docs` | Tài liệu |
| `build` / `ci` | Build tool, dependency, pipeline |
| `chore` | Việc vặt khác (dọn dẹp, cấu hình) |

Ví dụ của mình:

```text
feat(booking): reject bookings with checkout before checkin
fix(hotel): return 404 instead of 500 when hotel id is unknown
refactor(search): extract price calculation into PricingService
style: reformat with google-java-format
feat(api)!: rename /hotels/search to /hotels

BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.
```

:::pitfall[Sửa format là `style`, không phải `refactor`]{level=junior}
Theo quy ước Angular (commitlint khuyến nghị; đặc tả Conventional Commits chỉ định nghĩa `feat` và `fix`), sửa *format* là `style`; `refactor` là đổi cấu trúc không đổi hành vi. Còn có `perf`, `test`, `build`, `ci`. Dấu `!` hoặc footer `BREAKING CHANGE:` đánh dấu phá tương thích; semantic-release dựa vào đó để tăng major version.
:::
::::

::::deep[Commit hygiene senior để ý khi đọc lịch sử]
| Quy tắc | Chi tiết |
| --- | --- |
| **Một commit, một ý** | Không trộn "sửa bug" với "đổi tên biến khắp nơi"; tách bằng `git add -p` |
| **Commit nào cũng build và pass test** | Để `git bisect` (chia đôi lịch sử tìm commit gây bug) dùng được |
| **Subject thể mệnh lệnh, ≤ ~72 ký tự** | "add", không phải "added"/"adding" |
| **Body giải thích *vì sao*** | Diff đã cho thấy *cái gì* |
| **Không commit secret** | Lỡ push là đã lộ: rotate ngay, rồi mới xoá khỏi lịch sử (`git filter-repo`) |
| **Dọn "wip", "fix typo" trước PR** | Interactive rebase / squash, không phải sau khi merge |
::::

::::deep[Hoàn tác trong ngày: restore và amend]
Chưa push thì `git restore` bỏ thay đổi hoặc bỏ stage, `git commit --amend` sửa commit cuối. Đã push thì thêm một commit sửa thay vì amend.

```bash
git restore src/Hotel.java            # bỏ thay đổi chưa stage của file (mất hẳn, cẩn thận)
git restore --staged src/Hotel.java   # bỏ file khỏi staging, thay đổi vẫn còn trong working directory
git commit --amend                    # sửa commit cuối: thêm file quên add, sửa message
git commit --amend --no-edit          # gộp thay đổi đang stage vào commit cuối, giữ nguyên message
```

`--amend` tạo commit **mới** thay cho commit cuối (hash đổi, đúng như object model). `git restore` và `git switch` có từ Git 2.23 và hết nhãn "experimental" từ Git 2.51; `git checkout` vẫn được giữ.
::::

::::deep[Luyện tay: tự kiểm chứng object model]
**Đề:** Chứng minh bằng lệnh rằng (a) commit là snapshot nhưng file không đổi không bị lưu lần thứ hai, (b) branch chỉ là một file chứa hash.

```bash
git init -b main objects-lab && cd objects-lab
echo "hello" > a.txt && echo "world" > b.txt
git add . && git commit -qm "first"
echo "world v2" > b.txt
git commit -qam "second"

git rev-parse HEAD:a.txt HEAD~1:a.txt     # hai hash GIỐNG nhau: a.txt không đổi, dùng lại đúng một blob
git rev-parse HEAD:b.txt HEAD~1:b.txt     # hai hash KHÁC nhau: b.txt đổi nội dung nên có blob mới
git cat-file -p HEAD                      # tree + parent + author: commit trỏ tới cả cây, không phải diff
cat .git/refs/heads/main                  # đúng bằng hash in ra ở dòng dưới
git rev-parse HEAD
git count-objects -v                      # count: 7
```

Kết quả: hai commit chỉ tạo 7 object: 3 blob (`hello`, `world`, `world v2`), 2 tree và 2 commit. `a.txt` có trong cả hai snapshot nhưng chỉ một blob, vì cùng nội dung thì cùng hash. Vì thế "commit là snapshot" không làm repo phình gấp đôi. (`cat .git/refs/heads/main` chỉ đúng với backend `files` mặc định.)
::::

::::deep[Tham khảo]
Kiểm tháng 11/2026:

- [Git 2.28 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.28.0.adoc): tên nhánh đầu tiên cấu hình được (`init.defaultBranch`, `git init -b`).
- [Git 2.23 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.23.0.adoc) (`git switch`, `git restore` ra đời) và [Git 2.51 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.51.0.adoc) ("no longer experimental").
- [Git 2.45 release notes](https://github.com/git/git/blob/master/Documentation/RelNotes/2.45.0.adoc): backend `reftable`, `git init --ref-format=reftable`.
- [git-scm: BreakingChanges](https://git-scm.com/docs/BreakingChanges): Git 3.0 dự kiến mặc định SHA-256, `reftable`, nhánh `main`; "no planned release date". Bản `git` 2.56 mình chạy vẫn tạo repo `sha1`, `files`.
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/): chỉ `feat`, `fix` có nghĩa trong đặc tả; type khác theo `@commitlint/config-conventional` (Angular); `BREAKING CHANGE` ứng với MAJOR.
::::

## 5. Làm việc với AI

**Ý chính:** agent viết code nhanh nhưng commit tham: nó stage mọi thứ đã đổi. Bạn giữ quyền quyết định cái gì đi chung một commit.

**Giao cho AI:** soạn message từ `git diff --staged`, đề xuất cách tách một đống thay đổi thành vài commit, giải thích output `git cat-file -p` hay một `git log --graph` rối.

**Tự kiểm trong commit AI tạo:**

- [ ] `git diff --staged --name-only` không có `.env`, file build, log; repo có `.gitignore` cho chúng.
- [ ] Mỗi commit một ý: thay đổi formatter nằm ở commit `style` riêng.
- [ ] Type khớp diff: "refactor" mà đổi hành vi là sai; đổi API công khai thì có `!` hoặc `BREAKING CHANGE:`.
- [ ] Body nói **vì sao**, không kể lại diff.
- [ ] Agent không `--amend` hay `push --force` commit đã push.
- [ ] Commit nào cũng build và pass test (để `git bisect` dùng được).

**Prompt mẫu:**

```text
Đây là output của `git diff --staged`. Đề xuất cách tách thành các commit, mỗi commit một ý.
Với mỗi commit: danh sách hunk, message theo Conventional Commits (type(scope): description),
body 1–2 câu giải thích VÌ SAO. Tách thay đổi format thành commit style riêng.
Nếu thấy file có vẻ là secret hay file build, dừng lại và báo, không commit.
Không chạy lệnh git nào; chỉ đề xuất.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc commit, không luyện gõ lệnh.

### Bài 1: Duyệt commit "chỉ refactor" của agent

Agent báo: "Đã refactor phần tính phí cho gọn, không đổi hành vi." Commit của nó:

```text
refactor(fee): clean up FeeCalculator

 .env                                   |   2 +
 src/main/java/fee/FeeCalculator.java   |  41 ++---
 src/main/java/fee/MemberDiscount.java  | 212 ++++++------
 src/test/java/fee/FeeCalculatorTest.java |  6 +-
```

Trong `FeeCalculator.java` có dòng `- if (subtotal >= 500_000)` thành `+ if (subtotal > 500_000)`. Tìm các vấn đề, nêu cách chứng minh, làm lại commit.

::::deep[Lời giải Bài 1]
1. **`.env` bị commit**: nếu đã push thì coi như lộ, rotate key trước, rồi mới gỡ khỏi lịch sử. Chưa push: `git restore --staged .env`, thêm `.env` vào `.gitignore`.
2. **Đổi hành vi giấu trong "refactor"**: `>=` thành `>` làm giỏ đúng 500.000 mất miễn phí vận chuyển. Chứng minh bằng một test ở biên `subtotal = 500_000`; việc test cũ bị sửa (`FeeCalculatorTest.java | 6 +-`) là dấu hiệu agent chỉnh test cho khớp code mới.
3. **212 dòng ở `MemberDiscount.java`** gần như chắc là format: tách thành commit `style` riêng.

Làm lại: `git reset --soft HEAD~1` (chưa push), rồi `git add -p` thành ba commit: `style: reformat fee package`, `refactor(fee): …` (thật sự không đổi hành vi, test cũ không sửa), và nếu `>` là cố ý thì `fix(fee): …` kèm lý do trong body.
::::

### Bài 2: Chọn message trong ba đề xuất

Diff đổi đường dẫn `GET /hotels/search` thành `GET /hotels` và xoá đường cũ. AI đề xuất: (a) `refactor(api): rename search endpoint`; (b) `feat(api)!: rename /hotels/search to /hotels` kèm footer `BREAKING CHANGE: clients must call GET /api/v1/hotels with query params.`; (c) `chore: update api`. Chọn và loại có lý do.

::::deep[Lời giải Bài 2]
Chọn (b). Client đang gọi đường cũ sẽ nhận 404, nên đây là thay đổi phá tương thích. `!` và footer `BREAKING CHANGE:` giúp semantic-release tăng major và changelog ghi rõ cách chuyển. (a) sai vì `refactor` nghĩa là không đổi hành vi nhìn từ ngoài. (c) không nói gì, và `chore` khiến tool bỏ qua thay đổi này khi tính version.
::::

### Bài 3: Đọc sự cố: key bị lộ

10:02 agent push commit có `.env` chứa key cổng thanh toán lên repo nội bộ; 10:40 bạn phát hiện. Một đồng nghiệp đề xuất "chạy `git filter-repo` xoá file khỏi lịch sử rồi force push là xong". Viết việc cần làm trong 15 phút và việc sửa gốc.

::::deep[Lời giải Bài 3]
**15 phút đầu:** rotate key ở cổng thanh toán (thu hồi key cũ, cấp key mới, cập nhật secret store), xem log truy cập của key cũ từ 10:02, báo người phụ trách bảo mật. Xoá lịch sử **không** thu hồi được key: mọi bản clone, fork, cache CI từ 10:02 vẫn có commit cũ.

**Sau đó:** `git filter-repo` gỡ file khỏi lịch sử, báo mọi người clone lại; việc này là dọn dẹp, không phải biện pháp chặn.

**Sửa gốc:** `.env` vào `.gitignore`, secret lấy từ secret manager thay vì file trong repo, thêm bước quét secret trong pre-commit và CI, và agent không được tự push lên nhánh chung.
::::

## Ghi nhớ

- [ ] Ba vùng của Git và lệnh chuyển giữa chúng: `add`, `commit`, `restore`, `restore --staged`.
- [ ] Commit là snapshot mà repo không phình gấp đôi, vì blob dùng lại theo hash.
- [ ] Branch là file chứa hash, HEAD trỏ tới branch; amend/rebase đổi hash.
- [ ] Chỉ amend commit chưa push; đã push thì thêm commit sửa.
- [ ] Message theo `type(scope): description`; format là `style`.
- [ ] Lỡ push secret: rotate ngay, xoá khỏi lịch sử sau.
- [ ] Đọc `git diff --staged` của agent trước khi để nó commit; tách format, refactor và sửa hành vi.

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
