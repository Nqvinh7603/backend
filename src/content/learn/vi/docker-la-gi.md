---
title: Docker là gì
goal: Hiểu image, container, volume, cổng, và biết container thật ra là gì.
minutes: 35
---

Từ bài nối PostgreSQL tới giờ, ngày nào bạn cũng gõ `docker compose up -d --wait`. Máy bạn chưa từng cài PostgreSQL, vậy mà có một cái đang chạy và giữ hết khoản chi của bạn. Nó ở đâu ra, và nó đang nằm ở đâu?

Sắp tới app của bạn cũng chạy theo cách đó, nên nhìn cho rõ trước đã.

## Lấy về từ một cái kho

Mở dòng lệnh ở thư mục dự án (Ubuntu: thêm `sudo` như trước):

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

Lệnh nào cũng báo `failed to connect to the docker API` hoặc `Cannot connect to the Docker daemon` thì mở Docker Desktop lên trước đã.

Cột `IMAGE` ghi `postgres:19`. Image là một gói file chỉ để đọc, có sẵn chương trình PostgreSQL và mọi thứ nó cần. Lần đầu bạn gõ lệnh, Docker tải gói này từ Docker Hub, một kho image trên mạng (registry). Vì mọi thứ nằm trong gói nên nó chạy như nhau ở mọi máy có Docker.

Một lần chạy của image gọi là container, ở đây tên là `expenses-db-1`. Image so với container giống class so với object: từ một image tạo được nhiều container. Tạo thêm một cái dùng xong bỏ thử xem, `--rm` là chạy xong thì xoá:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

## Nhìn từ trong, rồi nhìn từ ngoài

`exec` chạy thêm một lệnh trong container đang chạy. Hỏi nó có những tiến trình nào:

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

Chỉ có PostgreSQL và lệnh `ps` bạn vừa gõ. Trông như một chiếc máy riêng chẳng cài gì khác. Giờ đứng ở ngoài mà hỏi về chính nó:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

Nhìn cột `PID`, số của tiến trình. Bên trong nó tưởng mình là số 1, bên ngoài nó là 8973, nằm lẫn với bao nhiêu tiến trình khác. Container là một tiến trình bình thường của Linux. Chẳng có chiếc máy nào ở trong.

Cái vẻ "máy riêng" là do nhân Linux (kernel, phần lõi của hệ điều hành) dựng lên. Nó cho tiến trình này chỉ thấy file, mạng và danh sách tiến trình của riêng mình, cơ chế đó tên là namespace. Nó cũng đặt được mức CPU và bộ nhớ tối đa, bằng cgroup. Vì chỉ là mở một tiến trình nên container bật rất nhanh.

Windows và macOS không có nhân Linux. Docker Desktop vì thế chạy ngầm một máy ảo Linux, tức là một chiếc máy giả lập có nhân riêng, và mọi container nằm trong đó. Gõ `docker compose exec db uname -s` để hỏi tên nhân, máy nào cũng trả lời `Linux`.

## Xoá container thì mất gì

Mọi container chạy từ `postgres:19` đọc chung một image. Ghi thì mỗi cái ghi vào một lớp riêng của mình, nên không phá nhau:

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

Xoá container là xoá luôn lớp riêng đó. Khoản chi của bạn mà ghi vào đấy thì đã mất từ lần `docker compose down` đầu tiên. Chúng còn là nhờ `compose.yaml` gắn vào container một volume tên `db-data`, một thư mục do Docker quản lý, nằm ngoài container:

```mermaid
flowchart LR
    R["Registry"] -->|"tải về"| I["Image postgres:19"]
    I -->|"chạy"| C["Container db"]
    A["App ở localhost"] -->|"cổng 5432"| C
    C -->|"ghi dữ liệu"| V["Volume db-data"]
```

Cẩn thận với một chữ: `docker compose down` xoá container và giữ volume, còn `docker compose down -v` xoá luôn volume. Dữ liệu mất hẳn, Docker không hỏi lại.

## Cánh cửa 5432

App của bạn chạy ngoài container mà vẫn gọi được database, nhờ dòng `127.0.0.1:5432->5432/tcp` ở bảng đầu bài. Ai gõ cửa cổng 5432 trên máy bạn thì được dẫn vào cổng 5432 của container.

Phần `127.0.0.1` nghĩa là chỉ nhận người gọi từ chính máy này. Viết `"5432:5432"` cho gọn thì cổng mở ở mọi địa chỉ mạng của máy, ai cùng Wi-Fi cũng có thể gõ cửa. Trên server Linux còn nguy hiểm hơn: Docker tự thêm luật mạng của nó, nên tường lửa `ufw` không chặn được cổng này.

## Tự làm

Xoá container để thấy cái gì mất, cái gì còn.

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
Không nối được qua `localhost`. PostgreSQL vẫn nghe ở cổng 5432, nhưng là trong mạng riêng của container. `ports` mới mở lối từ máy bạn vào.
::::

## Khi phỏng vấn hỏi

:::interview[Container khác máy ảo ở điểm nào?]{level=junior}
**Container là một tiến trình được tách tầm nhìn và giới hạn tài nguyên, dùng chung nhân với máy chủ. Máy ảo có cả một hệ điều hành với nhân riêng.**

Vì vậy container nhẹ và bật nhanh, còn máy ảo tách biệt chắc hơn. Trên Windows và macOS, Docker chạy container Linux bên trong một máy ảo Linux.
:::
