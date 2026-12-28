---
title: Docker là gì
goal: Hiểu image, container, volume, cổng, và biết container thật ra là gì.
minutes: 35
---

Từ bài nối PostgreSQL tới giờ, ngày nào bạn cũng gõ `docker compose up -d --wait`. Bạn chưa từng cài PostgreSQL lên máy, vậy mà PostgreSQL vẫn chạy và lưu các khoản chi của bạn. Docker đã tải nó về và chạy nó trong một container.

Sắp tới app của bạn cũng chạy như vậy, nên bài này giải thích image, container, volume và cổng.

## Image là gói file, container là một lần chạy của image

Mở dòng lệnh ở thư mục dự án (Ubuntu: thêm `sudo` như trước):

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

Nếu lệnh nào cũng báo `failed to connect to the docker API` hoặc `Cannot connect to the Docker daemon` thì Docker chưa chạy. Hãy mở Docker Desktop.

Cột `IMAGE` ghi `postgres:19`. Image là một gói file chỉ để đọc, có sẵn chương trình PostgreSQL và mọi thứ nó cần. Lần đầu bạn gõ lệnh, Docker tải gói này từ Docker Hub, một registry, tức là kho lưu image trên mạng. Vì mọi thứ nằm trong gói nên nó chạy như nhau ở mọi máy có Docker.

Một lần chạy của image gọi là container, ở đây tên là `expenses-db-1`. Image so với container giống class so với object: từ một image tạo được nhiều container. Thử tạo một container để in số phiên bản, `--rm` nghĩa là chạy xong thì xoá:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

## Container là một tiến trình Linux được cô lập

Tiến trình (process) là một chương trình đang chạy. `exec` chạy thêm một lệnh trong container, ở đây là lệnh `ps` để liệt kê tiến trình:

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

Danh sách trên đã rút gọn, nhưng bản đầy đủ cũng chỉ có PostgreSQL và lệnh `ps` vừa gõ. Giờ xem từ bên ngoài container:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

Cột `PID` là số hiệu của tiến trình. Cùng một tiến trình PostgreSQL, bên trong container có số 1, bên ngoài có số 8973. Container thật ra là tiến trình bình thường của Linux, bên trong không có máy ảo nào.

Nhân Linux (kernel, phần lõi của hệ điều hành) cô lập tiến trình bằng hai cơ chế. Namespace làm cho tiến trình chỉ thấy file, mạng và danh sách tiến trình của riêng container. Cgroup giới hạn mức CPU và bộ nhớ tối đa mà container được dùng. Bật container chỉ là mở một tiến trình nên rất nhanh.

Windows và macOS không có nhân Linux. Docker Desktop vì thế chạy ngầm một máy ảo Linux, tức là một máy tính giả lập bằng phần mềm, có nhân riêng. Mọi container chạy trong máy ảo đó. Gõ `docker compose exec db uname -s` để hỏi tên nhân, máy nào cũng trả lời `Linux`.

## Volume giữ dữ liệu khi xoá container

Mọi container chạy từ `postgres:19` đọc chung một image. Khi ghi file, mỗi container ghi vào một lớp (layer) riêng, nên không làm hỏng file của nhau. Đoạn Java sau mô phỏng điều đó, mỗi "Hộp" là một container:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    static class Container {
        final Map<String, String> image;
        final Map<String, String> ownLayer = new HashMap<>();

        Container(Map<String, String> image) {
            this.image = image;
        }

        void write(String file, String text) {
            ownLayer.put(file, text);
        }

        String read(String file) {
            return ownLayer.containsKey(file) ? ownLayer.get(file) : image.get(file);
        }
    }

    public static void main(String[] args) {
        Map<String, String> image = Map.of("/version", "PostgreSQL 19");
        Container first = new Container(image);
        first.write("/tmp/note", "xin chào");
        Container second = new Container(image);
        IO.println("Hộp 1: " + first.read("/version") + ", " + first.read("/tmp/note"));
        IO.println("Hộp 2: " + second.read("/version") + ", " + second.read("/tmp/note"));
    }
}
```

```output
Hộp 1: PostgreSQL 19, xin chào
Hộp 2: PostgreSQL 19, null
```

Khi xoá container, Docker xoá luôn lớp riêng đó. Nếu các khoản chi được ghi vào lớp này thì chúng đã mất từ lần `docker compose down` đầu tiên. Chúng vẫn còn vì `compose.yaml` gắn vào container một volume tên `db-data`. Volume là thư mục do Docker quản lý, nằm ngoài container:

```mermaid
flowchart LR
    R["Registry"] -->|"tải về"| I["Image postgres:19"]
    I -->|"chạy"| C["Container db"]
    A["App ở localhost"] -->|"cổng 5432"| C
    C -->|"ghi dữ liệu"| V["Volume db-data"]
