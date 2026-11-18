---
title: "Git: remote, clone, tag phiên bản và thói quen push hằng ngày"
description: "Làm việc với remote và GitHub, clone repo sang máy mới, thói quen commit và push để Git thật sự là bản backup, Semantic Versioning và đánh dấu release bằng tag."
date: 2026-11-17
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [git-remote, git-clone, gitignore, semantic-versioning, git-tag]
---

> Cụm bài **Git**: [1. Commit và object model](/posts/git) · **2. Remote, tag và backup** · [3. Branching, merge, rebase và PR](/posts/git-branching-merge-rebase)

[Phần 1](/posts/git) nói về những gì xảy ra trên máy của bạn: ba vùng của Git, object model và cách viết commit. Phần này đưa repo ra khỏi máy: gắn remote và push lên GitHub, clone sang một máy khác, biến việc commit và push thành thói quen hằng ngày (và biết chính xác phần nào **chưa** được backup), rồi đánh số phiên bản theo Semantic Versioning và đánh dấu release bằng tag.

Nên đọc phần 1 trước, nhất là mục commit convention, vì cách đánh số phiên bản ở cuối bài dựa trên nó.

## 1. GitHub và remote

Repo chỉ nằm trên máy bạn thì máy hỏng là mất code, và không chia sẻ được cho ai. Ta cần một nơi lưu trữ an toàn ở xa: **remote**. **GitHub** là nền tảng lưu trữ và chia sẻ Git repo (cùng loại: GitLab, Bitbucket, Gitea). Lưu ý: Git là công cụ, GitHub là dịch vụ — hai thứ khác nhau.

```bash
# 1. Tạo repo trống trên GitHub (qua web hoặc: gh repo create booking-service --private)
# 2. Gắn remote
git remote add origin git@github.com:<user>/booking-service.git
git remote -v
# 3. Đẩy branch lên, -u để lần sau chỉ cần "git push"
git push -u origin main
# Lấy thay đổi của người khác
git fetch origin            # chỉ tải về, không đụng code của bạn
git pull --rebase origin main
```

:::pitfall[Nhánh mặc định có thể là `main`, không phải `master`]{level=junior}
Slide dùng `git push origin master`. Từ khoảng 2020, GitHub và nhiều tổ chức đặt nhánh mặc định là `main`; hãy kiểm tra repo của bạn dùng tên nào.
:::

`git pull` = `git fetch` + `git merge` (hoặc `rebase` nếu cấu hình `pull.rebase=true`). Senior hay `fetch` trước để xem có gì mới rồi mới quyết định tích hợp thế nào.

### Clone: đưa repo sang một máy mới

Slide GitHub có hai hình: máy thứ nhất push lịch sử commit lên GitHub, rồi một laptop **khác** tải về đúng lịch sử đó. Lệnh cho bước thứ hai là `git clone`:

```bash
git clone git@github.com:<user>/booking-service.git           # tạo thư mục booking-service
git clone git@github.com:<user>/booking-service.git my-dir    # đặt tên thư mục khác
git clone -b develop git@github.com:<user>/booking-service.git # checkout sẵn nhánh develop
```

`git clone` làm một lúc nhiều việc: tạo thư mục, `git init`, thêm remote tên `origin` trỏ tới URL, tải **toàn bộ** object và lịch sử, tạo các remote-tracking branch (`origin/main`, `origin/develop`...), rồi tạo nhánh local `main` theo dõi `origin/main` và checkout nó. Các nhánh khác chưa có bản local, nhưng `git switch develop` sẽ tự tạo nhánh local theo dõi `origin/develop`.

| Lệnh | Dùng khi | Làm gì |
| --- | --- | --- |
| `git clone <url>` | Máy **chưa có** repo | Tạo repo mới, một lần duy nhất |
| `git fetch` | Đã có repo | Tải commit mới, chỉ cập nhật `origin/*` |
| `git pull` | Đã có repo | `fetch` + tích hợp vào nhánh hiện tại |

Nói cách khác: clone một lần, sau đó chỉ fetch/pull. Clone lại mỗi lần muốn cập nhật là phí thời gian và mất các nhánh, stash chưa push trên bản cũ.

:::tradeoff[Full clone vs shallow clone (`--depth 1`) trong CI]{level=mid}
`git clone --depth 1 <url>` chỉ tải commit mới nhất, không kèm lịch sử, nên nhanh và nhẹ hơn nhiều với repo lâu năm. Hợp với job CI chỉ cần build và test code hiện tại (GitHub Actions `actions/checkout` mặc định `fetch-depth: 1`).

Cái giá: lịch sử bị cắt nên `git log`, `git blame`, `git bisect` không đầy đủ, `git describe` không tìm thấy tag ("No names found"), và tool tính version từ commit (semantic-release, đo coverage theo diff, SonarQube) có thể sai. Job nào cần lịch sử thì clone đủ (`fetch-depth: 0`) hoặc bổ sung sau bằng `git fetch --unshallow`. Một lựa chọn trung gian cho repo rất lớn là `git clone --filter=blob:none`: có đủ lịch sử commit nhưng nội dung file chỉ tải khi cần.
:::

## 2. Thói quen hằng ngày: commit, push và Git như một bản backup

Một lời khuyên rất thực tế cho người mới học: **làm xong mỗi bài (hay mỗi phần việc) thì commit rồi push lên GitHub/GitLab ngay**. Thói quen này mang lại hai thứ cùng lúc:

1. **Luyện tay.** `git add`, `git commit`, `git push` lặp lại mỗi ngày sẽ thành phản xạ. Đi thực tập hay đi làm, Git là công cụ người ta mặc định bạn đã biết.
2. **Một bản sao nằm ngoài máy.** Laptop hỏng, bị mất, ổ cứng chết: chỉ cần `git clone` trên máy khác là làm tiếp, không phải viết lại từ đầu.

### Cài đặt một lần cho máy mới

```bash
git config --global user.name  "Nguyen Van A"
git config --global user.email "a@example.com"       # trùng email tài khoản GitHub để commit được gắn đúng người
git config --global init.defaultBranch main
git config --global pull.rebase true                 # pull = fetch + rebase cho nhánh cá nhân
git config --global core.excludesFile ~/.gitignore_global   # file rác của OS/IDE, không phải của dự án

ssh-keygen -t ed25519 -C "a@example.com"             # tạo SSH key, dán ~/.ssh/id_ed25519.pub vào GitHub
ssh -T git@github.com                                # kiểm tra kết nối
```

`.gitignore` của dự án chứa những thứ *dự án* sinh ra (`target/`, `build/`, `.env`). Còn `.DS_Store`, `.idea/`, `*.iml` là chuyện của máy bạn, nên để trong gitignore toàn cục, khỏi phải lặp lại ở mọi repo.

:::pitfall[Thêm file vào .gitignore không làm Git ngừng theo dõi file đã commit]{level=junior}
`.gitignore` chỉ có tác dụng với file **chưa được theo dõi**. Nếu `application-local.yml` đã từng được commit, thêm nó vào `.gitignore` không thay đổi gì: Git vẫn theo dõi và vẫn báo khi file đổi. Phải gỡ khỏi index bằng `git rm --cached application-local.yml` (file trên đĩa vẫn còn) rồi commit. Nếu file đó chứa mật khẩu thì mật khẩu vẫn nằm trong lịch sử: coi như đã lộ và đổi mật khẩu.
:::

### Git là backup, nhưng chỉ cho những gì đã commit và đã push

Câu "đẩy lên Git là có backup" chỉ đúng một phần. Những thứ sau **không** nằm trên remote:

| Thứ | Vì sao không được backup | Cách xử lý |
| --- | --- | --- |
| Thay đổi chưa commit, file chưa `git add` | Chỉ nằm trong working directory | Commit sớm, kể cả commit "wip" trên nhánh của mình |
| Commit chưa push | Chỉ nằm trong repo trên máy | `git status -sb` hiện `[ahead 2]`; push cuối mỗi buổi |
| Nhánh local chưa từng push | `git push` không tự đẩy nhánh chưa có upstream | `git push -u origin <nhánh>` ngay khi tạo nhánh |
| `git stash` | Stash chỉ tồn tại trên máy | Đừng dùng stash làm chỗ cất đồ lâu dài; commit lên một nhánh |
| File bị ignore (`.env`, DB local, dữ liệu test lớn) | Cố ý không đưa vào Git | Secret để trong password manager hoặc secret manager; dữ liệu thì có script sinh lại |

```bash
git status -sb                       # ## main...origin/main [ahead 2]  -> còn 2 commit chưa push
git log --oneline origin/main..main  # liệt kê đúng các commit chưa có trên remote
git branch -vv                       # nhánh nào theo dõi remote nào, nhánh nào chưa có upstream
```