```

Cẩn thận với tuỳ chọn `-v`: `docker compose down` xoá container và giữ volume, còn `docker compose down -v` xoá luôn volume. Dữ liệu mất hẳn, Docker không hỏi lại.

## Mục ports mở cổng từ máy bạn vào container

Cổng (port) là con số cho biết kết nối đến máy được giao cho chương trình nào. App của bạn chạy ngoài container mà vẫn kết nối được với database là nhờ mục `ports` trong `compose.yaml`. Ở bảng đầu bài, nó hiện thành `127.0.0.1:5432->5432/tcp`, nghĩa là kết nối tới cổng 5432 trên máy bạn được chuyển vào cổng 5432 của container.

Phần `127.0.0.1` nghĩa là chỉ nhận kết nối từ chính máy này. Nếu viết gọn thành `"5432:5432"` thì cổng mở ở mọi địa chỉ mạng của máy, và máy khác cùng Wi-Fi có thể kết nối tới. Trên server Linux còn nguy hiểm hơn: Docker tự thêm luật mạng của nó, nên tường lửa `ufw` không chặn được cổng này.

## Tự làm

Xoá container để kiểm tra dữ liệu nào mất, dữ liệu nào còn.

1. Ghi một file vào trong container, rồi đọc lại:

```bash
docker compose exec db sh -c "echo xin chao > /tmp/ghi-chu.txt"
docker compose exec db cat /tmp/ghi-chu.txt
```

2. Xoá container rồi tạo cái mới. Đừng thêm `-v`:

```bash
docker compose down
docker compose up -d --wait
```

3. Đọc lại file bằng lệnh `cat` ở bước 1. Bạn đã đúng khi nó không còn:

```text
cat: /tmp/ghi-chu.txt: No such file or directory
```

4. Bật app và xem danh sách khoản chi. Chúng vẫn còn, vì nằm trong volume. Gõ `docker volume ls` để thấy tên nó, có đuôi `_db-data`.

## Tự kiểm tra

::::deep[Bật hai container từ `postgres:19`. Máy có phải giữ hai bản image không?]
Không. Hai container cùng đọc một image. Mỗi container chỉ có thêm lớp ghi riêng.
::::

::::deep[Tiến trình chính trong container kết thúc thì container ra sao?]
Container dừng theo, vì nó chính là tiến trình đó. App Java trong container bị lỗi rồi thoát thì container cũng thoát.
::::

::::deep[Container `db` đang chạy nhưng `compose.yaml` không có mục `ports`. App trên máy bạn nối được không?]
Không nối được qua `localhost`. PostgreSQL vẫn nghe ở cổng 5432, nhưng là trong mạng riêng của container. Phải có `ports` thì kết nối từ máy bạn mới được chuyển vào container.
::::

## Khi phỏng vấn hỏi

:::interview[Container khác máy ảo ở điểm nào?]{level=junior}
**Container là một tiến trình được cô lập và giới hạn tài nguyên, dùng chung nhân với máy đang chạy nó. Máy ảo có cả một hệ điều hành với nhân riêng.**

Vì vậy container nhẹ và bật nhanh, còn máy ảo cô lập chặt hơn. Trên Windows và macOS, Docker chạy container Linux bên trong một máy ảo Linux.
:::