Góc nhìn senior: với code của công ty, "đã push lên GitHub" chưa phải là chính sách backup. Remote cũng có thể mất: xoá nhầm repo, tài khoản bị khoá, ai đó force push đè lịch sử. Các tổ chức thường bật branch protection để cấm force push vào nhánh chính, và mirror định kỳ sang một nơi khác:

```bash
git clone --mirror git@github.com:acme/booking-service.git   # bản sao đầy đủ mọi ref
git -C booking-service.git remote update --prune             # chạy định kỳ (cron) để cập nhật
git bundle create booking-2026-11-17.bundle --all            # đóng gói cả repo thành một file
git clone booking-2026-11-17.bundle restored                 # khôi phục từ file bundle
```

:::til[git bundle đóng gói cả repo, kể cả lịch sử, thành một file]{level=mid}
`git bundle create repo.bundle --all` gói mọi branch, tag và toàn bộ lịch sử vào **một file**. File đó dùng được như một remote (`git clone repo.bundle`, `git fetch repo.bundle`), nên tiện để backup sang ổ ngoài, chuyển repo qua một mạng không vào được GitHub, hoặc lưu trữ dự án đã kết thúc.
:::

Hai lưu ý nữa cho thói quen push hằng ngày:

- **Đừng commit file lớn và file sinh ra** (`.jar`, `target/`, video, dump database). Git giữ mọi phiên bản của mọi file mãi mãi, nên repo phình lên và ai clone cũng phải tải hết. File nhị phân lớn thật sự cần quản lý phiên bản thì dùng Git LFS.
- **Commit "wip" trên nhánh của mình là bình thường.** Mục tiêu là không mất việc; trước khi mở Pull Request thì dọn lại bằng interactive rebase (xem [phần 3](/posts/git-branching-merge-rebase)).

## 3. Số phiên bản (Semantic Versioning) và tag

Slide về version control có một hình dòng thời gian phát hành: vài bản `0.9.x` beta trong lúc phát triển, rồi `1.0.0`, các bản vá `1.0.1`…`1.0.3`, `1.1`, `1.2.x`, rồi nhảy lên `2.0.0`. Cách đọc những con số đó là **Semantic Versioning (SemVer)**, dạng `MAJOR.MINOR.PATCH`:

| Phần | Tăng khi | Ví dụ |
| --- | --- | --- |
| `MAJOR` | Có thay đổi **phá vỡ tương thích** (đổi/xoá API, đổi format dữ liệu) | `1.4.2` → `2.0.0` |
| `MINOR` | Thêm tính năng mới mà **vẫn tương thích ngược** | `1.4.2` → `1.5.0` |
| `PATCH` | Chỉ sửa bug, không đổi API | `1.4.2` → `1.4.3` |

- Tăng phần lớn hơn thì reset các phần nhỏ hơn về 0 (`1.4.2` → `2.0.0`, không phải `2.4.2`).
- `0.y.z` nghĩa là **chưa ổn định**: API có thể đổi bất cứ lúc nào, nên bản `0.9` "beta" trên slide chưa hứa hẹn gì. `1.0.0` là lời cam kết API công khai đầu tiên.
- Hậu tố pre-release như `2.0.0-rc.1`, `1.0.0-beta.2` xếp **trước** bản chính thức tương ứng.

Liên hệ với Conventional Commits ở [phần 1](/posts/git): `fix` → tăng PATCH, `feat` → tăng MINOR, `!` hoặc `BREAKING CHANGE:` → tăng MAJOR. Tool như semantic-release đọc lịch sử commit rồi tự quyết định số tiếp theo.

Trong Git, một bản phát hành được đánh dấu bằng **tag**: một con trỏ cố định vào một commit, khác branch ở chỗ nó không tự di chuyển khi có commit mới.

```bash
git tag -a v1.2.0 -m "Release 1.2.0: hotel search by price"   # annotated tag
git tag                                  # liệt kê tag
git show v1.2.0                          # người tạo, ngày, message, commit được tag
git push origin v1.2.0                   # đẩy riêng một tag
git push --follow-tags                   # đẩy commit kèm các annotated tag trỏ vào chúng
git checkout v1.2.0                      # xem code đúng bản đã phát hành (detached HEAD)
git describe                             # v1.2.0-3-g8a6504e: bản đang đứng cách tag gần nhất 3 commit
```

:::tradeoff[Annotated tag vs lightweight tag]{level=mid}
Git có hai loại tag:

- **Lightweight** (`git tag v1.2.0`): chỉ là một ref trỏ thẳng vào commit, giống một branch không bao giờ di chuyển. Không có người tạo, ngày hay message.
- **Annotated** (`git tag -a v1.2.0 -m "..."`): là một object `tag` riêng trong Git, có người tạo, thời điểm, message và có thể ký (`-s`) để chứng minh ai phát hành.

Bản phát hành nên dùng annotated: `git describe` và `git push --follow-tags` mặc định chỉ để ý annotated tag. Lightweight hợp để đánh dấu tạm cho riêng mình.
:::

:::pitfall[`git push` không đẩy tag lên remote]{level=junior}
Tạo tag xong rồi `git push` thì trên GitHub vẫn không có tag: lệnh push mặc định chỉ đẩy branch. Phải đẩy tag rõ ràng bằng `git push origin v1.2.0`, hoặc `git push --follow-tags` (chỉ đẩy annotated tag, lightweight bị bỏ qua). `git push --tags` đẩy **mọi** tag local, kể cả tag nháp bạn không định công bố. Ngoài ra, tag đã công bố thì đừng xoá rồi tạo lại trỏ sang commit khác: máy nào đã fetch tag cũ sẽ không tự cập nhật, và cùng một "v1.2.0" sẽ trỏ tới hai commit khác nhau. Phát hành lỗi thì ra bản `v1.2.1`.
:::

## Bài tập

### Bài 1 — Repo học tập với thói quen "học xong là push"

**Đề (diễn đạt lại):** Tạo một repo trên GitHub (hoặc GitLab) cho code của khoá học. Học xong mỗi bài thì commit code của bài đó và push lên remote. Mục đích kép: luyện lệnh Git hằng ngày và luôn có bản sao code nằm ngoài máy.

**Lời giải:**

```bash
mkdir java-core-notes && cd java-core-notes
git init
cat > .gitignore <<'EOF'
target/
out/
*.class
.env
EOF
echo "# Java Core - code theo từng bài" > README.md
git add .gitignore README.md
git commit -m "chore: init repository"
gh repo create java-core-notes --private --source=. --remote=origin --push

# --- Sau mỗi bài học ---
mkdir -p lesson15-hello-world   # viết HelloWorld.java vào đây
git add lesson15-hello-world
git commit -m "feat(lesson15): print hello world and compile with javac"
git push

# --- Cuối ngày: kiểm tra không còn gì chỉ nằm trên máy ---
git status -sb                        # không có [ahead N], không có file lạ
git log --oneline origin/main..main   # rỗng nghĩa là đã push hết

# --- Diễn tập "mất laptop": clone sang thư mục khác và chạy thử ---
git clone git@github.com:<user>/java-core-notes.git /tmp/restore-test
java /tmp/restore-test/lesson15-hello-world/HelloWorld.java
```

Giải thích: `.gitignore` có từ commit đầu nên file `.class` và `.env` không lọt lên. Mỗi bài một commit với message theo Conventional Commits (`feat(lesson15): ...`), nhìn `git log --oneline` là thấy tiến độ học. Bước diễn tập khôi phục quan trọng hơn ta nghĩ: một bản backup chưa từng được khôi phục thử thì chưa chắc đã dùng được.

Senior sẽ làm thêm: một alias để kiểm tra trước khi tắt máy, `git config --global alias.unpushed "log --branches --not --remotes --oneline"`, liệt kê commit chưa push trên **mọi** nhánh chứ không chỉ nhánh hiện tại; một pre-commit hook quét secret (gitleaks) để không bao giờ push nhầm `.env`; và `git push --all origin` nếu repo có nhiều nhánh bài tập.

## Câu hỏi phỏng vấn

### Junior

:::interview[git fetch và git pull khác nhau thế nào?]{level=junior}
`fetch` chỉ tải commit mới từ remote về và cập nhật các remote-tracking branch (`origin/main`), không đụng vào branch và file của bạn. `pull` = `fetch` + tích hợp (merge, hoặc rebase nếu dùng `--rebase`) vào branch hiện tại.
:::

:::interview[`.gitignore` đã có dòng `.env` nhưng Git vẫn báo file `.env` thay đổi. Vì sao, sửa thế nào?]{level=junior}
`.gitignore` chỉ áp dụng cho file chưa được theo dõi. File `.env` đã từng được commit nên Git vẫn theo dõi nó. Gỡ khỏi index bằng `git rm --cached .env` rồi commit; file trên đĩa vẫn còn. Nếu `.env` chứa secret thì secret đã nằm trong lịch sử, phải đổi (rotate) ngay.
:::

:::interview[`git clone` khác `git pull` thế nào?]{level=junior}
`clone` dùng một lần khi máy chưa có repo: tạo thư mục, thêm remote `origin`, tải toàn bộ lịch sử và checkout nhánh mặc định. `pull` dùng khi đã có repo, để lấy commit mới của remote (`fetch`) và tích hợp vào nhánh đang đứng.
:::

:::interview[Đọc số phiên bản `2.3.1` thế nào theo Semantic Versioning?]{level=junior}
`MAJOR.MINOR.PATCH`: 2 là major (tăng khi phá vỡ tương thích), 3 là minor (thêm tính năng vẫn tương thích ngược), 1 là patch (chỉ sửa bug). Lên `2.4.0` là có tính năng mới an toàn để nâng cấp; lên `3.0.0` thì phải đọc changelog vì có breaking change. Bản `0.x` được coi là chưa ổn định.
:::

### Mid

:::interview[Push code lên GitHub mỗi ngày đã đủ làm backup chưa?]{level=mid}
Chỉ đủ cho những gì đã commit và đã push. Thay đổi chưa commit, commit chưa push, nhánh local chưa có upstream, stash và file bị ignore đều chỉ nằm trên máy (`git status -sb`, `git log --branches --not --remotes` cho biết còn gì chưa đẩy). Với code của tổ chức, remote cũng có thể mất (xoá nhầm repo, force push đè lịch sử), nên cần branch protection, mirror định kỳ hoặc `git bundle` sang nơi khác, và thỉnh thoảng thử khôi phục thật.
:::

:::interview[Annotated tag và lightweight tag khác nhau ra sao, release nên dùng loại nào?]{level=mid}
Lightweight tag chỉ là một ref trỏ vào commit. Annotated tag là một object riêng, có người tạo, ngày, message và có thể ký GPG. Release nên dùng annotated: có thông tin truy vết, `git describe` và `git push --follow-tags` mặc định chỉ dùng annotated tag. Nhớ rằng `git push` thường không đẩy tag, và đừng dời một tag đã công bố sang commit khác, hãy ra bản patch mới.
:::

### Senior

:::interview[Bạn sẽ tự động hoá việc phát hành version từ lịch sử commit thế nào, và chỗ nào dễ sai?]{level=senior}
Ép commit theo Conventional Commits (commitlint trong CI), rồi trên nhánh chính cho semantic-release hoặc release-please đọc commit từ tag gần nhất để tính version tiếp theo theo SemVer, sinh changelog, tạo annotated tag và build artifact đúng từ commit đó. Dễ sai ở: job CI dùng shallow clone nên không thấy tag cũ (cần `fetch-depth: 0`); squash merge làm mất type của từng commit nếu tiêu đề PR không theo convention; ai đó xoá rồi tạo lại tag làm cùng một version trỏ tới hai commit (bật protected tags, tag là bất biến); và breaking change không được đánh dấu `!` nên chỉ tăng minor.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| remote | /rɪˈmoʊt/ | repo ở xa (GitHub, GitLab) | "I push to the remote at the end of every session, so nothing lives only on my laptop." |
| upstream branch | /ˈʌp.striːm bræntʃ/ | nhánh trên remote mà nhánh local theo dõi | "`git push -u` sets the upstream branch, so later a plain `git push` is enough." |
| untrack | /ʌnˈtræk/ | ngừng theo dõi file | "I had to untrack the config file with `git rm --cached`." |
| backup | /ˈbæk.ʌp/ | bản sao dự phòng | "A backup you've never restored is just a hope." |
| clone | /kloʊn/ | sao chép cả repo về máy | "On a new laptop I just clone the repo and keep working." |
| shallow clone | /ˈʃæl.oʊ kloʊn/ | clone chỉ lấy commit gần nhất | "Our CI uses a shallow clone, except for the release job, which needs the full history." |
| tag | /tæɡ/ | nhãn cố định trỏ vào một commit | "Every release is an annotated tag, so we can check out exactly what shipped." |
| semantic versioning | /sɪˈmæn.tɪk ˈvɜː.ʒən.ɪŋ/ | đánh số phiên bản MAJOR.MINOR.PATCH | "Under semantic versioning, a breaking change bumps the major version." |
| backward compatible | /ˈbæk.wərd kəmˈpæt.ə.bəl/ | tương thích ngược | "A minor release must stay backward compatible." |

---

*Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình.*
