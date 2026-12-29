import type { Notebook } from "../types";

// Sổ tay DevOps (id giữ `docker-devops`, mã gói NB_DOCKER_DEVOPS): Docker, Compose, CI/CD, Linux, Kubernetes, AWS, mạng,
// database, giám sát, Terraform; từ 13/12/2026 thêm Jenkins, GitLab CI / GitHub Actions, Helm, Argo CD, observability, SRE,
// DevSecOps (chủ dự án: "mỏng với người làm DevOps"). Giá không đổi. Thứ tự học trước học sau. Ví dụ đóng gói service Spring Boot + PostgreSQL. Luật độ dài ở types.ts.
export const dockerDevops: Notebook = {
  id: "docker-devops",
  title: { vi: "DevOps", en: "DevOps" },
  summary: {
    vi: "Docker, Linux, Kubernetes, AWS, Terraform; CI/CD với Jenkins, GitLab CI, GitHub Actions; Helm, GitOps Argo CD; observability, SRE, DevSecOps.",
    en: "Docker, Linux, Kubernetes, AWS, Terraform; CI/CD with Jenkins, GitLab CI, GitHub Actions; Helm, GitOps with Argo CD; observability, SRE, DevSecOps.",
  },
  priceVnd: 29_000,
  pages: [
    {
      id: "images-containers",
      title: { vi: "Docker image và container", en: "Docker images and containers" },
      topics: ["devops"],
      picture: "devops",
      blocks: [
        {
          id: "image-vs-container",
          title: { vi: "Image và container khác nhau thế nào", en: "Image vs container" },
          key: {
            vi: "Image là gói file chỉ đọc; container là tiến trình chạy từ image đó.",
            en: "An image is a read-only package of files; a container is a process running from it.",
          },
          hook: {
            vi: "`docker ps -a` liệt kê cả container đã dừng, `docker images` liệt kê image.",
            en: "`docker images` lists images; `docker ps -a` lists containers, stopped ones included.",
          },
          points: [
            {
              vi: "Container dùng chung kernel với host, máy ảo có kernel riêng.",
              en: "Containers share the host kernel; a VM runs its own.",
            },
            {
              vi: "File ghi trong container sẽ mất khi container bị xoá.",
              en: "Files written inside a container are lost when it is removed.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "Dockerfile",
              children: [
                {
                  label: "image shop:1.0",
                  note: { vi: "tạo bằng `docker build`, chỉ đọc", en: "made by `docker build`, read-only" },
                  children: [
                    { label: "registry", note: { vi: "`docker push` để máy khác tải về", en: "`docker push` so other machines can pull it" } },
                    { label: "container web-1", note: { vi: "`docker run`, có lớp ghi riêng", en: "`docker run`, with its own writable layer" } },
                    { label: "container web-2", note: { vi: "đã dừng, lớp ghi vẫn còn", en: "stopped, writable layer still there" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "layers-cache",
          title: { vi: "Layer và build cache", en: "Layers and the build cache" },
          key: {
            vi: "RUN, COPY, ADD tạo layer; một layer đổi thì mọi layer sau build lại.",
            en: "RUN, COPY and ADD create layers; when one changes, every layer after it is rebuilt.",
          },
          hook: {
            vi: "Lỗi hay gặp: `COPY . .` đặt trước bước tải dependency, sửa code là tải lại.",
            en: "Common mistake: `COPY . .` before fetching dependencies, so every code edit downloads them again.",
          },
          points: [
            {
              vi: "Đặt lệnh ít thay đổi lên trước, lệnh hay đổi xuống sau.",
              en: "Put instructions that rarely change first and frequently changing ones last.",
            },
            {
              vi: "Thêm `target/` và `.git` vào `.dockerignore` để build context nhỏ.",
              en: "List `target/` and `.git` in `.dockerignore` to keep the build context small.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "`COPY pom.xml .` lấy từ cache", en: "`COPY pom.xml .` from cache" },
              { vi: "`RUN mvn dependency:go-offline` lấy từ cache", en: "`RUN mvn dependency:go-offline` from cache" },
              { vi: "`COPY src ./src` có file vừa sửa, build lại", en: "`COPY src ./src` has an edited file, rebuilt" },
              { vi: "`RUN mvn package` build lại theo", en: "`RUN mvn package` rebuilt as well" },
            ],
          },
        },
        {
          id: "multi-stage",
          title: { vi: "Multi-stage build cho ứng dụng Java", en: "Multi-stage build for a Java app" },
          key: {
            vi: "Multi-stage build biên dịch bằng image JDK, rồi chỉ copy jar sang image JRE.",
            en: "A multi-stage build compiles in a JDK image, then copies only the jar into a JRE image.",
          },
          points: [
            {
              vi: "Image cuối nhỏ hơn và có ít lỗ hổng hơn.",
              en: "The final image is smaller and has fewer vulnerabilities.",
            },
            {
              vi: "Thêm lệnh `USER` để app không chạy bằng root.",
              en: "Add a `USER` instruction so the app doesn't run as root.",
            },
            {
              vi: "Tách layer của jar để dependency và code được cache riêng.",
              en: "Extract the jar's layers so dependencies and code are cached separately.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Stage build (bỏ đi)", en: "Build stage (discarded)" },
                items: [
                  "`FROM eclipse-temurin:25-jdk-noble AS build`",
                  { vi: "Có JDK, Maven và source", en: "Has the JDK, Maven and sources" },
                  { vi: "Chạy `./mvnw package` để tạo jar", en: "Runs `./mvnw package` to make the jar" },
                ],
              },
              {
                name: { vi: "Stage chạy (image cuối)", en: "Runtime stage (final image)" },
                items: [
                  "`FROM eclipse-temurin:25-jre-noble`",
                  { vi: "Chỉ có JRE và jar", en: "Has only the JRE and the jar" },
                  "`COPY --from=build /app/target/app.jar app.jar`",
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "cmd-entrypoint",
          title: { vi: "CMD và ENTRYPOINT khác nhau thế nào", en: "CMD vs ENTRYPOINT" },
          key: {
            vi: "ENTRYPOINT là lệnh luôn chạy; CMD là phần mặc định mà docker run thay được.",
            en: "ENTRYPOINT is the command that always runs; CMD is a default that docker run can replace.",
          },
          points: [
            {
              vi: "Khi có cả hai, CMD là tham số mặc định của ENTRYPOINT.",
              en: "With both, CMD becomes ENTRYPOINT's default arguments.",
            },
            {
              vi: 'Viết `["java", "-jar", "app.jar"]` thì Java là PID 1, nhận được SIGTERM.',
              en: 'Written as `["java", "-jar", "app.jar"]`, Java is PID 1 and receives SIGTERM.',
            },
            {
              vi: "Viết dạng chuỗi thì `/bin/sh -c` có thể giữ SIGTERM lại.",
              en: "Written as a plain string, `/bin/sh -c` may keep SIGTERM from reaching Java.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "Dockerfile", items: ["ENTRYPOINT", "CMD"] },
              { label: "`docker run app`", items: ["`java -jar app.jar`", "`--spring.profiles.active=prod`"] },
              { label: "`docker run app --debug`", items: ["`java -jar app.jar`", "`--debug`"] },
            ],
          },
        },
        {
          id: "copy-vs-add",
          title: { vi: "COPY và ADD khác nhau thế nào", en: "COPY vs ADD" },
          key: {
            vi: "Em mặc định dùng COPY; ADD chỉ khi cần giải nén tar hoặc tải từ URL.",
            en: "I default to COPY and use ADD only to extract a local tar or download from a URL.",
          },
          points: [
            {
              vi: "File tar tải từ URL thì ADD mặc định không giải nén.",
              en: "By default ADD does not extract a tar downloaded from a URL.",
            },
            {
              vi: "Tải từ URL nên kèm `ADD --checksum` để kiểm tra file.",
              en: "When downloading, use `ADD --checksum` to verify the file.",
            },
          ],
          hook: {
            vi: "`COPY --chown=app:app` đặt chủ file ngay lúc chép, không cần thêm lệnh `RUN chown`.",
            en: "`COPY --chown=app:app` sets the owner while copying, so no extra `RUN chown` is needed.",
          },
          art: {
            kind: "compare",
            sides: [
              {
                name: "COPY",
                items: [
                  { vi: "Chép file và thư mục", en: "Copies files and folders" },
                  { vi: "File tar được giữ nguyên", en: "Leaves a tar file as it is" },
                  { vi: "Không tải được từ URL", en: "Cannot download from a URL" },
                ],
              },
              {
                name: "ADD",
                items: [
                  { vi: "Cũng chép file và thư mục", en: "Copies files and folders too" },
                  { vi: "Tự giải nén file tar trên máy", en: "Extracts a local tar file" },
                  { vi: "Tải được từ URL", en: "Can download from a URL" },
                ],
              },
            ],
          },
        },
        {
          id: "volumes",
          title: { vi: "Volume và bind mount", en: "Volumes vs bind mounts" },
          key: {
            vi: "Dữ liệu cần giữ phải nằm ngoài container: volume cho DB, bind mount khi dev.",
            en: "Data you need to keep lives outside the container: volumes for databases, bind mounts for development.",
          },
          points: [
            {
              vi: "Bind mount hay lỗi quyền vì UID trên host khác trong container.",
              en: "Bind mounts often hit permission errors because host and container UIDs differ.",
            },
            {
              vi: "Xoá container thì volume có tên vẫn còn.",
              en: "Removing a container keeps its named volumes.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Nằm ở", en: "Lives in" }, { vi: "Dùng cho", en: "Use for" }],
            rows: [
              ["Volume", { vi: "vùng Docker quản lý", en: "a Docker-managed area" }, { vi: "dữ liệu DB, prod", en: "DB data, prod" }],
              [
                "Bind mount",
                {
                  vi: "thư mục cụ thể trên host",
                  en: "a specific host directory",
                },
                { vi: "code, config khi dev", en: "code, config in dev" },
              ],
              ["tmpfs", { vi: "RAM, mất khi dừng", en: "RAM, gone on stop" }, { vi: "file tạm, nhạy cảm", en: "temp or sensitive files" }],
            ],
          },
        },
        {
          id: "jvm-in-container",
          title: { vi: "Giới hạn RAM của JVM trong container", en: "JVM memory limits in a container" },
          key: {
            vi: "JVM tự đọc giới hạn RAM của container; em chỉnh heap bằng MaxRAMPercentage.",
            en: "The JVM reads the container memory limit; I size the heap with MaxRAMPercentage.",
          },
          points: [
            {
              vi: "Đặt cờ qua biến `JAVA_TOOL_OPTIONS`, không cần sửa ENTRYPOINT.",
              en: "Set the flag through `JAVA_TOOL_OPTIONS`; ENTRYPOINT stays unchanged.",
            },
            {
              vi: "Phải chừa RAM cho metaspace, stack của thread và direct buffer.",
              en: "Leave memory for metaspace, thread stacks and direct buffers.",
            },
            {
              vi: "Vượt giới hạn thì kernel kill tiến trình, exit code là 137.",
              en: "Over the limit, the kernel kills the process with exit code 137.",
            },
          ],
          hook: {
            vi: "Heap đầy thì log có OutOfMemoryError; bị kernel kill thì log Java dừng đột ngột.",
            en: "A full heap logs OutOfMemoryError; a kernel kill just cuts the Java log off.",
          },
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Giới hạn RAM của container", en: "Container memory limit" }, value: 1024, show: "1024 MB" },
              { label: { vi: "Heap tối đa mặc định (25%)", en: "Default maximum heap (25%)" }, value: 256, show: "256 MB" },
              { label: { vi: "Heap tối đa với `-XX:MaxRAMPercentage=75`", en: "Maximum heap with `-XX:MaxRAMPercentage=75`" }, value: 768, show: "768 MB" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Container khác máy ảo thế nào?",
            en: "Container vs virtual machine?",
          },
          a: {
            vi: "Container dùng chung kernel với host nên nhẹ và khởi động nhanh. Máy ảo có kernel riêng nên nặng hơn, nhưng cách ly tốt hơn.",
            en: "Containers share the host kernel, so they are light and start fast. A VM has its own kernel, which makes it heavier but better isolated.",
          },
          question: { topic: "devops", slug: "container-vs-virtual-machine" },
        },
        {
          q: {
            vi: "Dockerfile cho Spring Boot nên viết thế nào?",
            en: "How should a Spring Boot Dockerfile look?",
          },
          a: {
            vi: "Em dùng multi-stage để image cuối chỉ có JRE và jar, copy `pom.xml` trước source để tận dụng cache, chạy bằng user thường và viết ENTRYPOINT dạng mảng để app nhận SIGTERM.",
            en: "I use a multi-stage build so the final image has only a JRE and the jar, copy `pom.xml` before the sources to reuse the cache, run as a non-root user and write ENTRYPOINT as an array so the app receives SIGTERM.",
          },
          question: {
            topic: "devops",
            slug: "dockerfile-spring-boot-best-practices",
          },
        },
        {
          q: {
            vi: "Volume và bind mount khác nhau thế nào?",
            en: "Volume vs bind mount?",
          },
          a: {
            vi: "Volume do Docker quản lý, em dùng cho dữ liệu database. Bind mount gắn thẳng một thư mục của host vào container, em dùng khi dev để sửa code hoặc cấu hình là thấy ngay.",
            en: "Docker manages volumes, so I use them for database data. A bind mount maps a host folder straight into the container, which I use in development to see code or config edits at once.",
          },
          question: { topic: "devops", slug: "docker-volumes-bind-mounts" },
        },
      ],
      recall: [
        {
          vi: "Image chỉ đọc, container là tiến trình đang chạy.",
          en: "An image is read-only; a container is a running process.",
        },
        {
          vi: "Copy `pom.xml` trước source để giữ cache dependency.",
          en: "Copy `pom.xml` before the sources to keep dependencies cached.",
        },
        {
          vi: "Multi-stage: build bằng JDK, chạy bằng JRE.",
          en: "Multi-stage: build with a JDK, run on a JRE.",
        },
        {
          vi: "ENTRYPOINT luôn chạy, CMD thay được khi docker run.",
          en: "ENTRYPOINT always runs; docker run can replace CMD.",
        },
        {
          vi: "Heap mặc định là 25% RAM của container.",
          en: "The default heap is 25% of container memory.",
        },
        { vi: "Dữ liệu database phải để trong volume.", en: "Database data belongs in a volume." },
      ],
    },
    {
      id: "compose",
      title: { vi: "Docker Compose", en: "Docker Compose" },
      topics: ["devops"],
      blocks: [
        {
          id: "what-compose",
          title: { vi: "Docker Compose là gì", en: "What Docker Compose is" },
          key: {
            vi: "Docker Compose khai báo nhiều container trong một file YAML và chạy bằng một lệnh.",
            en: "Docker Compose declares several containers in one YAML file and runs them with one command.",
          },
          points: [
            {
              vi: "Compose hợp với dev, test và hệ thống chạy trên một máy.",
              en: "Compose fits development, testing and systems that run on one host.",
            },
            {
              vi: "Compose không tự chuyển container sang máy khác khi máy hỏng.",
              en: "Compose won't move containers to another machine when a host fails.",
            },
            {
              vi: "File Compose hiện nay không cần dòng `version:` nữa.",
              en: "Compose files no longer need a `version:` line.",
            },
          ],
          hook: {
            vi: "`docker compose up -d` để chạy nền, `logs -f app` để xem log, `down` để xoá container nhưng giữ volume.",
            en: "`docker compose up -d` runs it detached, `logs -f app` follows logs, `down` removes containers but keeps volumes.",
          },
          art: {
            kind: "tree",
            root: {
              label: "compose.yaml",
              children: [
                {
                  label: "services",
                  children: [
                    { label: "app", note: { vi: "Spring Boot, mở cổng 8080", en: "Spring Boot, publishes port 8080" } },
                    { label: "db", note: { vi: "PostgreSQL, ghi vào `pgdata`", en: "PostgreSQL, writes to `pgdata`" } },
                  ],
                },
                { label: "volumes", children: [{ label: "pgdata", note: { vi: "dữ liệu của db", en: "the db's data" } }] },
                { label: "network", note: { vi: "Compose tự tạo, mọi service dùng chung", en: "created by Compose, shared by all services" } },
              ],
            },
          },
          wide: true,
        },
        {
          id: "service-dns",
          title: {
            vi: "Network và DNS theo tên service",
            en: "Networking and DNS by service name",
          },
          key: {
            vi: "Các service trong Compose chung một network và gọi nhau bằng tên service.",
            en: "Compose services share one network and reach each other by service name.",
          },
          points: [
            {
              vi: "Trong container, `localhost` là chính container đó.",
              en: "Inside a container, `localhost` is that container itself.",
            },
            {
              vi: "Gọi nội bộ dùng cổng của container, không dùng cổng host.",
              en: "Internal calls use the container port, not the host port.",
            },
          ],
          hook: {
            vi: "Đặt `SPRING_DATASOURCE_URL` là `jdbc:postgresql://db:5432/app`, với `db` là tên service.",
            en: "Set `SPRING_DATASOURCE_URL` to `jdbc:postgresql://db:5432/app`, where `db` is the service name.",
          },
          art: {
            kind: "lanes",
            lanes: ["Container app", "Container db"],
            steps: [
              { lane: 0, text: { vi: "gọi `localhost:5432`: Connection refused", en: "calls `localhost:5432`: Connection refused" }, bad: true },
              { lane: 0, text: { vi: "hỏi DNS của Docker: `db` là IP nào", en: "asks Docker's DNS for the IP of `db`" } },
              { lane: 0, text: { vi: "kết nối tới `db:5432`", en: "connects to `db:5432`" }, to: true },
              { lane: 1, text: { vi: "PostgreSQL nhận kết nối", en: "PostgreSQL accepts the connection" }, to: true },
            ],
          },
        },
        {
          id: "ports",
          title: { vi: "Mở cổng ra host với ports", en: "Publishing ports to the host" },
          key: {
            vi: "`ports` mở cổng container ra host; các service gọi nhau thì không cần `ports`.",
            en: "`ports` publishes a container port to the host; services don't need it to call each other.",
          },
          points: [
            {
              vi: "Số bên trái là cổng host, số bên phải là cổng container.",
              en: "The left number is the host port, the right one the container port.",
            },
            {
              vi: "Mặc định cổng mở trên mọi địa chỉ mạng của host.",
              en: "By default the port opens on every network address of the host.",
            },
            {
              vi: "Cổng database chỉ nên mở cho `127.0.0.1`, hoặc không mở.",
              en: "Publish a database port on `127.0.0.1` only, or not at all.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: '`"8081:8080"`', items: [{ vi: "mọi máy gọi host:8081", en: "any machine calls host:8081" }, "app:8080"] },
              { label: '`"127.0.0.1:5432:5432"`', items: [{ vi: "chỉ máy host gọi localhost:5432", en: "only the host calls localhost:5432" }, "db:5432"] },
              { label: { vi: "không có `ports`", en: "no `ports`" }, items: [{ vi: "chỉ service cùng network gọi được", en: "only services on the same network" }] },
            ],
          },
        },
        {
          id: "depends-on",
          title: { vi: "Chờ database với depends_on và healthcheck", en: "Waiting for the DB: depends_on and healthcheck" },
          key: {
            vi: "`depends_on` mặc định chỉ chờ container khởi động, chưa chờ database sẵn sàng.",
            en: "By default `depends_on` waits for the container to start, not for the database to be ready.",
          },
          points: [
            {
              vi: "Muốn chờ thật thì thêm healthcheck và `condition: service_healthy`.",
              en: "To really wait, add a healthcheck and `condition: service_healthy`.",
            },
            {
              vi: "App vẫn phải tự kết nối lại khi DB restart giữa chừng.",
              en: "The app must still reconnect when the DB restarts later.",
            },
          ],
          hook: {
            vi: 'Healthcheck của service db: `test: ["CMD-SHELL", "pg_isready -U app"]`.',
            en: 'Healthcheck on the db service: `test: ["CMD-SHELL", "pg_isready -U app"]`.',
          },
          art: {
            kind: "lanes",
            lanes: ["Service db", "Service app"],
            steps: [
              { lane: 0, text: { vi: "container đã chạy, PostgreSQL chưa sẵn sàng", en: "container is up, PostgreSQL isn't ready" } },
              { lane: 1, text: { vi: "chưa khởi động, đang chờ `service_healthy`", en: "not started, waiting for `service_healthy`" } },
              { lane: 0, text: { vi: "`pg_isready` thành công: healthy", en: "`pg_isready` succeeds: healthy" }, to: true },
              { lane: 1, text: { vi: "khởi động và kết nối được ngay", en: "starts and connects right away" } },
            ],
          },
          wide: true,
        },
        {
          id: "volumes-env",
          title: {
            vi: "Volume và biến môi trường",
            en: "Volumes and environment",
          },
          key: {
            vi: "Volume có tên giữ dữ liệu sau `docker compose down`; thêm `-v` thì mất dữ liệu.",
            en: "Named volumes survive `docker compose down`; adding `-v` deletes the data.",
          },
          points: [
            {
              vi: "File `.env` điền giá trị cho `${BIEN}` trong file Compose.",
              en: "The `.env` file fills in `${VAR}` inside the Compose file.",
            },
            {
              vi: "Biến chỉ vào container khi khai ở `environment` hoặc `env_file`.",
              en: "A variable reaches the container only through `environment` or `env_file`.",
            },
            {
              vi: "File `.env` có mật khẩu thật phải nằm trong `.gitignore`.",
              en: "An `.env` file with real passwords belongs in `.gitignore`.",
            },
          ],
          hook: {
            vi: "Chỉ chạy `docker compose down -v` khi muốn dựng lại database dev từ đầu.",
            en: "Run `docker compose down -v` only to rebuild a dev database from scratch.",
          },
          art: {
            kind: "code",
            lines: [
              { code: "image: postgres:18" },
              {
                code: 'volumes: ["pgdata:/var/lib/postgresql"]',
                note: {
                  vi: "từ bản 18; bản 17 trở về trước thêm /data",
                  en: "since 18; version 17 and older add /data",
                },
              },
              { code: "environment: { POSTGRES_PASSWORD: ${DB_PASSWORD} }", note: { vi: "lấy từ file .env", en: "read from .env" } },
            ],
          },
        },
        {
          id: "override",
          title: {
            vi: "File Compose riêng cho từng môi trường",
            en: "A Compose file per environment",
          },
          key: {
            vi: "`compose.yaml` chứa phần chung; `compose.override.yaml` được Compose tự gộp vào khi chạy.",
            en: "`compose.yaml` holds the shared part; Compose merges `compose.override.yaml` in automatically.",
          },
          points: [
            {
              vi: "Hai file khai cùng một mục thì file sau ghi đè.",
              en: "When both files set the same option, the later file wins.",
            },
            {
              vi: "`docker compose config` in ra cấu hình sau khi gộp.",
              en: "`docker compose config` prints the merged configuration.",
            },
            {
              vi: "Thêm `spring-boot-docker-compose` thì Spring Boot tự chạy Compose khi dev.",
              en: "With `spring-boot-docker-compose`, Spring Boot starts Compose in development.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Dev",
                items: [
                  "`docker compose up`",
                  { vi: "Tự gộp `compose.override.yaml`", en: "Merges `compose.override.yaml` by itself" },
                  { vi: "Thường mở thêm cổng debug, cổng DB", en: "Often opens debug and DB ports" },
                ],
              },
              {
                name: "Prod",
                items: [
                  "`docker compose -f compose.yaml -f compose.prod.yaml up -d`",
                  { vi: "Chỉ gộp các file ghi sau `-f`", en: "Merges only the `-f` files" },
                  { vi: "Thường thêm `restart: always`", en: "Often adds `restart: always`" },
                ],
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Khi nào dùng Docker Compose?",
            en: "When do you use Docker Compose?",
          },
          a: {
            vi: "Em dùng Compose khi cần chạy nhiều container trên một máy, ví dụ app và database lúc dev, test hoặc demo. Khi hệ thống cần nhiều máy và tự phục hồi thì em chuyển sang Kubernetes.",
            en: "I use Compose to run several containers on one host, such as an app and its database for development, testing or a demo. When the system needs several machines and self-healing, I move to Kubernetes.",
          },
          question: { topic: "devops", slug: "docker-compose-when-to-use" },
        },
        {
          q: {
            vi: "Container gọi nhau thế nào trong Compose?",
            en: "How do containers reach each other in Compose?",
          },
          a: {
            vi: "Compose tạo một network chung cho các service. DNS nội bộ của Docker đổi tên service thành IP, nên app gọi database bằng `db:5432`.",
            en: "Compose creates a shared network for the services. Docker's internal DNS turns a service name into an IP, so the app reaches the database at `db:5432`.",
          },
          question: { topic: "devops", slug: "docker-network-drivers-dns" },
        },
        {
          q: {
            vi: "`-p 8080:80` nghĩa là gì?",
            en: "What does `-p 8080:80` mean?",
          },
          a: {
            vi: "Request vào cổng 8080 của host được chuyển tới cổng 80 trong container. Số bên trái luôn là cổng của host.",
            en: "Requests to port 8080 on the host are forwarded to port 80 in the container. The left number is always the host port.",
          },
          question: { topic: "devops", slug: "docker-port-mapping-publish" },
        },
      ],
      recall: [
        {
          vi: "Compose chạy nhiều container trên một máy.",
          en: "Compose runs several containers on one host.",
        },
        {
          vi: "Service gọi nhau bằng tên service, không dùng localhost.",
          en: "Services call each other by service name, not localhost.",
        },
        { vi: "`ports` viết cổng host trước, cổng container sau.", en: "`ports` lists the host port first, then the container port." },
        {
          vi: "Chờ DB sẵn sàng bằng healthcheck và `service_healthy`.",
          en: "Wait for the DB with a healthcheck and `service_healthy`.",
        },
        {
          vi: "`docker compose down -v` xoá luôn dữ liệu trong volume.",
          en: "`docker compose down -v` also deletes volume data.",
        },
      ],
    },
    {
      id: "ci-cd",
      title: { vi: "CI/CD cơ bản", en: "CI/CD basics" },
      topics: ["devops"],
      picture: "spring",
      blocks: [
        {
          id: "ci-vs-cd",
          title: { vi: "CI và CD khác nhau thế nào", en: "CI vs CD" },
          key: {
            vi: "CI build và test mỗi lần push; CD tự động deploy bản đã qua test.",
            en: "CI builds and tests every push; CD automatically ships builds that passed.",
          },
          points: [
            {
              vi: "Continuous delivery và continuous deployment đều viết tắt là CD.",
              en: "Continuous delivery and continuous deployment are both shortened to CD.",
            },
            {
              vi: "Hai loại chỉ khác ở bước người duyệt trước khi lên prod.",
              en: "They differ only in the manual approval before production.",
            },
            {
              vi: "CI chỉ có ích khi mọi người merge nhánh nhỏ thường xuyên.",
              en: "CI only helps when people merge small branches often.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "CI", items: ["build", "test"] },
              { label: "Continuous delivery", items: ["build", "test", "staging", { vi: "người duyệt", en: "approval" }, "prod"] },
              { label: "Continuous deployment", items: ["build", "test", "staging", "prod"] },
            ],
          },
        },
        {
          id: "stages",
          title: { vi: "Các bước của pipeline CI/CD", en: "CI/CD pipeline stages" },
          key: {
            vi: "Pipeline chạy bước nhanh trước, bước chậm sau, để lỗi được báo sớm.",
            en: "A pipeline runs fast steps first and slow ones later, so failures show up early.",
          },
          points: [
            {
              vi: "Bật required checks để GitHub chặn merge khi CI lỗi.",
              en: "Turn on required checks so GitHub blocks merging when CI fails.",
            },
            {
              vi: "Deploy lên staging xong thì chạy smoke test rồi mới lên prod.",
              en: "After deploying to staging, run smoke tests before production.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "build + unit test", en: "build + unit tests" },
              {
                vi: "integration test (Testcontainers)",
                en: "integration tests (Testcontainers)",
              },
              { vi: "build image, push", en: "build image, push" },
              "staging",
              "prod",
            ],
          },
        },
        {
          id: "build-once",
          title: { vi: "Build image một lần, tag theo commit SHA", en: "Build the image once, tag by commit SHA" },
          key: {
            vi: "Image chỉ build một lần, tag theo commit SHA, rồi dùng cho mọi môi trường.",
            en: "The image is built once, tagged with the commit SHA and used in every environment.",
          },
          points: [
            {
              vi: "Build lại cho prod có thể tải dependency khác bản đã test.",
              en: "Rebuilding for production may pull dependencies you never tested.",
            },
            {
              vi: "Deploy tag `latest` thì không biết đang chạy commit nào.",
              en: "If you deploy `latest`, you can't tell which commit is running.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "image shop:4f2c1a9",
              note: { vi: "build một lần từ commit 4f2c1a9", en: "built once from commit 4f2c1a9" },
              children: [
                { label: "dev", note: { vi: "cấu hình và secret của dev", en: "dev configuration and secrets" } },
                { label: "staging", note: { vi: "cấu hình và secret của staging", en: "staging configuration and secrets" } },
                { label: "prod", note: { vi: "cấu hình và secret của prod", en: "production configuration and secrets" } },
              ],
            },
          },
        },
        {
          id: "secrets",
          title: { vi: "Quản lý secret trong CI/CD", en: "Managing secrets in CI/CD" },
          key: {
            vi: "Secret để trong kho secret, chỉ cấp lúc chạy, không ghi vào repo hay image.",
            en: "Secrets stay in a secret store and are injected at run time, never written to the repo or image.",
          },
          points: [
            {
              vi: "Giá trị ARG, ENV nằm lại trong image, `docker history` hiện ra.",
              en: "ARG and ENV values stay in the image and show up in `docker history`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Dễ lộ", en: "Leaks easily" },
                items: [
                  { vi: "Ghi secret vào file trong repo", en: "Secret written to a file in the repo" },
                  { vi: "Truyền qua ARG hoặc ENV khi build", en: "Passed through ARG or ENV at build time" },
                  { vi: "Lưu access key cloud lâu dài trong CI", en: "Long-lived cloud access key stored in CI" },
                ],
              },
              {
                name: { vi: "Nên dùng", en: "Use instead" },
                items: [
                  { vi: "Kho secret, chỉ cấp lúc chạy", en: "A secret store, injected at run time" },
                  "`RUN --mount=type=secret`",
                  { vi: "OIDC, nhận credentials tạm mỗi lần chạy", en: "OIDC, temporary credentials on each run" },
                ],
              },
            ],
          },
        },
        {
          id: "deploy-strategies",
          title: {
            vi: "Deploy kiểu rolling, blue-green và canary",
            en: "Rolling, blue-green and canary deployments",
          },
          key: {
            vi: "Rolling thay từng phần, blue-green chuyển cả cụm, canary cho ít người dùng thử trước.",
            en: "Rolling replaces instances in batches, blue-green switches everything, canary starts with a few users.",
          },
          points: [
            {
              vi: "Rolling tốn thêm ít máy, rollback chậm vì phải thay lại dần.",
              en: "Rolling needs few extra machines, but rollback is slow because instances are replaced again.",
            },
            {
              vi: "Blue-green rollback tức thì nhưng tốn gấp đôi máy lúc deploy.",
              en: "Blue-green rolls back instantly but needs double capacity while deploying.",
            },
            {
              vi: "Canary làm ít người gặp lỗi nhưng phải có metric tốt.",
              en: "Canary exposes few users to a bug but needs good metrics.",
            },
          ],
          hook: {
            vi: "Cả ba đều có lúc bản cũ và bản mới dùng chung một database.",
            en: "In all three, the old and new versions share one database for a while.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "Rolling", items: ["v2", "v2", "v1", "v1"] },
              {
                label: "Blue-green",
                items: [
                  { vi: "blue: v1, nhận 100% traffic", en: "blue: v1, takes 100% of traffic" },
                  { vi: "green: v2, chờ chuyển", en: "green: v2, waiting for the switch" },
                ],
              },
              { label: "Canary", items: [{ vi: "v1: 95% traffic", en: "v1: 95% of traffic" }, { vi: "v2: 5% traffic", en: "v2: 5% of traffic" }] },
            ],
          },
          wide: true,
        },
        {
          id: "db-migration",
          title: {
            vi: "Database migration không downtime (expand, contract)",
            en: "Zero-downtime migrations (expand and contract)",
          },
          key: {
            vi: "Schema mới phải chạy được với cả code cũ lẫn code mới trong lúc deploy.",
            en: "During a deploy the new schema must work with both the old and the new code.",
          },
          points: [
            {
              vi: "Expand là thêm cột mới, contract là xoá cột cũ sau cùng.",
              en: "Expand adds the new column; contract drops the old one at the end.",
            },
            {
              vi: "Đổi tên cột trong một lần deploy làm code cũ lỗi ngay.",
              en: "Renaming a column in one deploy breaks the old code at once.",
            },
            {
              vi: "Sửa file Flyway đã chạy làm lệch checksum, app không khởi động.",
              en: "Never edit an applied Flyway file: the checksum mismatch stops the app from starting.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "thêm cột mới", en: "add the new column" },
              { vi: "code ghi cả hai", en: "code writes both" },
              "backfill",
              { vi: "code chỉ dùng cột mới", en: "code uses only the new one" },
              { vi: "xoá cột cũ", en: "drop the old column" },
            ],
          },
        },
        {
          id: "after-deploy",
          title: { vi: "Health check và rollback sau deploy", en: "Health checks and rollback after a deploy" },
          key: {
            vi: "Deploy xong em theo dõi health check, tỉ lệ lỗi, latency và sẵn sàng rollback.",
            en: "After a deploy I watch health checks, error rate and latency, ready to roll back.",
          },
          points: [
            {
              vi: "Graceful shutdown bật sẵn từ Spring Boot 3.4.",
              en: "Graceful shutdown is on by default since Spring Boot 3.4.",
            },
            {
              vi: "Rollback là deploy lại image cũ, schema phải còn tương thích.",
              en: "Rolling back means redeploying the old image, so the schema must still fit it.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Instance cũ", en: "Old instance" }, { vi: "Instance mới", en: "New instance" }],
            steps: [
              { lane: 1, text: { vi: "đang khởi động, readiness chưa đạt", en: "starting, readiness not passing yet" } },
              { lane: 0, text: { vi: "vẫn nhận mọi request", en: "still takes every request" } },
              { lane: 1, text: { vi: "readiness đạt, bắt đầu nhận request", en: "readiness passes, takes requests" } },
              { lane: 0, text: { vi: "nhận SIGTERM, không nhận request mới", en: "gets SIGTERM, takes no new requests" } },
              { lane: 0, text: { vi: "làm xong request đang chạy rồi thoát", en: "finishes running requests, then exits" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Pipeline CI/CD cho Spring Boot gồm những bước nào?",
            en: "What stages does a Spring Boot CI/CD pipeline have?",
          },
          a: {
            vi: "Pipeline của em build và chạy unit test trước, sau đó integration test với Testcontainers. Qua hết thì build image, push lên registry, deploy staging, chạy smoke test rồi mới lên prod.",
            en: "My pipeline builds and runs unit tests first, then integration tests with Testcontainers. If all pass, it builds the image, pushes it to the registry, deploys to staging, runs smoke tests and then goes to production.",
          },
          question: {
            topic: "devops",
            slug: "ci-cd-pipeline-stages-spring-boot",
          },
        },
        {
          q: {
            vi: "Blue-green và canary khác nhau thế nào?",
            en: "Blue-green vs canary?",
          },
          a: {
            vi: "Blue-green chạy sẵn hai cụm rồi chuyển toàn bộ traffic một lần, nên rollback rất nhanh. Canary chuyển từng phần nhỏ traffic và xem metric trước khi tăng tiếp, nên lỗi ảnh hưởng ít người hơn.",
            en: "Blue-green keeps two environments running and switches all traffic at once, so rollback is very fast. Canary shifts a small share of traffic and checks metrics before going further, so a bug affects fewer users.",
          },
          question: {
            topic: "devops",
            slug: "blue-green-vs-canary-deployment",
          },
        },
        {
          q: {
            vi: "Lỡ commit secret lên repo thì làm gì?",
            en: "You committed a secret. Now what?",
          },
          a: {
            vi: "Em thu hồi secret đó và tạo secret mới ngay, vì có thể đã có người clone hoặc bot quét được. Sau đó em mới xoá nó khỏi lịch sử Git.",
            en: "I revoke it and issue a new one right away, because someone may have cloned the repo or a bot may have scanned it. Only then do I remove it from the Git history.",
          },
          question: { topic: "devops", slug: "secret-committed-to-repo" },
        },
      ],
      recall: [
        {
          vi: "CI build và test mỗi lần push.",
          en: "CI builds and tests every push.",
        },
        {
          vi: "Build image một lần, tag theo commit SHA.",
          en: "Build the image once, tag it with the commit SHA.",
        },
        {
          vi: "Không để secret trong repo hoặc trong image.",
          en: "Keep secrets out of the repo and the image.",
        },
        {
          vi: "Lộ secret thì thu hồi và đổi ngay.",
          en: "If a secret leaks, revoke and rotate it at once.",
        },
        {
          vi: "Canary tăng traffic dần theo kết quả metric.",
          en: "Canary raises traffic step by step based on metrics.",
        },
        {
          vi: "Migration thêm cột mới trước, xoá cột cũ sau.",
          en: "Migrations add the new column first, drop the old one later.",
        },
      ],
    },
    {
      id: "linux-ops",
      title: { vi: "Linux và vận hành server", en: "Linux and running a server" },
      topics: ["devops"],
      picture: "nginx",
      blocks: [
        {
          id: "systemd-unit",
          title: { vi: "Chạy app bằng systemd", en: "Running the app with systemd" },
          key: {
            vi: "systemd giữ app chạy nền, tự chạy lại khi app lỗi và khi máy khởi động.",
            en: "systemd keeps the app running in the background, restarting it after crashes and reboots.",
          },
          points: [
            {
              vi: "Đặt `User=app` để app không chạy bằng root.",
              en: "Set `User=app` so the app doesn't run as root.",
            },
            {
              vi: "Sửa file unit xong phải chạy `systemctl daemon-reload`.",
              en: "After editing a unit file, run `systemctl daemon-reload`.",
            },
            {
              vi: "`systemctl enable --now app` chạy ngay và chạy lại mỗi lần boot.",
              en: "`systemctl enable --now app` starts it now and at every boot.",
            },
          ],
          hook: {
            vi: "`ExecStart` nên ghi đường dẫn tuyệt đối: `/usr/bin/java -jar /opt/app/app.jar`.",
            en: "Use absolute paths in `ExecStart`: `/usr/bin/java -jar /opt/app/app.jar`.",
          },
          art: {
            kind: "lanes",
            lanes: ["systemd", "app (Java)"],
            steps: [
              { lane: 1, text: { vi: "lỗi, thoát với mã 1", en: "fails and exits with code 1" }, bad: true },
              { lane: 0, text: { vi: "`Restart=on-failure`: chạy lại app", en: "`Restart=on-failure`: starts it again" }, to: true },
              { lane: 0, text: { vi: "`systemctl stop`: gửi SIGTERM", en: "`systemctl stop`: sends SIGTERM" }, to: true },
              { lane: 1, text: { vi: "dừng theo yêu cầu, thoát mã 143", en: "stops as asked, exits with code 143" } },
              { lane: 0, text: { vi: "`SuccessExitStatus=143`: không coi là lỗi", en: "`SuccessExitStatus=143`: not a failure" } },
            ],
          },
        },
        {
          id: "journalctl",
          title: { vi: "Đọc log bằng journalctl", en: "Reading logs with journalctl" },
          key: {
            vi: "App ghi log ra stdout, systemd gom vào journal và em đọc bằng journalctl.",
            en: "The app logs to stdout, systemd collects it into the journal and I read it with journalctl.",
          },
          points: [
            {
              vi: "`systemctl status app` cho trạng thái và vài dòng log cuối.",
              en: "`systemctl status app` shows the state plus the last log lines.",
            },
            {
              vi: "`-p err` không lọc được log ERROR app in ra stdout.",
              en: "`-p err` won't catch ERROR lines the app prints to stdout.",
            },
          ],
          hook: {
            vi: "systemd gán mức info cho mọi dòng stdout, nên tìm lỗi của app bằng `-g ERROR`.",
            en: "systemd marks every stdout line as info, so search for app errors with `-g ERROR`.",
          },
          art: {
            kind: "tree",
            root: {
              label: "journalctl -u app",
              note: { vi: "log của service app", en: "logs of the app service" },
              children: [
                { label: "-f", note: { vi: "xem trực tiếp", en: "follow live" } },
                { label: '--since "1 hour ago"', note: { vi: "một giờ qua", en: "the last hour" } },
                { label: "-b", note: { vi: "từ lần khởi động máy gần nhất", en: "since the last boot" } },
                { label: "-g ERROR", note: { vi: "chỉ dòng có chữ ERROR", en: "only lines containing ERROR" } },
              ],
            },
          },
        },
        {
          id: "troubleshoot-order",
          title: { vi: "Kiểm tra đĩa, RAM, CPU, cổng khi server lỗi", en: "Checking disk, memory, CPU and ports" },
          key: {
            vi: "Khi server lỗi, em kiểm tra đĩa, RAM, CPU, cổng rồi đọc log.",
            en: "When a server misbehaves, I check disk, memory, CPU and ports, then read the logs.",
          },
          points: [
            {
              vi: "Trong `free -h`, đọc cột available vì Linux dùng RAM làm cache.",
              en: "In `free -h`, read the available column because Linux uses spare memory as cache.",
            },
            {
              vi: "Load average cao mà CPU rảnh thường do tiến trình chờ đĩa.",
              en: "High load with an idle CPU usually means processes are waiting on disk.",
            },
            {
              vi: "`ss -ltnp` cho biết tiến trình nào đang giữ cổng 8080.",
              en: "`ss -ltnp` shows which process is holding port 8080.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "Đĩa: `df -h`, `du -sh`", en: "Disk: `df -h`, `du -sh`" },
              { vi: "RAM và CPU: `free -h`, `top`", en: "Memory and CPU: `free -h`, `top`" },
              { vi: "Cổng: `ss -ltnp`, `lsof -i :8080`", en: "Ports: `ss -ltnp`, `lsof -i :8080`" },
              { vi: "Log: `journalctl -u app`", en: "Logs: `journalctl -u app`" },
            ],
          },
          wide: true,
        },
        {
          id: "ssh-firewall",
          title: { vi: "Bảo vệ SSH và firewall ufw", en: "Hardening SSH and the ufw firewall" },
          key: {
            vi: "SSH chỉ cho đăng nhập bằng key; firewall chỉ mở cổng 22, 80 và 443.",
            en: "SSH accepts keys only; the firewall opens just ports 22, 80 and 443.",
          },
          points: [
            {
              vi: "Chạy `ufw allow OpenSSH` trước `ufw enable` để không mất SSH.",
              en: "Run `ufw allow OpenSSH` before `ufw enable`, or you lose SSH access.",
            },
            {
              vi: "fail2ban chặn IP đăng nhập sai nhiều lần.",
              en: "fail2ban bans IPs after repeated failed logins.",
            },
          ],
          hook: {
            vi: "Trong `sshd_config`: `PasswordAuthentication no` và `PermitRootLogin no`.",
            en: "In `sshd_config`: `PasswordAuthentication no` and `PermitRootLogin no`.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "ufw cho vào", en: "ufw allows" }, items: ["22 SSH", "80 HTTP", "443 HTTPS"] },
              { label: { vi: "ufw chặn", en: "ufw blocks" }, items: ["5432 PostgreSQL", "8080 app"] },
              { label: { vi: "Không qua ufw", en: "Bypasses ufw" }, items: [{ vi: "cổng mở bằng `docker run -p`", en: "ports opened with `docker run -p`" }] },
            ],
          },
        },
        {
          id: "permissions",
          title: { vi: "Phân quyền file với chmod và chown", en: "File permissions with chmod and chown" },
          key: {
            vi: "Em chỉ cấp quyền vừa đủ; `chmod 777` cho mọi user trên máy sửa file.",
            en: "I grant only what is needed; `chmod 777` lets every user on the machine change the file.",
          },
          hook: {
            vi: "Đọc r = 4, ghi w = 2, chạy x = 1; cộng lại thành một chữ số.",
            en: "Read r = 4, write w = 2, execute x = 1; add them up to get one digit.",
          },
          art: {
            kind: "tree",
            root: {
              label: "chmod 640 app.log",
              children: [
                { label: { vi: "6: chủ file", en: "6: owner" }, note: { vi: "đọc và ghi (4 + 2)", en: "read and write (4 + 2)" } },
                { label: { vi: "4: nhóm", en: "4: group" }, note: { vi: "chỉ đọc", en: "read only" } },
                { label: { vi: "0: người khác", en: "0: others" }, note: { vi: "không có quyền", en: "no access" } },
              ],
            },
          },
          points: [
            {
              vi: "File chứa secret để `chmod 600`, chủ là user chạy app.",
              en: "Files with secrets get `chmod 600` and belong to the app user.",
            },
            {
              vi: "Thư mục phải có quyền x thì mới `cd` vào được.",
              en: "A directory needs x before you can `cd` into it.",
            },
            {
              vi: "Gặp Permission denied thì sửa chủ sở hữu bằng `chown`.",
              en: "On Permission denied, fix the owner with `chown`.",
            },
          ],
        },
        {
          id: "cron-vs-timer",
          title: { vi: "Chạy việc định kỳ: cron và systemd timer", en: "Scheduled jobs: cron vs systemd timer" },
          key: {
            vi: "cron đủ cho việc đơn giản; systemd timer có sẵn log và chạy bù khi lỡ.",
            en: "cron is enough for simple jobs; systemd timers add logs and catch up on missed runs.",
          },
          points: [
            {
              vi: "cron có PATH rất ngắn, nên viết đường dẫn tuyệt đối.",
              en: "cron has a very short PATH, so write absolute paths.",
            },
            {
              vi: "Dùng `flock` để cron không chạy chồng lên lần trước.",
              en: "Use `flock` to keep a cron job from overlapping its previous run.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "cron", "systemd timer"],
            rows: [
              ["Log", { vi: "tự ghi hoặc mail", en: "DIY or mail" }, "journalctl"],
              [
                { vi: "Máy tắt lúc tới giờ", en: "Off at run time" },
                { vi: "bỏ lỡ", en: "skipped" },
                { vi: "chạy bù (`Persistent=true`)", en: "catch-up run (`Persistent=true`)" },
              ],
              [
                { vi: "Lần trước chưa xong", en: "Previous run still going" },
                { vi: "chạy chồng", en: "runs overlap" },
                { vi: "không chạy chồng", en: "no overlap" },
              ],
            ],
          },
        },
        {
          id: "https-proxy",
          title: { vi: "HTTPS với Nginx hoặc Caddy", en: "HTTPS with Nginx or Caddy" },
          key: {
            vi: "Reverse proxy giữ chứng chỉ TLS và chuyển request vào app đang nghe ở localhost.",
            en: "The reverse proxy holds the TLS certificate and forwards requests to the app on localhost.",
          },
          points: [
            {
              vi: "Caddy tự xin và gia hạn chứng chỉ; Nginx cần thêm certbot.",
              en: "Caddy gets and renews certificates itself; Nginx needs certbot.",
            },
            {
              vi: "Let's Encrypt đã ngừng gửi email nhắc hạn, phải tự giám sát.",
              en: "Let's Encrypt no longer emails expiry reminders, so monitor it yourself.",
            },
            {
              vi: "Đặt `server.forward-headers-strategy` để Spring đọc header `X-Forwarded-Proto`.",
              en: "Set `server.forward-headers-strategy` so Spring reads `X-Forwarded-Proto`.",
            },
          ],
          hook: {
            vi: "Thiếu cấu hình đó, app tưởng request là HTTP nên redirect sai hoặc lặp vô hạn.",
            en: "Without that setting the app thinks requests are HTTP and redirects wrongly or in a loop.",
          },
          art: {
            kind: "flow",
            steps: [
              { vi: "Trình duyệt gửi HTTPS", en: "Browser sends HTTPS" },
              { vi: "Nginx hoặc Caddy ở cổng 443 giải mã TLS", en: "Nginx or Caddy on port 443 decrypts TLS" },
              { vi: "App nhận HTTP ở `127.0.0.1:8080`", en: "The app receives HTTP on `127.0.0.1:8080`" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Chạy Spring Boot như một service trên Linux thế nào?",
            en: "How do you run Spring Boot as a Linux service?",
          },
          a: {
            vi: "Em viết một file unit systemd, cho app chạy bằng user riêng và đặt `Restart=on-failure`. Sau đó em chạy `systemctl enable --now` để app lên cùng máy, và xem log bằng `journalctl -u app`.",
            en: "I write a systemd unit that runs the app as its own user with `Restart=on-failure`. Then `systemctl enable --now` starts it now and at boot, and I read logs with `journalctl -u app`.",
          },
          question: { topic: "devops", slug: "spring-boot-systemd-service" },
        },
        {
          q: {
            vi: "Server chậm hoặc app không lên, kiểm tra gì trước?",
            en: "The server is slow or the app won't start. What do you check first?",
          },
          a: {
            vi: "Em xem đĩa bằng `df -h` trước vì đầy đĩa gây lỗi ở nhiều nơi. Tiếp theo là RAM và CPU bằng `free -h`, `top`, rồi cổng bằng `ss -ltnp`, cuối cùng đọc log của app.",
            en: "I check the disk with `df -h` first, because a full disk breaks many things. Then memory and CPU with `free -h` and `top`, ports with `ss -ltnp`, and finally the app logs.",
          },
          question: { topic: "devops", slug: "linux-server-troubleshooting-disk-cpu-port" },
        },
        {
          q: {
            vi: "Bảo vệ SSH trên VPS thế nào?",
            en: "How do you harden SSH on a VPS?",
          },
          a: {
            vi: "Em tắt đăng nhập bằng mật khẩu và tắt đăng nhập root, chỉ dùng SSH key. Em dùng ufw để chỉ mở cổng cần thiết và fail2ban để chặn IP thử đăng nhập nhiều lần.",
            en: "I turn off password and root logins and use SSH keys only. ufw opens just the ports I need, and fail2ban bans IPs that keep trying to log in.",
          },
          question: { topic: "devops", slug: "ssh-hardening-ufw-fail2ban" },
        },
      ],
      recall: [
        {
          vi: "`Restart=on-failure` giúp systemd chạy lại app khi lỗi.",
          en: "`Restart=on-failure` makes systemd restart a failed app.",
        },
        { vi: "Xem log trực tiếp bằng `journalctl -u app -f`.", en: "Follow logs with `journalctl -u app -f`." },
        {
          vi: "Kiểm tra đĩa, RAM, CPU, cổng, rồi đọc log.",
          en: "Check disk, memory, CPU and ports, then read logs.",
        },
        {
          vi: "Cho phép OpenSSH trước khi bật ufw.",
          en: "Allow OpenSSH before enabling ufw.",
        },
        { vi: "Lỗi quyền file thì dùng `chown`, tránh `chmod 777`.", en: "Fix permission errors with `chown`, avoid `chmod 777`." },
        {
          vi: "Chứng chỉ TLS cần tự gia hạn và giám sát.",
          en: "TLS certificates need automatic renewal and monitoring.",
        },
      ],
    },
    {
      id: "kubernetes",
      title: { vi: "Kubernetes cơ bản", en: "Kubernetes basics" },
      topics: ["devops"],
      picture: "kubernetes",
      blocks: [
        {
          id: "compose-to-k8s",
          title: { vi: "Kubernetes khác Docker Compose thế nào", en: "Kubernetes vs Docker Compose" },
          key: {
            vi: "Kubernetes chạy container trên nhiều máy, luôn đưa hệ thống về trạng thái đã khai báo.",
            en: "Kubernetes runs containers across many machines and keeps bringing the system back to the declared state.",
          },
          points: [
            {
              vi: "Khai báo 3 bản mà mất 1, Kubernetes tự tạo bản mới.",
              en: "Declare 3 replicas and lose 1, and Kubernetes creates a new one.",
            },
          ],
          art: {
            kind: "table",
            head: ["Docker Compose", "Kubernetes"],
            rows: [
              ["container", "Pod"],
              ["replicas, restart", "Deployment"],
              [
                { vi: "tên service", en: "service name" },
                { vi: "Service (DNS nội bộ)", en: "Service (internal DNS)" },
              ],
              [{ vi: "Nginx làm proxy", en: "Nginx as a proxy" }, "Ingress / Gateway API"],
              [".env", "ConfigMap / Secret"],
              ["volume", "PersistentVolumeClaim"],
              ["healthcheck", "probes"],
              [{ vi: "blue-green làm tay", en: "manual blue-green" }, "rolling update"],
              [{ vi: "script rollback", en: "rollback script" }, "kubectl rollout undo"],
            ],
          },
        },
        {
          id: "pod-deployment-service",
          title: { vi: "Pod, Deployment và Service", en: "Pod, Deployment and Service" },
          key: {
            vi: "Pod chạy container, Deployment giữ đủ số Pod, Service cho một địa chỉ ổn định.",
            en: "A Pod runs containers, a Deployment keeps enough Pods, a Service gives a stable address.",
          },
          points: [
            {
              vi: "Pod mới có IP mới, nên phải gọi qua Service.",
              en: "A new Pod gets a new IP, so call it through the Service.",
            },
            {
              vi: "Service tìm Pod theo label; sai label thì không có endpoint.",
              en: "A Service finds Pods by label; a wrong label leaves it with no endpoints.",
            },
            {
              vi: "Khác namespace thì gọi `app.prod`, cùng namespace chỉ cần `app`.",
              en: "From another namespace call `app.prod`; in the same one, just `app`.",
            },
          ],
          hook: {
            vi: "`kubectl apply -f app.yaml` để khai báo, `kubectl get pods -o wide` để xem Pod ở node nào, `kubectl port-forward svc/app 8080:80` để gọi thử.",
            en: "`kubectl apply -f app.yaml` declares it, `kubectl get pods -o wide` shows each Pod's node, `kubectl port-forward svc/app 8080:80` lets you try it.",
          },
          art: {
            kind: "tree",
            root: {
              label: "Deployment app",
              note: "replicas: 3",
              children: [
                {
                  label: "ReplicaSet",
                  note: { vi: "giữ đủ 3 Pod", en: "keeps 3 Pods running" },
                  children: [
                    { label: "Pod", note: "10.0.1.7, app=shop" },
                    { label: "Pod", note: "10.0.2.4, app=shop" },
                    { label: "Pod", note: "10.0.3.9, app=shop" },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "probes",
          title: { vi: "Readiness, liveness và startup probe", en: "Readiness, liveness and startup probes" },
          key: {
            vi: "Readiness lỗi thì Pod ngừng nhận traffic, liveness lỗi thì container bị restart.",
            en: "When readiness fails the Pod stops getting traffic; when liveness fails the container restarts.",
          },
          points: [
            {
              vi: "Liveness kiểm tra DB thì DB chậm làm mọi Pod restart.",
              en: "If liveness checks the DB, a slow DB restarts every Pod.",
            },
            {
              vi: "Startup probe hoãn hai probe kia tới khi app khởi động xong.",
              en: "A startup probe holds the other two back until the app has started.",
            },
            {
              vi: "Actuator có sẵn hai endpoint, Spring Boot 4 bật mặc định.",
              en: "Actuator provides both endpoints, on by default in Spring Boot 4.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Readiness",
                items: [
                  { vi: "App nhận request được chưa?", en: "Can the app take requests yet?" },
                  { vi: "Lỗi: Service ngừng gửi traffic tới Pod", en: "Fails: the Service stops sending traffic" },
                  "`/actuator/health/readiness`",
                ],
              },
              {
                name: "Liveness",
                items: [
                  { vi: "App có bị treo không?", en: "Is the app stuck?" },
                  { vi: "Lỗi: kubelet restart container", en: "Fails: the kubelet restarts the container" },
                  "`/actuator/health/liveness`",
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "requests-limits",
          title: { vi: "Requests và limits cho app Java", en: "Requests and limits for a Java app" },
          key: {
            vi: "Scheduler dùng requests để chọn node; limits là mức tối đa container được dùng.",
            en: "The scheduler uses requests to pick a node; limits are the most a container may use.",
          },
          points: [
            {
              vi: "Vượt limit RAM thì container bị kill, vượt CPU thì chạy chậm.",
              en: "Over the memory limit the container is killed; over CPU it is throttled.",
            },
            {
              vi: "Limit CPU thấp làm app Spring Boot khởi động rất chậm.",
              en: "A low CPU limit makes a Spring Boot app start very slowly.",
            },
            {
              vi: "HPA tính % CPU theo requests, thiếu requests thì không scale được.",
              en: "HPA measures CPU % against requests; without requests it can't scale.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "requests: { memory: 1Gi, cpu: 500m }" },
              { code: "limits: { memory: 1Gi }", note: { vi: "vượt là OOMKilled, exit 137", en: "exceed it: OOMKilled, exit 137" } },
              { code: "averageUtilization: 70", note: { vi: "HPA: % của CPU request", en: "HPA: % of the CPU request" } },
            ],
          },
        },
        {
          id: "configmap-secret",
          title: { vi: "ConfigMap và Secret", en: "ConfigMap and Secret" },
          key: {
            vi: "ConfigMap chứa cấu hình thường, Secret chứa mật khẩu nhưng chỉ encode base64.",
            en: "A ConfigMap holds plain config; a Secret holds passwords but is only base64-encoded.",
          },
          points: [
            {
              vi: "Bật mã hoá etcd và dùng RBAC giới hạn người đọc Secret.",
              en: "Enable etcd encryption and use RBAC to limit who reads Secrets.",
            },
            {
              vi: "Đổi ConfigMap nạp bằng biến môi trường thì phải restart Pod.",
              en: "Changing a ConfigMap used as env vars needs a Pod restart.",
            },
            {
              vi: "ConfigMap mount thành file tự cập nhật, trừ khi dùng `subPath`.",
              en: "A ConfigMap mounted as files updates itself, unless you use `subPath`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "ConfigMap",
                items: [
                  { vi: "URL, log level, cờ tính năng", en: "URLs, log level, feature flags" },
                  "`LOG_LEVEL: info`",
                  { vi: "Lưu dạng chữ thường", en: "Stored as plain text" },
                ],
              },
              {
                name: "Secret",
                items: [
                  { vi: "Mật khẩu, token, chứng chỉ", en: "Passwords, tokens, certificates" },
                  "`DB_PASSWORD: c2VjcmV0`",
                  { vi: "Giải mã base64 ra ngay `secret`", en: "Base64 decodes straight to `secret`" },
                ],
              },
            ],
          },
        },
        {
          id: "exposing",
          title: { vi: "ClusterIP, NodePort, LoadBalancer và Ingress", en: "ClusterIP, NodePort, LoadBalancer and Ingress" },
          key: {
            vi: "Một Ingress đưa request tới nhiều Service theo host và path, đỡ tốn load balancer.",
            en: "One Ingress routes requests to many Services by host and path, saving load balancers.",
          },
          points: [
            {
              vi: "Ingress chỉ có tác dụng khi cluster đã cài ingress controller.",
              en: "An Ingress does nothing until the cluster has an ingress controller.",
            },
            {
              vi: "ingress-nginx đã ngừng bảo trì từ 3/2026, nên chuyển sang Gateway API.",
              en: "ingress-nginx was retired in March 2026; Gateway API is the way forward.",
            },
            {
              vi: "TLS thường giải mã ở Ingress, chứng chỉ do cert-manager cấp.",
              en: "TLS usually ends at the Ingress, with certificates from cert-manager.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Ingress", note: { vi: "một cổng HTTP(S) cho nhiều Service", en: "one HTTP(S) entry for many Services" } },
              { label: "LoadBalancer", note: { vi: "LB của cloud, mỗi Service một cái", en: "a cloud LB, one per Service" } },
              { label: "NodePort", note: { vi: "IP của node, cổng 30000–32767", en: "a node's IP, port 30000–32767" } },
              { label: "ClusterIP", note: { vi: "chỉ gọi được từ trong cluster", en: "reachable only inside the cluster" } },
            ],
          },
          wide: true,
        },
        {
          id: "rolling-update",
          title: { vi: "Rolling update và rollback", en: "Rolling updates and rollback" },
          key: {
            vi: "Deployment thay Pod cũ bằng Pod mới từng ít một, dựa vào readiness của Pod mới.",
            en: "A Deployment swaps old Pods for new ones a few at a time, based on the new Pods' readiness.",
          },
          points: [
            {
              vi: "`maxSurge` là số Pod được thêm, `maxUnavailable` là số được thiếu.",
              en: "`maxSurge` is how many extra Pods are allowed, `maxUnavailable` how many may be missing.",
            },
            {
              vi: "Cả hai mặc định 25%; đặt `maxUnavailable: 0` để luôn đủ Pod.",
              en: "Both default to 25%; set `maxUnavailable: 0` to keep full capacity.",
            },
            {
              vi: "Thiếu readiness probe hoặc graceful shutdown thì request bị lỗi khi deploy.",
              en: "Without a readiness probe or graceful shutdown, requests fail during a deploy.",
            },
          ],
          hook: {
            vi: "`kubectl set image` để đổi tag, `kubectl rollout status` để chờ xong, `kubectl rollout undo` để về bản trước.",
            en: "`kubectl set image` changes the tag, `kubectl rollout status` waits for it, `kubectl rollout undo` goes back.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Ban đầu", en: "Start" }, items: ["v1", "v1", "v1"] },
              { label: { vi: "Thêm Pod mới", en: "Add a new Pod" }, items: ["v1", "v1", "v1", { vi: "v2 chưa ready", en: "v2 not ready" }] },
              { label: { vi: "v2 ready, bớt v1", en: "v2 ready, drop a v1" }, items: ["v1", "v1", "v2"] },
              { label: { vi: "Xong", en: "Done" }, items: ["v2", "v2", "v2"] },
            ],
          },
        },
        {
          id: "debug-pods",
          title: { vi: "Debug Pod lỗi: CrashLoopBackOff, ImagePullBackOff", en: "Debugging Pods: CrashLoopBackOff, ImagePullBackOff" },
          key: {
            vi: "Em xem `kubectl describe pod` trước, rồi đọc log lần chạy trước bằng `--previous`.",
            en: "I read `kubectl describe pod` first, then the previous run's logs with `--previous`.",
          },
          points: [
            {
              vi: "CrashLoopBackOff là container liên tục thoát, thời gian chờ restart tăng dần.",
              en: "CrashLoopBackOff means the container keeps exiting, with growing waits between restarts.",
            },
            {
              vi: "ImagePullBackOff là sai tên, sai tag hoặc thiếu quyền kéo image.",
              en: "ImagePullBackOff means a wrong name, a wrong tag or no permission to pull.",
            },
            {
              vi: "Pod Pending thường do không node nào đủ RAM hoặc CPU.",
              en: "A Pending Pod usually means no node has enough memory or CPU.",
            },
          ],
          hook: {
            vi: "Exit code 137 là bị kill, thường do hết RAM; exit code 1 là app tự thoát vì lỗi.",
            en: "Exit code 137 means it was killed, often for memory; exit code 1 means the app quit on an error.",
          },
          art: {
            kind: "code",
            lines: [
              { code: "kubectl describe pod app-7d9f", note: "Last State, Reason, Events" },
              { code: "kubectl logs app-7d9f --previous", note: { vi: "log của container vừa thoát", en: "logs from before the crash" } },
              { code: "kubectl get events --sort-by=.lastTimestamp", note: { vi: "sự kiện mới nhất trong namespace", en: "latest events in the namespace" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Readiness và liveness probe khác nhau thế nào?",
            en: "Readiness vs liveness probe?",
          },
          a: {
            vi: "Readiness trả lời Pod đã nhận request được chưa, lỗi thì Service bỏ Pod đó ra khỏi danh sách nhận traffic. Liveness trả lời app có bị treo không, lỗi thì kubelet restart container.",
            en: "Readiness tells whether the Pod can take requests; if it fails, the Service stops sending it traffic. Liveness tells whether the app is stuck; if it fails, the kubelet restarts the container.",
          },
          question: { topic: "devops", slug: "kubernetes-readiness-liveness-probes" },
        },
        {
          q: {
            vi: "Pod Spring Boot bị CrashLoopBackOff, debug thế nào?",
            en: "A Spring Boot Pod is in CrashLoopBackOff. How do you debug it?",
          },
          a: {
            vi: "Em chạy `kubectl describe pod` để xem Reason và exit code, rồi `kubectl logs --previous` để đọc lỗi trước khi container thoát. Reason là OOMKilled thì em xem lại RAM, exit code 1 thì thường do cấu hình sai hoặc không kết nối được database.",
            en: "I run `kubectl describe pod` for the Reason and exit code, then `kubectl logs --previous` for the error before the container exited. OOMKilled points to memory; exit code 1 usually means bad configuration or no database connection.",
          },
          question: { topic: "devops", slug: "jvm-container-crashloop-oomkilled-debug" },
        },
        {
          q: {
            vi: "Rolling update và rollback trong Kubernetes chạy thế nào?",
            en: "How do rolling updates and rollbacks work in Kubernetes?",
          },
          a: {
            vi: "Deployment tạo ReplicaSet mới và thay Pod dần theo `maxSurge`, `maxUnavailable`. Pod mới không ready thì quá trình dừng lại nhưng không tự rollback, em phải chạy `kubectl rollout undo` để quay về ReplicaSet cũ.",
            en: "The Deployment creates a new ReplicaSet and replaces Pods within `maxSurge` and `maxUnavailable`. If new Pods never become ready it stalls but doesn't roll back by itself, so I run `kubectl rollout undo` to return to the old ReplicaSet.",
          },
          question: { topic: "devops", slug: "kubernetes-rolling-update-rollback" },
        },
      ],
      recall: [
        {
          vi: "Compose chạy một máy, Kubernetes chạy nhiều máy.",
          en: "Compose runs on one host, Kubernetes on many.",
        },
        { vi: "Gọi app qua Service vì IP của Pod thay đổi.", en: "Call apps through a Service because Pod IPs change." },
        { vi: "Readiness lỗi thì ngắt traffic, liveness lỗi thì restart.", en: "Failed readiness cuts traffic; failed liveness restarts." },
        { vi: "Liveness probe không được kiểm tra database.", en: "The liveness probe must not check the database." },
        { vi: "Vượt limit RAM thì OOMKilled, exit code 137.", en: "Over the memory limit: OOMKilled, exit code 137." },
        { vi: "Secret chỉ encode base64, ai đọc được cũng giải được.", en: "A Secret is only base64; anyone who reads it can decode it." },
      ],
    },
    {
      id: "aws-core",
      title: { vi: "Các dịch vụ AWS cơ bản", en: "Core AWS services" },
      topics: ["devops"],
      picture: "aws",
      blocks: [
        {
          id: "ec2",
          title: { vi: "EC2: máy ảo trên AWS", en: "EC2: virtual machines" },
          key: {
            vi: "EC2 là máy ảo trả tiền theo thời gian chạy, thường dùng ổ đĩa mạng EBS.",
            en: "EC2 is a virtual machine billed while it runs, usually with a network disk called EBS.",
          },
          points: [
            {
              vi: "Stop rồi start làm đổi IP public, trừ khi gắn Elastic IP.",
              en: "Stop then start changes the public IP, unless you attach an Elastic IP.",
            },
            {
              vi: "Muốn đổi loại máy phải stop instance rồi start lại.",
              en: "To change the instance type, stop the instance and start it again.",
            },
            {
              vi: "Instance đã stop vẫn bị tính tiền ổ EBS.",
              en: "A stopped instance still pays for its EBS volumes.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Đặc điểm", en: "Notes" }],
            rows: [
              [{ vi: "Họ máy", en: "Families" }, { vi: "t tăng CPU tạm thời, m cân bằng, c nhiều CPU, r nhiều RAM", en: "t burstable, m balanced, c CPU, r memory" }],
              ["EBS", { vi: "còn khi stop; ổ root mặc định xoá khi terminate", en: "survives stop; the root volume is deleted on terminate by default" }],
              ["Snapshot", { vi: "backup tăng dần, chép được sang region khác", en: "incremental backup, copyable to another region" }],
              ["Elastic IP", { vi: "IP cố định; IPv4 public nào cũng tính tiền", en: "a fixed IP; every public IPv4 is billed" }],
            ],
          },
        },
        {
          id: "vpc",
          title: { vi: "VPC, subnet, Security Group và NACL", en: "VPC, subnets, Security Groups and NACLs" },
          key: {
            vi: "VPC là mạng riêng; subnet public có route tới Internet Gateway, subnet private thì không.",
            en: "A VPC is your private network; public subnets route to an Internet Gateway, private ones don't.",
          },
          points: [
            {
              vi: "App ở subnet private ra Internet qua NAT Gateway, có tính phí.",
              en: "Apps in a private subnet reach the Internet through a paid NAT Gateway.",
            },
            {
              vi: "EC2 không vào được RDS thì kiểm tra Security Group trước.",
              en: "If EC2 can't reach RDS, check the Security Groups first.",
            },
          ],
          hook: {
            vi: "Security Group gắn vào ENI của instance, stateful, chỉ có allow. NACL gắn vào subnet, stateless nên phải mở cả chiều về, có deny và xét theo số thứ tự.",
            en: "A Security Group sits on an instance's ENI, is stateful and only allows. A NACL sits on the subnet, is stateless so return ports must be opened too, can deny, and is read by rule number.",
          },
          art: {
            kind: "tree",
            root: {
              label: "VPC 10.0.0.0/16",
              children: [
                {
                  label: { vi: "Subnet public", en: "Public subnet" },
                  note: { vi: "có route tới Internet Gateway", en: "routes to an Internet Gateway" },
                  children: [
                    { label: "Load balancer", note: { vi: "nhận request từ Internet", en: "takes requests from the Internet" } },
                    { label: "NAT Gateway", note: { vi: "cho subnet private đi ra", en: "lets private subnets out" } },
                  ],
                },
                {
                  label: { vi: "Subnet private", en: "Private subnet" },
                  note: { vi: "Internet không gọi thẳng vào được", en: "not reachable from the Internet" },
                  children: [
                    { label: "App", note: { vi: "chỉ nhận từ load balancer", en: "accepts only the load balancer" } },
                    { label: "RDS", note: { vi: "chỉ nhận từ Security Group của app", en: "accepts only the app's Security Group" } },
                  ],
                },
              ],
            },
          },
          wide: true,
        },
        {
          id: "iam-apps",
          title: { vi: "IAM role cho ứng dụng", en: "IAM roles for applications" },
          key: {
            vi: "Ứng dụng trên AWS dùng IAM role để lấy credentials tạm, không lưu access key.",
            en: "Applications on AWS use an IAM role for temporary credentials and store no access keys.",
          },
          points: [
            {
              vi: "EC2 nhận role qua instance profile, ECS nhận qua task role.",
              en: "EC2 gets its role from an instance profile, ECS from a task role.",
            },
            {
              vi: "Bắt buộc IMDSv2 để lỗi SSRF khó lấy được credentials.",
              en: "Require IMDSv2 so an SSRF bug can't easily steal the credentials.",
            },
            {
              vi: "Người dùng nên đăng nhập qua IAM Identity Center thay IAM user.",
              en: "People should sign in through IAM Identity Center rather than IAM users.",
            },
          ],
          hook: {
            vi: "AWS SDK tự tìm credentials của role, code không cần khai key.",
            en: "The AWS SDK finds the role's credentials itself, so the code declares no keys.",
          },
          art: {
            kind: "lanes",
            lanes: [{ vi: "App trên EC2", en: "App on EC2" }, "AWS"],
            steps: [
              { lane: 0, text: { vi: "SDK hỏi IMDSv2 để lấy credentials", en: "the SDK asks IMDSv2 for credentials" }, to: true },
              { lane: 1, text: { vi: "trả credentials tạm của role", en: "returns the role's temporary credentials" }, to: true },
              { lane: 0, text: { vi: "gọi S3 bằng credentials tạm", en: "calls S3 with those credentials" }, to: true },
              { lane: 1, text: { vi: "policy của role cho phép: trả file", en: "the role's policy allows it: returns the file" }, to: true },
            ],
          },
        },
        {
          id: "s3",
          title: { vi: "S3: lưu file và presigned URL", en: "S3: file storage and presigned URLs" },
          key: {
            vi: "S3 lưu file dạng object theo bucket và key, dung lượng gần như không giới hạn.",
            en: "S3 stores files as objects by bucket and key, with practically unlimited space.",
          },
          points: [
            {
              vi: "Để bucket private, chia sẻ file bằng presigned URL có hạn.",
              en: "Keep the bucket private and share files through expiring presigned URLs.",
            },
            {
              vi: "URL ký bằng role hết hạn sớm khi credentials tạm hết hạn.",
              en: "A URL signed with a role dies early when its temporary credentials expire.",
            },
            {
              vi: "File lớn nên upload thẳng lên S3 bằng multipart upload.",
              en: "Large files should go straight to S3 with a multipart upload.",
            },
          ],
          hook: {
            vi: "Bucket mới bật sẵn Block Public Access; đừng tắt nếu không làm trang web tĩnh công khai.",
            en: "New buckets have Block Public Access on; leave it on unless you host a public static site.",
          },
          art: {
            kind: "flow",
            steps: [
              { vi: "S3 Standard: file mới, đọc nhiều", en: "S3 Standard: new, often read" },
              { vi: "Standard-IA: sau 30 ngày, ít đọc", en: "Standard-IA: after 30 days, rarely read" },
              { vi: "Glacier: lưu trữ lâu dài", en: "Glacier: long-term archive" },
              { vi: "Lifecycle rule xoá file hết hạn", en: "A lifecycle rule deletes expired files" },
            ],
          },
        },
        {
          id: "rds",
          title: { vi: "RDS: Multi-AZ và read replica", en: "RDS: Multi-AZ and read replicas" },
          key: {
            vi: "RDS là database do AWS lo backup, vá lỗi và failover; mình lo schema, query.",
            en: "RDS is a database where AWS handles backups, patching and failover; schema and queries are ours.",
          },
          points: [
            {
              vi: "Đọc replica ngay sau khi ghi có thể ra dữ liệu cũ.",
              en: "Reading a replica right after a write may return old data.",
            },
            {
              vi: "Failover xong endpoint không đổi, app chỉ cần kết nối lại.",
              en: "After a failover the endpoint stays the same; the app just reconnects.",
            },
            {
              vi: "JVM cache DNS lâu có thể khiến app vẫn gọi máy cũ.",
              en: "Long DNS caching in the JVM can keep the app calling the old machine.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "RDS primary",
              note: { vi: "nhận mọi lệnh ghi", en: "takes every write" },
              children: [
                {
                  label: { vi: "Multi-AZ, một standby", en: "Multi-AZ, one standby" },
                  note: { vi: "AZ khác, sao chép đồng bộ, tự failover, không đọc được", en: "another AZ, synchronous copy, automatic failover, not readable" },
                },
                { label: "Read replica", note: { vi: "sao chép bất đồng bộ, đọc được để chia tải", en: "asynchronous copy, readable to spread the load" } },
              ],
            },
          },
        },
        {
          id: "ecs-eks",
          title: { vi: "Chọn ECS Fargate hay EKS", en: "ECS Fargate vs EKS" },
          key: {
            vi: "ECS Fargate chạy container không cần quản lý máy; EKS là Kubernetes do AWS vận hành.",
            en: "ECS Fargate runs containers with no servers to manage; EKS is Kubernetes with an AWS-run control plane.",
          },
          points: [
            {
              vi: "Cả hai đều chạy image lấy từ registry như Amazon ECR.",
              en: "Both run images pulled from a registry such as Amazon ECR.",
            },
            {
              vi: "EKS cũng chạy được Pod trên Fargate, không cần quản lý node.",
              en: "EKS can also run Pods on Fargate, with no nodes to manage.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "ECS Fargate",
                items: [
                  { vi: "Hợp với nhóm nhỏ, vài service", en: "Fits a small team with a few services" },
                  { vi: "Dùng API riêng của AWS", en: "Uses AWS's own API" },
                  { vi: "Không có cluster Kubernetes phải nâng cấp", en: "No Kubernetes cluster to upgrade" },
                ],
              },
              {
                name: "EKS",
                items: [
                  { vi: "Hợp khi cần Helm, Argo CD, nhiều cloud", en: "Fits when you need Helm, Argo CD, several clouds" },
                  { vi: "Dùng API của Kubernetes", en: "Uses the Kubernetes API" },
                  { vi: "Phải nâng Kubernetes và add-on định kỳ", en: "Kubernetes and add-ons need regular upgrades" },
                ],
              },
            ],
          },
        },
        {
          id: "cloudwatch",
          title: { vi: "CloudWatch: log, metric và alarm", en: "CloudWatch: logs, metrics and alarms" },
          key: {
            vi: "CloudWatch thu log, metric và gửi cảnh báo khi metric vượt ngưỡng.",
            en: "CloudWatch collects logs and metrics and raises alarms when a metric crosses a threshold.",
          },
          points: [
            {
              vi: "Log group mặc định giữ log mãi mãi, nên phải đặt retention.",
              en: "Log groups keep logs forever by default, so set a retention period.",
            },
            {
              vi: "Muốn có metric RAM và đĩa của EC2 phải cài CloudWatch agent.",
              en: "EC2 memory and disk metrics need the CloudWatch agent.",
            },
            {
              vi: "Nên đặt alarm cho lỗi 5xx, latency p99, số kết nối DB.",
              en: "Set alarms for 5xx errors, p99 latency and DB connections.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "Metric: số lỗi 5xx mỗi phút", en: "Metric: 5xx errors per minute" },
              { vi: "Alarm: vượt ngưỡng", en: "Alarm: over the threshold" },
              "SNS topic",
              { vi: "Email, Slack hoặc người trực", en: "Email, Slack or the on-call person" },
            ],
          },
        },
        {
          id: "route53",
          title: { vi: "Route 53: DNS, alias và TTL", en: "Route 53: DNS, alias records and TTL" },
          key: {
            vi: "Route 53 là dịch vụ DNS, trỏ tên miền tới IP, load balancer hoặc CloudFront.",
            en: "Route 53 is a DNS service that points names at IPs, load balancers or CloudFront.",
          },
          points: [
            {
              vi: "Tên miền gốc như `example.com` dùng được alias, không dùng được CNAME.",
              en: "A root domain like `example.com` can use an alias record but not a CNAME.",
            },
            {
              vi: "TTL là thời gian client được cache kết quả DNS.",
              en: "TTL is how long clients may cache a DNS answer.",
            },
            {
              vi: "Trước khi chuyển server, hạ TTL và giữ máy cũ chạy thêm.",
              en: "Before moving servers, lower the TTL and keep the old machine running a while.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["DNS resolver", "Route 53"],
            steps: [
              { lane: 0, text: { vi: "hỏi IP của `example.com`", en: "asks for the IP of `example.com`" }, to: true },
              { lane: 1, text: { vi: "trả 203.0.113.10, TTL 300 giây", en: "answers 203.0.113.10, TTL 300 seconds" }, to: true },
              { lane: 0, text: { vi: "trong 300 giây: dùng IP đã cache", en: "for 300 seconds: uses the cached IP" } },
              { lane: 0, text: { vi: "hết TTL: hỏi lại", en: "TTL over: asks again" }, to: true },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "VPC, subnet và security group là gì?",
            en: "What are a VPC, subnets and security groups?",
          },
          a: {
            vi: "VPC là mạng riêng của mình trên AWS, subnet là phần nhỏ của VPC nằm trong một AZ. Em đặt load balancer ở subnet public, app và database ở subnet private. Security Group là firewall stateful gắn vào từng instance.",
            en: "A VPC is our private network on AWS, and a subnet is a slice of it inside one AZ. I put the load balancer in public subnets and the app and database in private ones. A Security Group is a stateful firewall attached to each instance.",
          },
          question: { topic: "devops", slug: "aws-vpc-subnet-security-group" },
        },
        {
          q: {
            vi: "RDS Multi-AZ và read replica khác nhau thế nào?",
            en: "RDS Multi-AZ vs read replica?",
          },
          a: {
            vi: "Multi-AZ sao chép đồng bộ sang một máy dự phòng ở AZ khác để tự failover khi máy chính hỏng. Read replica sao chép bất đồng bộ để chia bớt truy vấn đọc, nên dữ liệu có thể trễ một chút.",
            en: "Multi-AZ replicates synchronously to a standby in another AZ and fails over automatically when the primary dies. A read replica copies asynchronously to take read queries off the primary, so its data can lag slightly.",
          },
          question: { topic: "devops", slug: "aws-rds-multi-az-vs-read-replica" },
        },
        {
          q: {
            vi: "Chọn ECS Fargate, EKS hay Lambda?",
            en: "ECS Fargate, EKS or Lambda?",
          },
          a: {
            vi: "Với API Spring Boot chạy liên tục, em chọn ECS Fargate vì không phải quản lý máy. Em chọn EKS khi công ty đã dùng Kubernetes, và Lambda cho việc ngắn theo sự kiện, tối đa 15 phút mỗi lần chạy.",
            en: "For a Spring Boot API that runs all the time I pick ECS Fargate, because there are no servers to manage. I pick EKS when the company already uses Kubernetes, and Lambda for short event-driven work, up to 15 minutes per run.",
          },
          question: { topic: "devops", slug: "aws-ecs-fargate-vs-eks-vs-lambda" },
        },
      ],
      recall: [
        {
          vi: "Elastic IP giữ nguyên IP khi stop rồi start.",
          en: "An Elastic IP stays the same across stop and start.",
        },
        { vi: "Security Group là stateful, NACL là stateless.", en: "Security Groups are stateful, NACLs stateless." },
        { vi: "App lấy quyền qua IAM role, không dùng key.", en: "Apps get permissions from an IAM role, not keys." },
        { vi: "Bucket S3 để private, chia sẻ bằng presigned URL.", en: "Keep S3 buckets private; share with presigned URLs." },
        { vi: "Multi-AZ để failover, read replica để chia tải đọc.", en: "Multi-AZ for failover, read replicas for read load." },
        { vi: "Log group của CloudWatch phải đặt retention.", en: "Set retention on CloudWatch log groups." },
      ],
    },
    {
      id: "network-db-monitoring",
      title: { vi: "Debug mạng, backup database, giám sát, Ansible", en: "Network debugging, DB backups, monitoring, Ansible" },
      topics: ["devops"],
      picture: "database",
      blocks: [
        {
          id: "net-toolkit",
          title: { vi: "Debug mạng: DNS, TCP, TLS, HTTP", en: "Network debugging: DNS, TCP, TLS, HTTP" },
          key: {
            vi: "Khi gọi API lỗi, em kiểm tra lần lượt DNS, cổng TCP, TLS rồi HTTP.",
            en: "When an API call fails, I check DNS, the TCP port, TLS and then HTTP.",
          },
          points: [
            {
              vi: "Connection refused là không có tiến trình nào nghe ở cổng đó.",
              en: "Connection refused means nothing is listening on that port.",
            },
            {
              vi: "Connection timed out thường do firewall hoặc Security Group chặn.",
              en: "Connection timed out usually means a firewall or Security Group is blocking.",
            },
            {
              vi: "Server thiếu chứng chỉ trung gian thì Java báo lỗi PKIX.",
              en: "If the server omits its intermediate certificate, Java reports a PKIX error.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "1. DNS", note: "`dig +short api.example.com`" },
              { label: { vi: "2. Đường đi", en: "2. Route" }, note: "`mtr host`, `traceroute host`" },
              { label: "3. TCP", note: "`nc -vz host 443`, `ss -ltnp`" },
              { label: "4. TLS", note: "`openssl s_client -connect host:443 -servername host`" },
              { label: "5. HTTP", note: "`curl -v https://host/health`" },
            ],
          },
          wide: true,
        },
        {
          id: "db-dump-restore",
          title: { vi: "Backup PostgreSQL: pg_dump và point-in-time recovery", en: "PostgreSQL backup: pg_dump and point-in-time recovery" },
          key: {
            vi: "`pg_dump` chỉ khôi phục về lúc dump; muốn về thời điểm bất kỳ cần WAL.",
            en: "`pg_dump` restores only to the dump time; any other moment needs the WAL.",
          },
          points: [
            {
              vi: "Point-in-time recovery dùng một base backup cộng các file WAL.",
              en: "Point-in-time recovery uses a base backup plus the WAL files.",
            },
            {
              vi: "`pg_dump` không chứa role, cần `pg_dumpall --globals-only` để lấy.",
              en: "`pg_dump` leaves roles out; get them with `pg_dumpall --globals-only`.",
            },
            {
              vi: "MySQL dùng `mysqldump --single-transaction` để không khoá bảng InnoDB.",
              en: "On MySQL, `mysqldump --single-transaction` avoids locking InnoDB tables.",
            },
          ],
          hook: {
            vi: "`pg_dump` chạy được khi database đang có người ghi, bản dump vẫn nhất quán.",
            en: "`pg_dump` can run while the database takes writes, and the dump is still consistent.",
          },
          art: {
            kind: "code",
            lines: [
              { code: "pg_dump -Fc -d app -f app.dump", note: { vi: "định dạng custom, nén", en: "custom format, compressed" } },
              {
                code: "pg_restore -j 4 -d app_restore app.dump",
                note: { vi: "restore sang DB khác để kiểm tra", en: "restore into another DB to verify" },
              },
            ],
          },
        },
        {
          id: "db-roles-pooling",
          title: { vi: "Role database và connection pool", en: "Database roles and connection pools" },
          key: {
            vi: "App kết nối bằng role chỉ có quyền đọc ghi và dùng connection pool.",
            en: "The app connects with a role that can only read and write data, through a connection pool.",
          },
          points: [
            {
              vi: "Migration dùng role khác, vì app không cần quyền DROP.",
              en: "Migrations use another role, because the app doesn't need DROP.",
            },
            {
              vi: "Mỗi kết nối PostgreSQL là một tiến trình riêng, tốn RAM.",
              en: "Each PostgreSQL connection is its own process and costs memory.",
            },
            {
              vi: "Tổng pool của mọi instance phải nhỏ hơn `max_connections`.",
              en: "The pools of all instances together must stay below `max_connections`.",
            },
          ],
          hook: {
            vi: "`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_rw` chỉ áp cho bảng đã có; bảng mới cần `ALTER DEFAULT PRIVILEGES`.",
            en: "`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_rw` covers only existing tables; new ones need `ALTER DEFAULT PRIVILEGES`.",
          },
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "`max_connections` mặc định", en: "Default `max_connections`" }, value: 100, show: "100" },
              { label: { vi: "4 instance, `maximum-pool-size=10`", en: "4 instances, `maximum-pool-size=10`" }, value: 40, show: "40" },
              { label: { vi: "12 instance, `maximum-pool-size=10`", en: "12 instances, `maximum-pool-size=10`" }, value: 120, show: { vi: "120, vượt", en: "120, too many" } },
            ],
          },
        },
        {
          id: "backup-321",
          title: { vi: "Backup 3-2-1 và diễn tập restore", en: "3-2-1 backups and restore drills" },
          key: {
            vi: "Quy tắc 3-2-1 là 3 bản dữ liệu, 2 loại lưu trữ, 1 bản nơi khác.",
            en: "The 3-2-1 rule means 3 copies of the data, 2 kinds of storage and 1 copy off-site.",
          },
          hook: {
            vi: "File backup rỗng hoặc hỏng thường chỉ lộ ra khi restore thử.",
            en: "An empty or corrupt backup file usually shows up only when you try to restore it.",
          },
          points: [
            {
              vi: "Định kỳ restore sang DB khác, kiểm tra và đo thời gian.",
              en: "Regularly restore into another DB, check the data and time it.",
            },
            {
              vi: "S3 Object Lock giữ một bản không ai xoá được.",
              en: "S3 Object Lock keeps one copy that nobody can delete.",
            },
            {
              vi: "Đặt cảnh báo khi backup đêm qua không chạy.",
              en: "Alert when last night's backup didn't run.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              {
                label: { vi: "3 bản dữ liệu", en: "3 copies" },
                items: [
                  { vi: "database đang chạy", en: "the live database" },
                  { vi: "file dump trên ổ khác", en: "a dump on another disk" },
                  { vi: "file dump trên S3", en: "a dump in S3" },
                ],
              },
              { label: { vi: "2 loại lưu trữ", en: "2 kinds of storage" }, items: [{ vi: "ổ đĩa", en: "disk" }, "object storage"] },
              { label: { vi: "1 bản nơi khác", en: "1 copy off-site" }, items: [{ vi: "S3 ở region khác", en: "S3 in another region" }] },
            ],
          },
          wide: true,
        },
        {
          id: "server-logs",
          title: { vi: "Giới hạn log: logrotate, journald, Docker", en: "Log limits: logrotate, journald, Docker" },
          key: {
            vi: "Mọi loại log đều phải đặt giới hạn dung lượng, nếu không sẽ đầy đĩa.",
            en: "Every kind of log needs a size limit, or it will fill the disk.",
          },
          points: [
            {
              vi: "Docker mặc định không giới hạn dung lượng log của container.",
              en: "By default Docker sets no size limit on container logs.",
            },
            {
              vi: "Giới hạn trong `/etc/docker/daemon.json` chỉ áp dụng cho container tạo mới.",
              en: "Limits in `/etc/docker/daemon.json` apply only to newly created containers.",
            },
          ],
          hook: {
            vi: "`journalctl --disk-usage` và `du -sh /var/log` cho biết log đang chiếm bao nhiêu đĩa.",
            en: "`journalctl --disk-usage` and `du -sh /var/log` show how much disk the logs use.",
          },
          art: {
            kind: "table",
            head: [{ vi: "Nguồn", en: "Source" }, { vi: "Giới hạn bằng", en: "Limit with" }],
            rows: [
              ["journald", "`SystemMaxUse=1G`"],
              [{ vi: "file log của app", en: "app log files" }, { vi: "logrotate: tách file mới, nén, giữ N bản cũ", en: "logrotate: rotate, compress, keep N" }],
              ["Docker json-file", "`max-size: 10m`, `max-file: 3`"],
            ],
          },
        },
        {
          id: "alerting",
          title: { vi: "Chọn metric để đặt cảnh báo (alert)", en: "Choosing which metrics to alert on" },
          key: {
            vi: "Em đặt cảnh báo cho lỗi người dùng gặp và tài nguyên sắp hết.",
            en: "I alert on errors users see and on resources about to run out.",
          },
          points: [
            {
              vi: "Cảnh báo không cần ai xử lý thì chỉ đưa lên dashboard.",
              en: "If an alert needs no action, leave it on a dashboard.",
            },
            {
              vi: "Trên AWS dùng CloudWatch alarm, tự host dùng Prometheus và Alertmanager.",
              en: "Use CloudWatch alarms on AWS, or Prometheus and Alertmanager when self-hosting.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Đặt cảnh báo khi", en: "Alert when" },
              children: [
                {
                  label: { vi: "Người dùng đang bị ảnh hưởng", en: "Users are affected" },
                  children: [
                    { label: { vi: "Tỉ lệ 5xx tăng", en: "5xx rate rises" } },
                    { label: { vi: "Latency p95 vượt ngưỡng", en: "p95 latency over target" } },
                  ],
                },
                {
                  label: { vi: "Sắp có sự cố", en: "An incident is coming" },
                  children: [
                    { label: { vi: "Đĩa > 85%", en: "Disk > 85%" }, note: { vi: "đầy thì DB không ghi được", en: "the DB can't write to a full disk" } },
                    { label: { vi: "CPU credit (máy t) sắp hết", en: "CPU credits (t instances) low" }, note: { vi: "bị giới hạn hoặc tính thêm tiền", en: "throttled or billed extra" } },
                    { label: { vi: "Chứng chỉ còn dưới 14 ngày", en: "Certificate under 14 days" }, note: { vi: "hết hạn thì trình duyệt chặn", en: "browsers block it once expired" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "jenkins-vs-gitlab",
          title: { vi: "Jenkins và GitLab CI khác nhau thế nào", en: "Jenkins vs GitLab CI" },
          key: {
            vi: "Jenkins là server riêng phải tự bảo trì; GitLab CI có sẵn trong GitLab.",
            en: "Jenkins is a separate server you maintain yourself; GitLab CI is built into GitLab.",
          },
          points: [
            {
              vi: "Plugin Jenkins hay có lỗ hổng nên phải cập nhật đều.",
              en: "Jenkins plugins often have vulnerabilities, so update them regularly.",
            },
            {
              vi: "GitLab CI vẫn cần runner; GitLab.com có sẵn runner dùng chung.",
              en: "GitLab CI still needs runners; GitLab.com provides shared ones.",
            },
          ],
          hook: {
            vi: "Cả hai đều để file pipeline trong repo, nên thay đổi pipeline cũng được review như code.",
            en: "Both keep the pipeline file in the repo, so pipeline changes are reviewed like code.",
          },
          art: {
            kind: "compare",
            sides: [
              {
                name: "Jenkins",
                items: [
                  { vi: "Khai pipeline trong `Jenkinsfile`", en: "Pipeline in a `Jenkinsfile`" },
                  { vi: "Job chạy trên agent", en: "Jobs run on agents" },
                  { vi: "Mở rộng bằng plugin", en: "Extended with plugins" },
                ],
              },
              {
                name: "GitLab CI",
                items: [
                  { vi: "Khai pipeline trong `.gitlab-ci.yml`", en: "Pipeline in `.gitlab-ci.yml`" },
                  { vi: "Job chạy trên runner", en: "Jobs run on runners" },
                  { vi: "Dùng lại bằng `include` và component", en: "Reused with `include` and components" },
                ],
              },
            ],
          },
        },
        {
          id: "ansible",
          title: { vi: "Cấu hình server bằng Ansible", en: "Configuring servers with Ansible" },
          key: {
            vi: "Ansible cấu hình nhiều server qua SSH mà không cần cài agent lên server.",
            en: "Ansible configures many servers over SSH without installing an agent on them.",
          },
          hook: {
            vi: "Module `shell` và `command` luôn báo changed, trừ khi thêm `creates` hoặc `changed_when`.",
            en: "The `shell` and `command` modules always report changed unless you add `creates` or `changed_when`.",
          },
          points: [
            {
              vi: "Task idempotent: chạy lại lần hai thì không thay đổi gì.",
              en: "Tasks are idempotent: a second run changes nothing.",
            },
            {
              vi: "Secret mã hoá bằng `ansible-vault` thì commit lên Git được.",
              en: "Secrets encrypted with `ansible-vault` can be committed to Git.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Máy chạy Ansible", en: "Ansible machine" }, "Server"],
            steps: [
              { lane: 0, text: { vi: "task cài Nginx, gửi qua SSH", en: "task: install Nginx, sent over SSH" }, to: true },
              { lane: 1, text: { vi: "đã cài rồi: ok, không làm gì", en: "already installed: ok, nothing to do" } },
              { lane: 0, text: { vi: "task chép `nginx.conf`", en: "task: copy `nginx.conf`" }, to: true },
              { lane: 1, text: { vi: "nội dung khác: chép đè, báo changed", en: "content differs: replaced, reports changed" } },
              { lane: 1, text: { vi: "có changed nên handler restart Nginx", en: "changed, so the handler restarts Nginx" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Nên đặt alert cho cái gì?", en: "What should you alert on?" },
          a: {
            vi: "Em đặt alert cho triệu chứng người dùng gặp như tỉ lệ lỗi 5xx và latency p95. Ngoài ra em cảnh báo sớm những thứ sắp gây sự cố như đĩa gần đầy hoặc chứng chỉ sắp hết hạn. Metric khác chỉ để trên dashboard.",
            en: "I alert on symptoms users see, such as the 5xx rate and p95 latency. I also warn early about things that will cause an incident, like a nearly full disk or an expiring certificate. Other metrics stay on a dashboard.",
          },
          question: { topic: "devops", slug: "prometheus-grafana-slo-alerting" },
        },
        {
          q: { vi: "Jenkins, GitLab CI hay GitHub Actions?", en: "Jenkins, GitLab CI or GitHub Actions?" },
          a: {
            vi: "Em dùng CI có sẵn ở nơi để code: GitLab CI nếu repo ở GitLab, GitHub Actions nếu ở GitHub, vì đỡ phải bảo trì server. Em chỉ chọn Jenkins khi công ty đã có sẵn hoặc cần tuỳ biến nhiều trong mạng nội bộ.",
            en: "I use the CI that comes with the code host: GitLab CI on GitLab, GitHub Actions on GitHub, so there is no server to maintain. I pick Jenkins only when the company already runs it or needs heavy customisation inside a private network.",
          },
          question: { topic: "devops", slug: "gitlab-ci-vs-github-actions-vs-jenkins" },
        },
        {
          q: { vi: "Ansible khác Terraform thế nào?", en: "Ansible vs Terraform?" },
          a: {
            vi: "Terraform tạo hạ tầng như máy ảo, mạng, database và ghi lại trong state. Ansible cấu hình bên trong server đã có, ví dụ cài Java, sửa file Nginx, và không có state. Hai công cụ thường dùng chung.",
            en: "Terraform creates infrastructure such as VMs, networks and databases, and records it in state. Ansible configures existing servers, for example installing Java or editing Nginx files, and keeps no state. They are often used together.",
          },
          question: { topic: "devops", slug: "ansible-playbook-idempotency-vs-terraform" },
        },
      ],
      recall: [
        { vi: "Debug mạng theo thứ tự DNS, TCP, TLS, HTTP.", en: "Debug the network in order: DNS, TCP, TLS, HTTP." },
        { vi: "Phải restore thử thì mới tin được bản backup.", en: "Trust a backup only after a test restore." },
        { vi: "3-2-1: 3 bản, 2 loại lưu trữ, 1 nơi khác.", en: "3-2-1 backup: 3 copies, 2 kinds of storage, 1 off-site." },
        { vi: "Tổng connection pool phải nhỏ hơn `max_connections`.", en: "All connection pools together stay below `max_connections`." },
        { vi: "Đặt giới hạn dung lượng cho mọi loại log.", en: "Set a size limit on every kind of log." },
        { vi: "Chỉ đặt alert khi có việc cần làm.", en: "Alert only when someone has to act." },
      ],
    },
    {
      id: "terraform-aws",
      title: { vi: "Terraform và kiến trúc AWS", en: "Terraform and AWS architecture" },
      topics: ["devops"],
      picture: "cloud",
      blocks: [
        {
          id: "terraform-state",
          title: { vi: "Terraform state và state lock", en: "Terraform state and state locking" },
          key: {
            vi: "State ghi lại resource Terraform đang quản lý, nên cả nhóm để chung ở S3.",
            en: "State records the resources Terraform manages, so the team shares it in S3.",
          },
          hook: {
            vi: "State có thể chứa mật khẩu dạng chữ thường, vì vậy không commit lên Git.",
            en: "State can hold passwords in plain text, so never commit it to Git.",
          },
          points: [
            {
              vi: "Đọc kỹ kết quả `plan` khi review, sau đó mới chạy `apply`.",
              en: "Review the `plan` output first, and only then run `apply`.",
            },
            {
              vi: "Bật lock bằng `use_lockfile = true`; khoá qua DynamoDB đã deprecated.",
              en: "Enable locking with `use_lockfile = true`; DynamoDB locking is deprecated.",
            },
            {
              vi: "Bucket chứa state cần versioning, mã hoá và chặn public.",
              en: "The state bucket needs versioning, encryption and no public access.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Máy của An", en: "An's machine" },
              { vi: "Máy của Bình", en: "Binh's machine" },
            ],
            steps: [
              { lane: 0, text: { vi: "`apply`: tạo file lock trên S3", en: "`apply`: creates a lock file in S3" } },
              { lane: 1, text: { vi: "`apply`: báo lỗi vì state đang khoá", en: "`apply`: fails, the state is locked" }, bad: true },
              { lane: 0, text: { vi: "tạo resource, ghi state mới", en: "creates resources, writes the new state" } },
              { lane: 0, text: { vi: "xoá file lock", en: "removes the lock file" } },
              { lane: 1, text: { vi: "chạy lại `plan` theo state mới", en: "runs `plan` again on the new state" } },
            ],
          },
          wide: true,
        },
        {
          id: "modules-envs",
          title: { vi: "Terraform module và tách môi trường", en: "Terraform modules and environments" },
          key: {
            vi: "Các môi trường dùng chung module, nhưng mỗi môi trường có state và AWS account riêng.",
            en: "Environments share modules, but each has its own state and AWS account.",
          },
          points: [
            {
              vi: "Ghim version module bằng `version` hoặc `?ref=v1.2.0`.",
              en: "Pin the module version with `version` or `?ref=v1.2.0`.",
            },
            {
              vi: "Workspace dùng chung backend nên không tách được quyền dev và prod.",
              en: "Workspaces share a backend, so they can't separate dev and prod permissions.",
            },
            {
              vi: "Xoá phần tử giữa danh sách `count` làm resource sau bị đổi.",
              en: "Removing a middle item from a `count` list changes every resource after it.",
            },
          ],
          hook: {
            vi: "Tạo nhiều resource thì dùng `for_each` theo key; `count` hợp với việc bật hoặc tắt.",
            en: "Use `for_each` with keys for many resources; `count` suits switching one on or off.",
          },
          art: {
            kind: "tree",
            root: {
              label: "infra/",
              note: { vi: "repo Terraform", en: "Terraform repo" },
              children: [
                { label: "modules/", note: { vi: "dùng chung", en: "shared" }, children: [{ label: "network" }, { label: "database" }] },
                {
                  label: "envs/",
                  note: { vi: "mỗi thư mục một state", en: "one state per folder" },
                  children: [
                    { label: "dev", note: { vi: "account dev", en: "dev account" } },
                    { label: "prod", note: { vi: "account prod", en: "prod account" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "refactor-safely",
          title: { vi: "Đổi tên resource Terraform với moved và import", en: "Renaming Terraform resources: moved and import" },
          key: {
            vi: "Đổi tên resource thì thêm block `moved`, nếu không Terraform sẽ xoá và tạo lại.",
            en: "When renaming a resource, add a `moved` block, or Terraform destroys and recreates it.",
          },
          points: [
            {
              vi: "Block `moved` ghi địa chỉ cũ ở `from`, mới ở `to`.",
              en: "A `moved` block puts the old address in `from` and the new one in `to`.",
            },
            {
              vi: "Block `import` đưa resource tạo tay vào Terraform quản lý.",
              en: "An `import` block brings a hand-made resource under Terraform.",
            },
            {
              vi: "Xoá cả block resource thì `prevent_destroy` không còn bảo vệ nữa.",
              en: "Delete the whole resource block and `prevent_destroy` no longer protects it.",
            },
          ],
          hook: {
            vi: "Thấy `-/+` trong plan nghĩa là resource bị xoá rồi tạo lại.",
            en: "`-/+` in the plan means the resource is destroyed and recreated.",
          },
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Chỉ đổi tên", en: "Rename only" },
                items: [{ vi: "Terraform coi là hai resource khác nhau", en: "Terraform sees two different resources" }, "Plan: 1 to add, 1 to destroy", { vi: "Xoá database cũ, tạo database rỗng", en: "Drops the old database, creates an empty one" }],
              },
              {
                name: { vi: "Thêm `moved`", en: "Add `moved`" },
                items: [{ vi: "Terraform hiểu đó vẫn là một resource", en: "Terraform knows it is the same resource" }, "Plan: 0 to add, 0 to destroy", { vi: "Giữ database, chỉ đổi địa chỉ trong state", en: "Keeps the database, changes only its address in state" }],
              },
            ],
          },
        },
        {
          id: "iam-evaluation",
          title: { vi: "Cách AWS xét IAM policy", en: "How AWS evaluates IAM policies" },
          key: {
            vi: "AWS từ chối mặc định; phải có Allow và không có Deny nào thì mới được.",
            en: "AWS denies by default; a request needs an Allow and no explicit Deny.",
          },
          points: [
            {
              vi: "SCP và permission boundary chỉ giới hạn quyền, không cấp quyền.",
              en: "SCPs and permission boundaries only limit permissions; they never grant any.",
            },
            {
              vi: "Gặp AccessDenied thì đọc thông báo xem loại policy nào chặn.",
              en: "On AccessDenied, read the message to see which policy type blocked it.",
            },
            {
              vi: "Gọi sang account khác thì cả hai account đều phải Allow.",
              en: "Cross-account access needs an Allow in both accounts.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Explicit Deny", note: { vi: "thắng mọi Allow", en: "beats every Allow" } },
              { label: "SCP", note: { vi: "quyền tối đa của account", en: "most an account may do" } },
              { label: "Permission boundary", note: { vi: "quyền tối đa của user hoặc role", en: "most a user or role may do" } },
              { label: { vi: "Identity hoặc resource policy", en: "Identity or resource policy" }, note: { vi: "nơi cấp Allow", en: "where Allow comes from" } },
            ],
          },
          wide: true,
        },
        {
          id: "edge-and-balancers",
          title: { vi: "CloudFront, ALB và NLB khác nhau thế nào", en: "CloudFront vs ALB vs NLB" },
          key: {
            vi: "CloudFront cache nội dung gần người dùng, ALB chia tải HTTP, NLB chia tải TCP.",
            en: "CloudFront caches content near users, ALB balances HTTP and NLB balances TCP.",
          },
          points: [
            {
              vi: "ALB chuyển request vào ECS hoặc EC2, sau đó mới tới database.",
              en: "The ALB sends requests to ECS or EC2, which then call the database.",
            },
            {
              vi: "Đặt hash vào tên file JS, CSS để khỏi xoá cache.",
              en: "Put a hash in JS and CSS file names so no cache needs clearing.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Người dùng", en: "User" },
              children: [
                {
                  label: "CloudFront",
                  note: { vi: "cache gần người dùng", en: "caches near the user" },
                  children: [
                    { label: "S3", note: { vi: "bucket private, đọc qua Origin Access Control (OAC)", en: "private bucket, read through Origin Access Control (OAC)" } },
                    { label: "ALB", note: { vi: "HTTP, chia theo host và path", en: "HTTP, routes by host and path" } },
                  ],
                },
                { label: "NLB", note: { vi: "TCP, có IP tĩnh", en: "TCP, offers static IPs" } },
              ],
            },
          },
        },
        {
          id: "dr-strategies",
          title: { vi: "Disaster recovery trên AWS: RTO và RPO", en: "Disaster recovery on AWS: RTO and RPO" },
          key: {
            vi: "RTO là thời gian tối đa để chạy lại; RPO là lượng dữ liệu được mất.",
            en: "RTO is the longest acceptable time to recover; RPO is how much data you may lose.",
          },
          points: [
            {
              vi: "Chọn cách rẻ nhất vẫn đạt RTO và RPO đã thống nhất.",
              en: "Pick the cheapest strategy that still meets the agreed RTO and RPO.",
            },
            {
              vi: "Pilot light chỉ chạy sẵn database, app bật lên khi sự cố.",
              en: "Pilot light keeps only the database running; the app starts during an incident.",
            },
            {
              vi: "Warm standby chạy sẵn cả hệ thống ở quy mô nhỏ.",
              en: "Warm standby keeps the whole system running at a small scale.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Chiến lược", en: "Strategy" }, "RTO / RPO"],
            rows: [
              ["Backup & restore", { vi: "giờ / giờ", en: "hours / hours" }],
              ["Pilot light", { vi: "chục phút / phút", en: "tens of minutes / minutes" }],
              ["Warm standby", { vi: "phút / giây", en: "minutes / seconds" }],
              ["Multi-site", { vi: "gần 0 / gần 0", en: "near 0 / near 0" }],
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "State file của Terraform là gì, để ở đâu?",
            en: "What is Terraform's state file, and where does it live?",
          },
          a: {
            vi: "State file ghi lại các resource Terraform đang quản lý, để lần plan sau biết cái gì thay đổi. Em để nó ở S3, bật versioning, mã hoá và lock. Em không để trong Git vì nó có thể chứa mật khẩu và dễ bị lệch giữa các máy.",
            en: "The state file records the resources Terraform manages, so the next plan knows what changed. I keep it in S3 with versioning, encryption and locking. I don't put it in Git because it can contain passwords and copies drift apart between machines.",
          },
          question: { topic: "devops", slug: "aws-terraform-state-plan-apply" },
        },
        {
          q: {
            vi: "User, role và policy khác nhau thế nào?",
            en: "User vs role vs policy?",
          },
          a: {
            vi: "IAM user là một danh tính lâu dài, có mật khẩu hoặc access key cố định. Role không có key cố định, ai được phép assume thì nhận credentials tạm. Policy là tài liệu JSON ghi quyền, được gắn vào user, role hoặc resource.",
            en: "An IAM user is a long-lived identity with a password or fixed access keys. A role has no fixed keys; whoever may assume it gets temporary credentials. A policy is a JSON document listing permissions, attached to a user, a role or a resource.",
          },
          question: { topic: "devops", slug: "aws-iam-user-role-policy" },
        },
        {
          q: {
            vi: "Làm sao để hệ thống vẫn chạy khi mất một AZ?",
            en: "How does a system survive losing one AZ?",
          },
          a: {
            vi: "Em chạy load balancer, app và database ở ít nhất hai AZ. App phải đủ công suất để AZ còn lại chịu hết tải, còn RDS bật Multi-AZ để tự failover.",
            en: "I run the load balancer, app and database in at least two AZs. The app has enough capacity for the remaining AZ to carry the full load, and RDS uses Multi-AZ to fail over automatically.",
          },
          question: { topic: "devops", slug: "aws-multi-az-high-availability" },
        },
      ],
      recall: [
        {
          vi: "Terraform state để ở S3, bật `use_lockfile`.",
          en: "Keep Terraform state in S3 with `use_lockfile`.",
        },
        {
          vi: "Module phải ghim version, nâng version qua PR.",
          en: "Pin module versions and upgrade them through PRs.",
        },
        {
          vi: "Đổi tên resource thì thêm block `moved`.",
          en: "Add a `moved` block when renaming a resource.",
        },
        {
          vi: "Trong IAM, Deny luôn thắng Allow.",
          en: "In IAM, Deny always beats Allow.",
        },
        {
          vi: "ALB cho HTTP, NLB cho TCP và IP tĩnh.",
          en: "ALB for HTTP, NLB for TCP and static IPs.",
        },
        {
          vi: "RTO: thời gian khôi phục. RPO: lượng dữ liệu mất.",
          en: "RTO is recovery time, RPO is data lost.",
        },
      ],
    },
    {
      id: "jenkins",
      title: { vi: "Jenkins pipeline", en: "Jenkins pipelines" },
      topics: ["devops"],
      blocks: [
        {
          id: "controller-agent",
          title: { vi: "Jenkins controller và agent", en: "Jenkins controller and agents" },
          key: {
            vi: "Jenkins controller giữ cấu hình và phân công job; agent là máy chạy build.",
            en: "The Jenkins controller holds the configuration and assigns jobs; agents are the machines that build.",
          },
          hook: {
            vi: "Build chạy trên controller có thể đọc credentials và cấu hình trong `JENKINS_HOME`.",
            en: "A build running on the controller can read credentials and config in `JENKINS_HOME`.",
          },
          points: [
            {
              vi: "Đặt executor của controller bằng 0 để build chỉ chạy ở agent.",
              en: "Set the controller's executors to 0 so builds run only on agents.",
            },
            {
              vi: "Agent kết nối qua SSH hoặc inbound, pipeline chọn agent bằng label.",
              en: "Agents connect over SSH or inbound, and pipelines pick them by label.",
            },
            {
              vi: "Backup `JENKINS_HOME` và lưu cấu hình trong Git bằng plugin JCasC.",
              en: "Back up `JENKINS_HOME` and keep configuration in Git with the JCasC plugin.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Controller", "Agent"],
            steps: [
              { lane: 0, text: { vi: "nhận webhook khi có push", en: "receives a webhook on push" } },
              { lane: 0, text: { vi: "giao build cho agent có label `linux`", en: "assigns the build to an agent labelled `linux`" }, to: true },
              { lane: 1, text: { vi: "checkout code, chạy `./mvnw verify`", en: "checks out the code, runs `./mvnw verify`" } },
              { lane: 1, text: { vi: "gửi log và báo cáo test", en: "sends logs and test reports" }, to: true },
              { lane: 0, text: { vi: "lưu kết quả build", en: "stores the build result" } },
            ],
          },
          wide: true,
        },
        {
          id: "declarative-pipeline",
          title: { vi: "Jenkinsfile declarative", en: "Declarative Jenkinsfile" },
          key: {
            vi: "Jenkinsfile mô tả pipeline ngay trong repo, nên thay đổi pipeline cũng được review như code.",
            en: "A Jenkinsfile describes the pipeline inside the repo, so pipeline changes are reviewed like code.",
          },
          points: [
            {
              vi: "`when { branch 'main' }` cho stage deploy chỉ chạy trên main.",
              en: "`when { branch 'main' }` runs the deploy stage only on main.",
            },
            {
              vi: "`timeout(time: 20, unit: 'MINUTES')` dừng job bị treo để trả agent.",
              en: "`timeout(time: 20, unit: 'MINUTES')` stops a hung job and frees its agent.",
            },
            {
              vi: "Chỉ dùng scripted pipeline khi cần logic Groovy phức tạp.",
              en: "Use a scripted pipeline only for complex Groovy logic.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "pipeline",
              children: [
                { label: "agent", note: "`label 'linux'`" },
                { label: "options", note: { vi: "timeout của build", en: "build timeout" } },
                {
                  label: "stages",
                  children: [
                    { label: "stage('Test')", note: "`sh './mvnw verify'`" },
                    { label: "stage('Deploy')", note: { vi: "có `when` theo nhánh", en: "with `when` by branch" } },
                  ],
                },
                { label: "post", note: "`junit '**/surefire-reports/*.xml'`" },
              ],
            },
          },
        },
        {
          id: "parallel-post",
          title: { vi: "Khối parallel và post trong Jenkinsfile", en: "parallel and post in a Jenkinsfile" },
          key: {
            vi: "`parallel` chạy nhiều stage cùng lúc; `post` chạy sau cùng, tuỳ theo kết quả build.",
            en: "`parallel` runs several stages at once; `post` runs at the end, depending on the build result.",
          },
          points: [
            {
              vi: "`failFast true` dừng các stage còn lại khi một stage lỗi.",
              en: "`failFast true` stops the other stages when one fails.",
            },
            {
              vi: "`always` luôn chạy; `failure` chạy khi build lỗi, ví dụ báo Slack.",
              en: "`always` runs every time; `failure` runs when the build fails, e.g. to notify Slack.",
            },
            {
              vi: "`changed` chạy khi đổi trạng thái; `cleanup` chạy cuối, gọi `cleanWs()`.",
              en: "`changed` runs when the status differs from last time; `cleanup` runs last and calls `cleanWs()`.",
            },
          ],
          hook: {
            vi: "Stage song song dùng chung workspace có thể ghi đè file nhau.",
            en: "Parallel stages sharing a workspace can overwrite each other's files.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "build", items: ["package"] },
              { label: "parallel", items: ["unit test", "integration test", "lint"] },
              { label: "deploy", items: ["staging"] },
              { label: "post", items: ["always", "failure", "changed", "cleanup"] },
            ],
          },
        },
        {
          id: "shared-library",
          title: { vi: "Jenkins shared library", en: "Jenkins shared library" },
          key: {
            vi: "Shared library chứa phần pipeline dùng chung ở một repo riêng để nhiều dự án gọi.",
            en: "A shared library keeps common pipeline code in its own repo for many projects to call.",
          },
          points: [
            {
              vi: "Jenkinsfile gọi `deployApp()` như một step có sẵn.",
              en: "A Jenkinsfile calls `deployApp()` like any built-in step.",
            },
            {
              vi: "Ghim theo tag như `@Library('ci@v1.4')` để pipeline không tự đổi.",
              en: "Pin a tag such as `@Library('ci@v1.4')` so pipelines don't change unexpectedly.",
            },
            {
              vi: "Global library chạy ngoài sandbox Groovy nên phải review kỹ.",
              en: "Trusted global libraries run outside the Groovy sandbox, so review them carefully.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "repo của library", en: "library repo" },
              children: [
                {
                  label: "vars/",
                  note: { vi: "mỗi file là một step", en: "each file is a step" },
                  children: [
                    { label: "deployApp.groovy", note: "`deployApp()`" },
                    { label: "notifySlack.groovy", note: "`notifySlack()`" },
                  ],
                },
                { label: "src/", note: { vi: "class Groovy", en: "Groovy classes" } },
                { label: "resources/", note: { vi: "file mẫu, đọc bằng `libraryResource`", en: "template files, read with `libraryResource`" } },
              ],
            },
          },
          wide: true,
        },
        {
          id: "credentials",
          title: { vi: "Jenkins credentials và withCredentials", en: "Jenkins credentials and withCredentials" },
          key: {
            vi: "Secret lưu trong Jenkins Credentials, pipeline lấy ra bằng `withCredentials` khi cần.",
            en: "Secrets are stored in Jenkins Credentials and the pipeline reads them with `withCredentials`.",
          },
          points: [
            {
              vi: "Jenkins chỉ che đúng chuỗi gốc, secret encode base64 vẫn lộ.",
              en: "Jenkins masks only the exact string; a base64-encoded secret still shows.",
            },
            {
              vi: "Đặt credentials theo folder để nhóm khác không đọc được.",
              en: "Scope credentials to a folder so other teams can't read them.",
            },
            {
              vi: "Lên cloud nên dùng OIDC hoặc IAM role thay access key.",
              en: "For cloud access, prefer OIDC or an IAM role over access keys.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "withCredentials([string(credentialsId: 'sonar', variable: 'TOKEN')]) {", note: { vi: "lấy secret theo id", en: "fetch the secret by id" } },
              { code: "  sh 'mvn sonar:sonar -Dsonar.token=$TOKEN'", note: { vi: "nháy đơn để shell đọc biến, tránh Groovy chèn secret vào lệnh", en: "single quotes: the shell expands it, not Groovy" } },
              { code: "}", note: { vi: "ngoài khối này biến không còn", en: "the variable is gone outside the block" } },
            ],
          },
        },
        {
          id: "kubernetes-agents",
          title: { vi: "Jenkins agent trên Kubernetes", en: "Jenkins agents on Kubernetes" },
          key: {
            vi: "Plugin Kubernetes tạo một Pod làm agent cho mỗi build và xoá khi chạy xong.",
            en: "The Kubernetes plugin creates one Pod as the agent for each build and deletes it afterwards.",
          },
          points: [
            {
              vi: "Pod có container `jnlp` kết nối Jenkins và container `maven` để build.",
              en: "The Pod has a `jnlp` container that connects to Jenkins and a `maven` one to build.",
            },
            {
              vi: "Pod mới không có cache nên Maven tải lại dependency mỗi build.",
              en: "A new Pod has no cache, so Maven downloads dependencies on every build.",
            },
            {
              vi: "Build image trong Pod bằng BuildKit rootless hoặc Buildah; Kaniko đã ngừng.",
              en: "Build images in the Pod with rootless BuildKit or Buildah; Kaniko is discontinued.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "build vào hàng", en: "build queued" },
              { vi: "tạo pod agent", en: "agent pod created" },
              { vi: "chạy stage", en: "stages run" },
              { vi: "xoá pod", en: "pod deleted" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Jenkinsfile declarative gồm những phần chính nào?",
            en: "What are the main parts of a declarative Jenkinsfile?",
          },
          a: {
            vi: "Khối `pipeline` gồm `agent` để chọn máy chạy và `stages` chứa các stage, mỗi stage có `steps`. Em thêm `when` để giới hạn nhánh deploy, `options` để đặt timeout và `post` để gom báo cáo test, gửi thông báo.",
            en: "The `pipeline` block has an `agent` that picks the machine and `stages`, each with its `steps`. I add `when` to limit which branch deploys, `options` for a timeout, and `post` to publish test reports and send notifications.",
          },
          question: { topic: "devops", slug: "jenkins-declarative-pipeline-basics" },
        },
        {
          q: {
            vi: "Chạy agent Jenkins trên Kubernetes có lợi gì?",
            en: "Why run Jenkins agents on Kubernetes?",
          },
          a: {
            vi: "Mỗi build có một Pod mới nên môi trường luôn sạch, build trước không ảnh hưởng build sau. Số Pod tăng giảm theo hàng đợi nên không phải nuôi máy agent chạy cả ngày. Đổi lại phải xử lý cache Maven và thời gian tạo Pod.",
            en: "Every build gets a new Pod, so the environment is always clean and builds don't affect each other. The number of Pods follows the queue, so no agent machines run all day. The cost is handling the Maven cache and waiting for Pods to start.",
          },
          question: { topic: "devops", slug: "jenkins-agents-kubernetes-pods" },
        },
        {
          q: {
            vi: "Khi nào dùng shared library?",
            en: "When do you use a shared library?",
          },
          a: {
            vi: "Khi nhiều repo lặp lại cùng một đoạn pipeline, em chuyển đoạn đó vào shared library và các Jenkinsfile chỉ còn gọi lại. Em ghim library theo tag để một thay đổi không làm hỏng mọi dự án cùng lúc.",
            en: "When many repos repeat the same pipeline code, I move it into a shared library and each Jenkinsfile just calls it. I pin the library to a tag so one change can't break every project at once.",
          },
          question: { topic: "devops", slug: "jenkins-shared-library-parallel-post" },
        },
      ],
      recall: [
        {
          vi: "Build chạy ở agent, controller để 0 executor.",
          en: "Builds run on agents; the controller has 0 executors.",
        },
        {
          vi: "Jenkinsfile nằm trong repo và được review.",
          en: "The Jenkinsfile lives in the repo and gets reviewed.",
        },
        {
          vi: "`parallel` chạy song song, `post` dọn dẹp và báo.",
          en: "`parallel` runs stages together; `post` cleans up and notifies.",
        },
        {
          vi: "Shared library phải ghim theo tag.",
          en: "Pin shared libraries to a tag.",
        },
        {
          vi: "Lấy secret bằng `withCredentials`, lệnh `sh` dùng nháy đơn.",
          en: "Read secrets with `withCredentials`; single-quote the `sh` command.",
        },
        {
          vi: "Trên Kubernetes, mỗi build dùng một Pod mới.",
          en: "On Kubernetes, every build uses a new Pod.",
        },
      ],
    },
    {
      id: "ci-platforms",
      title: { vi: "GitLab CI và GitHub Actions", en: "GitLab CI and GitHub Actions" },
      topics: ["devops"],
      picture: "actions",
      blocks: [
        {
          id: "stages-needs-rules",
          title: { vi: "stages, needs và rules trong GitLab CI", en: "stages, needs and rules in GitLab CI" },
          key: {
            vi: "Các stage chạy lần lượt; `needs` cho job chạy ngay khi job nó cần đã xong.",
            en: "Stages run one after another; `needs` starts a job as soon as the jobs it needs finish.",
          },
          points: [
            {
              vi: "`rules: if` chọn job theo nhánh, tag hoặc merge request.",
              en: "`rules: if` selects jobs by branch, tag or merge request.",
            },
            {
              vi: "`rules: changes` chỉ chạy job khi file liên quan thay đổi.",
              en: "`rules: changes` runs a job only when related files change.",
            },
            {
              vi: "Trên GitHub Actions, job chạy song song trừ khi khai `needs`.",
              en: "In GitHub Actions, jobs run in parallel unless they declare `needs`.",
            },
          ],
          hook: {
            vi: "Job deploy chỉ chạy trên main: `rules: [{ if: '$CI_COMMIT_BRANCH == \"main\"' }]`",
            en: "Run the deploy job only on main: `rules: [{ if: '$CI_COMMIT_BRANCH == \"main\"' }]`",
          },
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Job của api", en: "api jobs" },
              { vi: "Job của web", en: "web jobs" },
            ],
            steps: [
              { lane: 0, text: { vi: "`build-api` xong", en: "`build-api` finishes" } },
              { lane: 1, text: { vi: "`build-web` vẫn đang chạy", en: "`build-web` is still running" } },
              { lane: 0, text: { vi: "`test-api` chạy ngay, `needs: [build-api]`", en: "`test-api` starts at once, `needs: [build-api]`" } },
              { lane: 1, text: { vi: "`build-web` xong, `test-web` bắt đầu", en: "`build-web` finishes, `test-web` starts" } },
              { lane: 0, text: { vi: "`deploy-api` chạy, không đợi `test-web`", en: "`deploy-api` runs without waiting for `test-web`" } },
            ],
          },
          wide: true,
        },
        {
          id: "runners",
          title: { vi: "Hosted runner và self-hosted runner", en: "Hosted vs self-hosted runners" },
          key: {
            vi: "Runner là máy chạy job; chỉ tự dựng khi cần mạng nội bộ hoặc máy mạnh.",
            en: "A runner is the machine that runs jobs; I self-host only for private networks or bigger machines.",
          },
          hook: {
            vi: "Đặt runner trên server production thì build có thể chiếm hết RAM và CPU của app.",
            en: "A runner on a production server can take all the memory and CPU the app needs.",
          },
          points: [
            {
              vi: "GitLab chọn runner bằng `tags`, GitHub Actions chọn bằng `runs-on`.",
              en: "GitLab picks runners by `tags`, GitHub Actions by `runs-on`.",
            },
            {
              vi: "Executor Docker hoặc Kubernetes cho mỗi job một môi trường mới.",
              en: "The Docker or Kubernetes executor gives every job a fresh environment.",
            },
            {
              vi: "Repo public dùng self-hosted runner thì PR lạ chạy được mã độc.",
              en: "On a public repo, a stranger's PR could run malicious code on a self-hosted runner.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Hosted",
                items: [
                  { vi: "GitHub, GitLab quản lý máy", en: "GitHub or GitLab manages the machine" },
                  { vi: "Mỗi job một máy mới", en: "A new machine for every job" },
                  { vi: "Mặc định không vào được mạng nội bộ", en: "No private network access by default" },
                ],
              },
              {
                name: "Self-hosted",
                items: [
                  { vi: "Nhóm tự cập nhật và dọn đĩa", en: "The team updates it and cleans the disk" },
                  { vi: "File của job trước có thể còn lại", en: "Files from an earlier job may remain" },
                  { vi: "Vào được mạng nội bộ", en: "Can reach the private network" },
                ],
              },
            ],
          },
        },
        {
          id: "cache-vs-artifacts",
          title: { vi: "Cache và artifact khác nhau thế nào", en: "Cache vs artifacts" },
          key: {
            vi: "Cache giúp build nhanh và có thể mất; artifact là kết quả mà job sau cần.",
            en: "A cache speeds up builds and may disappear; an artifact is output that later jobs need.",
          },
          points: [
            {
              vi: "Đừng chuyển file jar sang job sau bằng cache.",
              en: "Don't use the cache to pass a jar to the next job.",
            },
            {
              vi: "Cache hợp với `~/.m2`, `node_modules`; mất cache thì build chậm hơn.",
              en: "Caches suit `~/.m2` and `node_modules`; losing one only slows the build.",
            },
            {
              vi: "Artifact gồm cả báo cáo test, lưu riêng cho từng pipeline.",
              en: "Artifacts include test reports too, and are kept per pipeline.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Job build", en: "Build job" },
              { vi: "Job deploy", en: "Deploy job" },
            ],
            steps: [
              { lane: 0, text: { vi: "lấy cache theo hash của `pom.xml`", en: "restores the cache by `pom.xml` hash" } },
              { lane: 0, text: { vi: "build ra `app.jar`", en: "builds `app.jar`" } },
              { lane: 0, text: { vi: "lưu artifact `app.jar`", en: "saves the `app.jar` artifact" }, to: true },
              { lane: 1, text: { vi: "tải artifact `app.jar`", en: "downloads the `app.jar` artifact" } },
              { lane: 1, text: { vi: "không có artifact thì job lỗi", en: "without the artifact, the job fails" }, bad: true },
            ],
          },
        },
        {
          id: "environments-approvals",
          title: { vi: "Environment và duyệt deploy production", en: "Environments and production approvals" },
          key: {
            vi: "Job deploy khai `environment` để có lịch sử deploy, secret riêng và người duyệt.",
            en: "A deploy job declares an `environment` to get deploy history, its own secrets and approvers.",
          },
          points: [
            {
              vi: "GitHub dùng required reviewers để bắt người khác duyệt trước.",
              en: "GitHub uses required reviewers to make someone approve first.",
            },
            {
              vi: "GitLab dùng protected environment kèm `when: manual` cho production.",
              en: "GitLab uses protected environments with `when: manual` for production.",
            },
            {
              vi: "Chỉ job khai đúng environment mới đọc được secret production.",
              en: "Only jobs that declare the environment can read production secrets.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "build", items: [{ vi: "không đọc được secret deploy", en: "can't read deploy secrets" }] },
              { label: "staging", items: [{ vi: "secret của staging", en: "staging secrets" }, { vi: "tự deploy khi merge", en: "deploys on merge" }] },
              {
                label: "production",
                items: [
                  { vi: "secret của production", en: "production secrets" },
                  { vi: "chờ người duyệt", en: "waits for approval" },
                  { vi: "chỉ nhánh main", en: "main branch only" },
                ],
              },
            ],
          },
          hook: {
            vi: "Thứ tự thường dùng: build, deploy staging, người duyệt, deploy production.",
            en: "The usual order: build, deploy to staging, get approval, deploy to production.",
          },
          wide: true,
        },
        {
          id: "reusable-workflows",
          title: { vi: "Reusable workflow: dùng chung pipeline giữa các repo", en: "Reusable workflows: sharing a pipeline across repos" },
          key: {
            vi: "Reusable workflow là pipeline viết một lần ở repo chung để các repo khác gọi.",
            en: "A reusable workflow is a pipeline written once in a shared repo for other repos to call.",
          },
          points: [
            {
              vi: "`workflow_call` dùng lại cả job, composite action chỉ dùng lại các step.",
              en: "`workflow_call` reuses whole jobs; a composite action reuses only steps.",
            },
            {
              vi: "GitLab có `include: project` và CI/CD component cho việc này.",
              en: "GitLab offers `include: project` and CI/CD components for this.",
            },
            {
              vi: "Action bên thứ ba nên ghim commit SHA vì tag đổi được.",
              en: "Pin third-party actions to a commit SHA, because tags can be moved.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "org/ci",
              note: "`.github/workflows/java.yml`",
              children: [
                { label: "repo orders", note: "`uses: org/ci/.github/workflows/java.yml@v2`" },
                { label: "repo payments", note: "`uses: org/ci/.github/workflows/java.yml@v2`" },
              ],
            },
          },
          hook: {
            vi: "Thêm `secrets: inherit` ở job gọi để truyền secret xuống workflow chung.",
            en: "Add `secrets: inherit` to the calling job to pass secrets to the shared workflow.",
          },
        },
        {
          id: "oidc-to-aws",
          title: { vi: "Đăng nhập AWS từ CI bằng OIDC", en: "Logging in to AWS from CI with OIDC" },
          key: {
            vi: "CI gửi token OIDC cho AWS và nhận credentials tạm, nên không cần access key.",
            en: "CI sends an OIDC token to AWS and gets temporary credentials, so no access key is needed.",
          },
          points: [
            {
              vi: "Trust policy phải kiểm tra `sub` để chỉ repo mình dùng được.",
              en: "The trust policy must check `sub` so only our repo can use the role.",
            },
            {
              vi: "GitHub Actions cần quyền `id-token: write`, GitLab cần khai `id_tokens`.",
              en: "GitHub Actions needs `id-token: write`; GitLab needs an `id_tokens` block.",
            },
            {
              vi: "Role nhận qua `AssumeRoleWithWebIdentity` chỉ nên đủ quyền để deploy.",
              en: "The role from `AssumeRoleWithWebIdentity` should have only the permissions a deploy needs.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Job CI", en: "CI job" }, "AWS STS"],
            steps: [
              { lane: 0, text: { vi: "xin token OIDC từ GitHub hoặc GitLab", en: "gets an OIDC token from GitHub or GitLab" } },
              { lane: 0, text: { vi: "gửi token để xin assume role", en: "sends the token to assume a role" }, to: true },
              { lane: 1, text: { vi: "kiểm tra token và trust policy", en: "checks the token and the trust policy" } },
              { lane: 1, text: { vi: "trả credentials tạm, mặc định 1 giờ", en: "returns temporary credentials, 1 hour by default" }, to: true },
              { lane: 0, text: { vi: "deploy bằng credentials đó", en: "deploys with those credentials" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "`needs` trong GitLab CI giải quyết gì?",
            en: "What does `needs` solve in GitLab CI?",
          },
          a: {
            vi: "Bình thường job ở stage sau phải đợi mọi job của stage trước. Khai `needs` thì job chỉ đợi đúng những job nó cần, nên pipeline có nhiều service chạy nhanh hơn.",
            en: "Normally a job waits for every job in the previous stage. With `needs` it waits only for the jobs it depends on, so a pipeline with many services finishes sooner.",
          },
          question: { topic: "devops", slug: "gitlab-ci-needs-dag-rules" },
        },
        {
          q: {
            vi: "Cache khác artifacts thế nào?",
            en: "Cache vs artifacts?",
          },
          a: {
            vi: "Cache lưu những thứ tải lại được như `~/.m2` để pipeline sau chạy nhanh hơn, mất cache thì chỉ chậm đi. Artifact là kết quả của job như file jar hay báo cáo test, job sau cần nó nên phải có.",
            en: "A cache stores things you can download again, like `~/.m2`, to speed up later pipelines; losing it only makes them slower. An artifact is a job's output, such as a jar or a test report, and later jobs can't run without it.",
          },
          question: { topic: "devops", slug: "gitlab-ci-cache-vs-artifacts" },
        },
        {
          q: {
            vi: "CI vào AWS không cần access key thế nào?",
            en: "How does CI reach AWS without access keys?",
          },
          a: {
            vi: "Em cấu hình AWS tin OIDC provider của GitHub hoặc GitLab. Mỗi lần chạy, job gửi token OIDC cho STS để assume một role và nhận credentials tạm, mặc định 1 giờ. Trust policy giới hạn đúng repo và nhánh được phép.",
            en: "I configure AWS to trust the OIDC provider of GitHub or GitLab. On each run the job sends its OIDC token to STS, assumes a role and gets temporary credentials, one hour by default. The trust policy limits which repo and branch may do this.",
          },
          question: { topic: "devops", slug: "aws-sts-assume-role-cross-account-oidc" },
        },
      ],
      recall: [
        {
          vi: "`needs` cho job chạy mà không đợi cả stage.",
          en: "`needs` lets a job start without waiting for the stage.",
        },
        {
          vi: "`rules` quyết định khi nào một job được chạy.",
          en: "`rules` decide when a job runs.",
        },
        {
          vi: "Cache để chạy nhanh, artifact để chuyển kết quả.",
          en: "Cache is for speed, artifacts pass results on.",
        },
        {
          vi: "Deploy production cần environment và người duyệt.",
          en: "Production deploys need an environment and an approver.",
        },
        {
          vi: "Action bên thứ ba phải ghim theo commit SHA.",
          en: "Pin third-party actions to a commit SHA.",
        },
        {
          vi: "CI đăng nhập AWS bằng OIDC, không lưu key.",
          en: "CI logs in to AWS with OIDC and stores no keys.",
        },
      ],
    },
    {
      id: "helm",
      title: { vi: "Helm chart cho Kubernetes", en: "Helm charts for Kubernetes" },
      topics: ["devops"],
      blocks: [
        {
          id: "chart-structure",
          title: { vi: "Cấu trúc của Helm chart", en: "Helm chart structure" },
          key: {
            vi: "Helm chart là gói template Kubernetes, giá trị cụ thể được điền từ file values.",
            en: "A Helm chart is a package of Kubernetes templates, filled in from a values file.",
          },
          points: [
            {
              vi: "Mỗi lần cài tạo một release, một chart có nhiều release.",
              en: "Each install creates a release, and one chart can have many releases.",
            },
            {
              vi: "`version` là version của chart, `appVersion` là version của ứng dụng.",
              en: "`version` is the chart's version; `appVersion` is the application's.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "api/",
              note: { vi: "thư mục của chart", en: "the chart folder" },
              children: [
                { label: "Chart.yaml", note: { vi: "tên, version", en: "name, version" } },
                { label: "values.yaml", note: { vi: "giá trị mặc định", en: "default values" } },
                { label: "charts/", note: { vi: "chart phụ thuộc", en: "dependency charts" } },
                {
                  label: "templates/",
                  children: [
                    { label: "deployment.yaml" },
                    { label: "service.yaml" },
                    { label: "_helpers.tpl", note: { vi: "tên, label dùng chung", en: "shared names, labels" } },
                  ],
                },
              ],
            },
          },
          wide: true,
        },
        {
          id: "values-per-env",
          title: { vi: "File values cho từng môi trường", en: "Values files per environment" },
          key: {
            vi: "Em dùng một chart cho mọi môi trường, mỗi môi trường có file values riêng.",
            en: "I use one chart everywhere, with a separate values file for each environment.",
          },
          points: [
            {
              vi: "`helm template` in manifest ra xem, chưa deploy.",
              en: "`helm template` prints the manifests without deploying.",
            },
            {
              vi: "`helm diff upgrade` so với bản đang chạy, cần plugin helm-diff.",
              en: "`helm diff upgrade` compares with what is running; it needs the helm-diff plugin.",
            },
            {
              vi: "Danh sách trong values bị thay cả cụm, không được gộp.",
              en: "Lists in values are replaced as a whole, not merged.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "`--set image.tag=$SHA`", note: { vi: "ghi đè tất cả", en: "overrides everything" } },
              { label: "`-f values-prod.yaml`", note: { vi: "chỉ ghi phần khác", en: "only what differs" } },
              { label: "`values.yaml`", note: { vi: "giá trị mặc định", en: "default values" } },
            ],
          },
          hook: {
            vi: "Có nhiều file `-f` thì file đứng sau ghi đè file đứng trước.",
            en: "With several `-f` files, a later file overrides the earlier ones.",
          },
        },
        {
          id: "templates-helpers",
          title: { vi: "Template và helper trong Helm", en: "Helm templates and helpers" },
          key: {
            vi: "Helm dùng Go template; đoạn lặp lại như label thì viết thành helper rồi `include`.",
            en: "Helm uses Go templates; repeated parts such as labels become a helper you `include`.",
          },
          points: [
            {
              vi: "Hàm `required` dừng deploy ngay khi thiếu một giá trị bắt buộc.",
              en: "The `required` function stops the deploy when a mandatory value is missing.",
            },
            {
              vi: "Chỉ đổi ConfigMap thì Deployment không tự restart Pod.",
              en: "Changing only a ConfigMap doesn't make a Deployment restart its Pods.",
            },
            {
              vi: "Thêm annotation checksum của ConfigMap để Pod restart khi cấu hình đổi.",
              en: "Add a ConfigMap checksum annotation so Pods restart when the config changes.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "image: \"api:{{ required \"image.tag is required\" .Values.image.tag }}\"", note: { vi: "thiếu tag thì báo lỗi và dừng", en: "fails with this message without a tag" } },
              { code: "labels: {{- include \"api.labels\" . | nindent 4 }}", note: { vi: "label dùng chung, giữ thụt lề", en: "shared labels, indentation kept" } },
            ],
          },
        },
        {
          id: "upgrade-atomic",
          title: { vi: "helm upgrade tự rollback khi deploy lỗi", en: "helm upgrade with automatic rollback" },
          key: {
            vi: "`--rollback-on-failure` bắt Helm đợi Pod ready và tự quay về bản cũ khi lỗi.",
            en: "`--rollback-on-failure` makes Helm wait for ready Pods and return to the old release on failure.",
          },
          points: [
            {
              vi: "Helm 3 gọi cờ này là `--atomic`, Helm 4 đã đổi tên.",
              en: "Helm 3 calls this flag `--atomic`; Helm 4 renamed it.",
            },
            {
              vi: "`--install` cài mới nếu chưa có release, có rồi thì nâng cấp.",
              en: "`--install` installs when there is no release yet, otherwise it upgrades.",
            },
            {
              vi: "`--timeout` phải dài hơn thời gian app khởi động xong.",
              en: "`--timeout` must be longer than the app takes to start.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Helm", "Kubernetes"],
            steps: [
              { lane: 0, text: { vi: "gửi manifest của revision 42", en: "sends the manifests of revision 42" }, to: true },
              { lane: 1, text: { vi: "tạo Pod mới", en: "creates new Pods" } },
              { lane: 1, text: { vi: "quá 5 phút, Pod chưa ready", en: "5 minutes pass, Pods are not ready" }, bad: true },
              { lane: 0, text: { vi: "gửi lại manifest của revision 41", en: "sends the manifests of revision 41 again" }, to: true },
              { lane: 1, text: { vi: "chạy đủ Pod của bản cũ", en: "runs all Pods of the old version" } },
            ],
          },
          hook: {
            vi: "Ví dụ: `helm upgrade --install api ./chart -n prod -f values-prod.yaml --set image.tag=$SHA --rollback-on-failure --timeout 5m`",
            en: "Example: `helm upgrade --install api ./chart -n prod -f values-prod.yaml --set image.tag=$SHA --rollback-on-failure --timeout 5m`",
          },
          wide: true,
        },
        {
          id: "hooks-rollback",
          title: { vi: "Helm hook và helm rollback", en: "Helm hooks and helm rollback" },
          key: {
            vi: "Helm hook chạy Job trước hoặc sau khi deploy; `helm rollback` quay về revision cũ.",
            en: "Helm hooks run Jobs before or after a deploy; `helm rollback` returns to an earlier revision.",
          },
          points: [
            {
              vi: "Migration cần cả `pre-install`, vì lần cài đầu không chạy hook `pre-upgrade`.",
              en: "Migrations need both `pre-install` and `pre-upgrade`, because a first install skips `pre-upgrade`.",
            },
            {
              vi: "Mặc định Helm xoá Job hook cũ trước khi tạo Job mới.",
              en: "By default Helm deletes the old hook Job before creating a new one.",
            },
            {
              vi: "`helm rollback` không hoàn tác migration đã chạy trong database.",
              en: "`helm rollback` does not undo migrations already applied to the database.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "revision 41", items: ["api:1.4", { vi: "chạy ổn", en: "healthy" }] },
              { label: "revision 42", items: ["api:1.5", { vi: "bị lỗi", en: "broken" }] },
              { label: "revision 43", items: ["api:1.4", { vi: "do `helm rollback api 41` tạo", en: "created by `helm rollback api 41`" }] },
            ],
          },
          hook: {
            vi: "`helm history api -n prod` liệt kê các revision để chọn bản cần quay về.",
            en: "`helm history api -n prod` lists the revisions so you can pick one to return to.",
          },
        },
        {
          id: "helm-vs-kustomize",
          title: { vi: "Helm và Kustomize khác nhau thế nào", en: "Helm vs Kustomize" },
          key: {
            vi: "Helm sinh YAML từ template có tham số; Kustomize sửa YAML gốc bằng các overlay.",
            en: "Helm generates YAML from parameterised templates; Kustomize modifies plain YAML with overlays.",
          },
          points: [
            {
              vi: "Có thể dùng Kustomize để sửa thêm YAML do Helm sinh ra.",
              en: "Kustomize can also patch the YAML that Helm generates.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Helm",
                items: [
                  { vi: "Template cộng file values", en: "Templates plus values files" },
                  { vi: "Phải cài lệnh `helm`", en: "Needs the `helm` command installed" },
                  { vi: "Hợp với chart bên thứ ba, nhiều tham số", en: "Suits third-party charts with many parameters" },
                  { vi: "Có sẵn revision để rollback", en: "Built-in revisions for rollback" },
                ],
              },
              {
                name: "Kustomize",
                items: [
                  { vi: "Base cộng các overlay", en: "A base plus overlays" },
                  { vi: "Có sẵn trong `kubectl apply -k`", en: "Built into `kubectl apply -k`" },
                  { vi: "Hợp với app nội bộ, ít biến thể", en: "Suits in-house apps with few variants" },
                  { vi: "Rollback nhờ Git hoặc Argo CD", en: "Rolls back through Git or Argo CD" },
                ],
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Quản lý values cho dev, staging, prod thế nào?",
            en: "How do you manage values for dev, staging and prod?",
          },
          a: {
            vi: "Em giữ một chart duy nhất, để giá trị mặc định trong `values.yaml`. Mỗi môi trường có một file như `values-prod.yaml` chỉ ghi phần khác, ví dụ số replica và domain. Secret thì em lấy từ kho ngoài, không để trong file values.",
            en: "I keep a single chart with defaults in `values.yaml`. Each environment has a file such as `values-prod.yaml` with only the differences, like replica count and domain. Secrets come from an external store, never from values files.",
          },
          question: { topic: "devops", slug: "helm-charts-values-per-env" },
        },
        {
          q: {
            vi: "`--rollback-on-failure` (Helm 3: `--atomic`) làm gì khi deploy?",
            en: "What does `--rollback-on-failure` (Helm 3: `--atomic`) do on deploy?",
          },
          a: {
            vi: "Helm đợi các Pod mới ready trong thời gian `--timeout`. Nếu lỗi hoặc quá giờ, Helm tự quay về bản trước. Từ Helm 4 cờ này tên là `--rollback-on-failure`. Nó không hoàn tác migration trong database.",
            en: "Helm waits for the new Pods to become ready within `--timeout`. On an error or timeout it goes back to the previous release. In Helm 4 the flag is called `--rollback-on-failure`. It does not undo database migrations.",
          },
          question: { topic: "devops", slug: "helm-upgrade-atomic-hooks" },
        },
        {
          q: {
            vi: "Chọn Helm hay Kustomize?",
            en: "Helm or Kustomize?",
          },
          a: {
            vi: "Em chọn Helm khi cần đóng gói cho nhiều nhóm dùng, có nhiều tham số hoặc cài chart có sẵn như Prometheus. Với app nội bộ chỉ khác nhau vài chỗ giữa các môi trường, em chọn Kustomize vì YAML dễ đọc hơn.",
            en: "I choose Helm to package something for many teams, when there are many parameters, or to install existing charts such as Prometheus. For an in-house app with few differences between environments I choose Kustomize, because the YAML is easier to read.",
          },
          question: { topic: "devops", slug: "helm-vs-kustomize" },
        },
      ],
      recall: [
        {
          vi: "Chart chứa template, file values chứa giá trị điền vào.",
          en: "A chart holds templates; the values file fills them in.",
        },
        {
          vi: "Values của từng môi trường chỉ ghi phần khác.",
          en: "Per-environment values hold only the differences.",
        },
        {
          vi: "Chạy `helm diff` để xem thay đổi trước khi deploy.",
          en: "Run `helm diff` to see changes before deploying.",
        },
        {
          vi: "`--rollback-on-failure` tự quay về bản cũ khi lỗi.",
          en: "`--rollback-on-failure` returns to the old release on failure.",
        },
        {
          vi: "`helm rollback` không hoàn tác database migration.",
          en: "`helm rollback` does not undo database migrations.",
        },
        {
          vi: "Helm dùng template, Kustomize dùng overlay.",
          en: "Helm uses templates, Kustomize uses overlays.",
        },
      ],
    },
    {
      id: "gitops-argocd",
      title: { vi: "GitOps với Argo CD", en: "GitOps with Argo CD" },
      topics: ["devops"],
      picture: "git",
      blocks: [
        {
          id: "gitops-pull",
          title: { vi: "GitOps là gì", en: "What GitOps is" },
          key: {
            vi: "GitOps lưu cấu hình mong muốn trong Git, Argo CD tự làm cluster khớp với Git.",
            en: "GitOps keeps the desired configuration in Git, and Argo CD makes the cluster match it.",
          },
          points: [
            {
              vi: "Argo CD chạy trong cluster nên CI không cần quyền vào cluster.",
              en: "Argo CD runs inside the cluster, so CI needs no cluster access.",
            },
            {
              vi: "Lịch sử Git cho biết ai đổi gì trên production, lúc nào.",
              en: "The Git history shows who changed what in production and when.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["CI", "Argo CD"],
            steps: [
              { lane: 0, text: { vi: "build và push image `api:4f2c1a9`", en: "builds and pushes image `api:4f2c1a9`" } },
              { lane: 0, text: { vi: "commit tag mới vào repo cấu hình", en: "commits the new tag to the config repo" }, to: true },
              { lane: 1, text: { vi: "so sánh Git với cluster, thấy khác", en: "compares Git with the cluster, finds a difference" } },
              { lane: 1, text: { vi: "sync để cluster chạy image mới", en: "syncs, so the cluster runs the new image" } },
              { lane: 1, text: { vi: "báo Synced và Healthy", en: "reports Synced and Healthy" } },
            ],
          },
          wide: true,
        },
        {
          id: "sync-self-heal",
          title: { vi: "Argo CD: auto-sync, prune và self-heal", en: "Argo CD: auto-sync, prune and self-heal" },
          hook: {
            vi: "Khi bật self-heal, thay đổi bằng `kubectl edit` bị đưa về như trong Git.",
            en: "With self-heal on, a `kubectl edit` change is put back to what Git says.",
          },
          key: {
            vi: "Auto-sync áp thay đổi từ Git; self-heal hoàn tác sửa tay; prune xoá resource thừa.",
            en: "Auto-sync applies changes from Git; self-heal reverts manual edits; prune deletes leftover resources.",
          },
          points: [
            {
              vi: "Synced nghĩa là khớp Git, Healthy nghĩa là app chạy ổn.",
              en: "Synced means it matches Git; Healthy means the app is running well.",
            },
            {
              vi: "Prune và self-heal đều tắt mặc định, phải tự bật.",
              en: "Prune and self-heal are both off by default; you turn them on.",
            },
            {
              vi: "Có HPA thì bỏ `replicas` khỏi Git để self-heal không ghi đè.",
              en: "With an HPA, leave `replicas` out of Git so self-heal doesn't overwrite it.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "syncPolicy:", note: { vi: "trong Application", en: "in the Application" } },
              { code: "  automated: { prune: true, selfHeal: true }", note: { vi: "tự khớp Git", en: "keep matching Git" } },
              { code: "  syncOptions: [CreateNamespace=true]", note: { vi: "tạo namespace nếu thiếu", en: "create the namespace if missing" } },
            ],
          },
        },
        {
          id: "app-of-apps",
          title: { vi: "App-of-apps và ApplicationSet", en: "App-of-apps and ApplicationSet" },
          key: {
            vi: "App-of-apps dùng một Application quản lý các Application con; ApplicationSet tự sinh Application theo mẫu.",
            en: "App-of-apps uses one Application to manage child Applications; an ApplicationSet generates Applications from a template.",
          },
          points: [
            {
              vi: "ApplicationSet sinh app theo danh sách, cluster, thư mục Git hoặc PR.",
              en: "An ApplicationSet generates apps from a list, clusters, Git folders or PRs.",
            },
            {
              vi: "Generator theo PR tạo môi trường preview và xoá khi PR đóng.",
              en: "The PR generator creates a preview environment and removes it when the PR closes.",
            },
            {
              vi: "AppProject giới hạn app được deploy từ repo nào, vào đâu.",
              en: "An AppProject limits which repos apps deploy from and where to.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "root app",
              note: { vi: "trỏ tới thư mục `apps/`", en: "points at `apps/`" },
              children: [
                {
                  label: "ApplicationSet api",
                  note: { vi: "sinh app theo mẫu", en: "generates apps from a template" },
                  children: [
                    { label: "api-staging", note: "Application" },
                    { label: "api-prod", note: "Application" },
                  ],
                },
                { label: "monitoring", note: "Application" },
              ],
            },
          },
        },
        {
          id: "sync-waves",
          title: { vi: "Sync wave và PreSync hook trong Argo CD", en: "Sync waves and PreSync hooks in Argo CD" },
          key: {
            vi: "Sync wave xếp thứ tự deploy: số nhỏ chạy trước, healthy rồi mới tới số sau.",
            en: "Sync waves order the deploy: lower numbers go first, and the next waits until they are healthy.",
          },
          points: [
            {
              vi: "Đặt thứ tự bằng annotation `argocd.argoproj.io/sync-wave`, mặc định là 0.",
              en: "Set the order with the `argocd.argoproj.io/sync-wave` annotation; the default is 0.",
            },
            {
              vi: "Hook `PreSync` chạy xong hết rồi mới tới các wave của app.",
              en: "`PreSync` hooks finish before any of the app's waves start.",
            },
            {
              vi: "Lần sync đầu, Secret của app chưa có khi `PreSync` chạy.",
              en: "On the first sync, the app's Secret doesn't exist yet when `PreSync` runs.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "PreSync", items: ["Job migration"] },
              { label: "wave -1", items: ["CRD", "ConfigMap"] },
              { label: "wave 0", items: ["Deployment", "Service"] },
              { label: "wave 1", items: ["Ingress"] },
            ],
          },
          wide: true,
        },
        {
          id: "gitops-rollback",
          title: { vi: "Argo CD: rollback bằng git revert", en: "Argo CD: rolling back with git revert" },
          key: {
            vi: "Với GitOps, em rollback bằng `git revert` để Git và cluster luôn khớp nhau.",
            en: "With GitOps I roll back with `git revert`, so Git and the cluster stay in step.",
          },
          points: [
            {
              vi: "Dùng tag `latest` thì revert Git không đổi được image đang chạy.",
              en: "With a `latest` tag, reverting Git doesn't change the running image.",
            },
            {
              vi: "Cả hai cách đều không hoàn tác migration đã chạy trong database.",
              en: "Neither way undoes migrations already applied to the database.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`git revert`",
                items: [
                  { vi: "Git và cluster khớp nhau", en: "Git and the cluster match" },
                  { vi: "Dùng được khi bật auto-sync", en: "Works with auto-sync on" },
                  { vi: "Có commit để review", en: "Leaves a commit to review" },
                ],
              },
              {
                name: { vi: "Nút Rollback", en: "Rollback button" },
                items: [
                  { vi: "Git vẫn giữ bản lỗi, phải sửa sau", en: "Git still holds the bad version" },
                  { vi: "Phải tắt auto-sync trước", en: "Needs auto-sync turned off first" },
                  { vi: "Không tạo commit nào", en: "Creates no commit" },
                ],
              },
            ],
          },
        },
        {
          id: "argo-rollouts",
          title: { vi: "Canary deployment với Argo Rollouts", en: "Canary deployments with Argo Rollouts" },
          key: {
            vi: "Argo Rollouts tăng traffic vào bản mới từng bước và tự dừng khi metric xấu.",
            en: "Argo Rollouts sends traffic to the new version step by step and aborts when metrics go bad.",
          },
          points: [
            {
              vi: "Resource `Rollout` thay cho Deployment, mỗi bước khai bằng `setWeight` và `pause`.",
              en: "A `Rollout` replaces the Deployment, with steps defined by `setWeight` and `pause`.",
            },
            {
              vi: "`AnalysisRun` truy vấn Prometheus để quyết định đi tiếp hay dừng.",
              en: "An `AnalysisRun` queries Prometheus to decide whether to continue or abort.",
            },
            {
              vi: "Thiếu ingress hoặc service mesh thì tỉ lệ chỉ theo số Pod.",
              en: "Without an ingress controller or service mesh, the share only follows the Pod count.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "`setWeight: 10`, rồi phân tích", en: "`setWeight: 10`, then analysis" }, value: 10, show: "10%" },
              { label: { vi: "`setWeight: 50`, rồi phân tích", en: "`setWeight: 50`, then analysis" }, value: 50, show: "50%" },
              { label: { vi: "Qua hết các bước", en: "All steps passed" }, value: 100, show: "100%" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "GitOps khác deploy kiểu push từ CI thế nào?",
            en: "GitOps vs push-based deploys from CI?",
          },
          a: {
            vi: "Với kiểu push, CI chạy `kubectl` hoặc `helm` nên phải giữ quyền vào cluster. Với GitOps, Argo CD trong cluster tự kéo cấu hình từ Git, nên CI không cần quyền đó. Argo CD còn phát hiện khi ai đó sửa tay làm cluster lệch với Git.",
            en: "With push, CI runs `kubectl` or `helm`, so it must hold cluster credentials. With GitOps, Argo CD inside the cluster pulls the configuration from Git, so CI doesn't need them. Argo CD also detects when a manual edit makes the cluster drift from Git.",
          },
          question: { topic: "devops", slug: "gitops-argocd-vs-push-deploy" },
        },
        {
          q: {
            vi: "Sync wave dùng để làm gì?",
            en: "What are sync waves for?",
          },
          a: {
            vi: "Sync wave xếp thứ tự các resource trong một lần sync, ví dụ CRD và ConfigMap trước, app sau, Ingress cuối. Argo CD đợi wave trước healthy rồi mới chạy wave tiếp. Migration thì em thường để ở hook `PreSync`, chạy trước mọi wave.",
            en: "Sync waves order the resources within one sync, for example CRDs and ConfigMaps first, then the app, then the Ingress. Argo CD waits for a wave to be healthy before starting the next. I usually put migrations in a `PreSync` hook, which runs before every wave.",
          },
          question: { topic: "devops", slug: "argocd-app-of-apps-sync-waves" },
        },
        {
          q: {
            vi: "Canary với Argo Rollouts chạy thế nào?",
            en: "How does a canary with Argo Rollouts work?",
          },
          a: {
            vi: "Rollout đưa một phần nhỏ traffic, ví dụ 10%, vào bản mới rồi dừng để đo tỉ lệ lỗi và latency. Metric tốt thì tăng lên 50% rồi 100%. Metric xấu thì Rollout tự huỷ và đưa traffic về bản cũ.",
            en: "The Rollout sends a small share of traffic, say 10%, to the new version and pauses to measure error rate and latency. If the metrics are good it moves to 50% and then 100%. If they are bad it aborts and sends traffic back to the old version.",
          },
          question: { topic: "devops", slug: "argo-rollouts-canary-analysis" },
        },
      ],
      recall: [
        {
          vi: "GitOps: cluster phải khớp với cấu hình trong Git.",
          en: "GitOps: the cluster must match the configuration in Git.",
        },
        {
          vi: "CI sửa tag trong Git, Argo CD deploy.",
          en: "CI updates the tag in Git; Argo CD deploys.",
        },
        {
          vi: "Self-heal hoàn tác thay đổi bằng `kubectl edit`.",
          en: "Self-heal reverts changes made with `kubectl edit`.",
        },
        {
          vi: "`PreSync` chạy trước, rồi wave số nhỏ tới lớn.",
          en: "`PreSync` runs first, then waves from low to high.",
        },
        {
          vi: "Rollback bằng `git revert`, không sửa thẳng cluster.",
          en: "Roll back with `git revert`, not by editing the cluster.",
        },
        {
          vi: "Argo Rollouts chạy canary và tự dừng khi lỗi.",
          en: "Argo Rollouts runs canaries and aborts on failure.",
        },
      ],
    },
    {
      id: "observability",
      title: { vi: "Observability: metric, log, trace", en: "Observability: metrics, logs, traces" },
      topics: ["devops"],
      picture: "metrics",
      blocks: [
        {
          id: "prometheus-pull",
          title: { vi: "Prometheus lấy metric theo mô hình pull", en: "How Prometheus pulls metrics" },
          key: {
            vi: "Prometheus định kỳ gọi endpoint metric của từng ứng dụng và lưu theo thời gian.",
            en: "Prometheus regularly calls each application's metrics endpoint and stores the values over time.",
          },
          points: [
            {
              vi: "Spring Boot cần `micrometer-registry-prometheus` để có endpoint `/actuator/prometheus`.",
              en: "Spring Boot needs `micrometer-registry-prometheus` to expose `/actuator/prometheus`.",
            },
            {
              vi: "`scrape_interval` mặc định là 1 phút, có thể đặt ngắn hơn.",
              en: "`scrape_interval` defaults to 1 minute and can be set shorter.",
            },
            {
              vi: "Job chạy rồi thoát ngay thì đẩy metric qua Pushgateway.",
              en: "Jobs that run and exit quickly push metrics through the Pushgateway.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Prometheus", { vi: "Ứng dụng", en: "Application" }],
            steps: [
              { lane: 0, text: "`GET /actuator/prometheus`", to: true },
              { lane: 1, text: { vi: "trả metric dạng text", en: "returns metrics as text" }, to: true },
              { lane: 0, text: { vi: "lưu giá trị kèm thời điểm", en: "stores the values with a timestamp" } },
              { lane: 0, text: { vi: "lần sau: `GET /actuator/prometheus`", en: "next time: `GET /actuator/prometheus`" }, to: true },
              { lane: 1, text: { vi: "app đã dừng, không trả lời", en: "the app is down, no answer" }, bad: true },
              { lane: 0, text: { vi: "ghi `up` bằng 0", en: "records `up` as 0" } },
            ],
          },
          wide: true,
        },
        {
          id: "cardinality",
          title: { vi: "High cardinality trong Prometheus", en: "High cardinality in Prometheus" },
          key: {
            vi: "Mỗi tổ hợp label tạo một time series, nên label như userId làm Prometheus hết RAM.",
            en: "Every label combination creates a time series, so a label like userId exhausts Prometheus's memory.",
          },
          points: [
            {
              vi: "Nên dùng label ít giá trị như method, status, route `/orders/{id}`.",
              en: "Use labels with few values: method, status, a route like `/orders/{id}`.",
            },
            {
              vi: "Thông tin từng user, từng request để ở log và trace.",
              en: "Per-user and per-request details belong in logs and traces.",
            },
            {
              vi: "Histogram nhân thêm số bucket vào số time series.",
              en: "A histogram multiplies the series count by its number of buckets.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: "method (5) x status (6)", value: 30, show: "30 series" },
              { label: { vi: "thêm route (50)", en: "plus route (50)" }, value: 1500, show: { vi: "1.500 series", en: "1,500 series" } },
              { label: { vi: "thêm userId (1 triệu)", en: "plus userId (1 million)" }, value: 1_500_000_000, show: { vi: "1,5 tỷ series", en: "1.5 billion series" } },
            ],
          },
        },
        {
          id: "promql",
          title: { vi: "PromQL: rate và histogram_quantile", en: "PromQL: rate and histogram_quantile" },
          key: {
            vi: "Em dùng `rate()` để tính tốc độ tăng của counter và `histogram_quantile` để tính p99.",
            en: "I use `rate()` for how fast a counter grows and `histogram_quantile` for p99.",
          },
          points: [
            {
              vi: "Khoảng thời gian trong `rate` nên dài ít nhất 4 lần scrape.",
              en: "The `rate` window should cover at least 4 scrape intervals.",
            },
            {
              vi: "Trung bình p99 của các Pod không phải p99 chung.",
              en: "The average of per-Pod p99s is not the overall p99.",
            },
            {
              vi: "Spring Boot chỉ xuất bucket khi bật `percentiles-histogram`.",
              en: "Spring Boot exports buckets only when `percentiles-histogram` is on.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "sum(rate(http_server_requests_seconds_count{status=~\"5..\"}[5m]))", note: { vi: "lỗi 5xx mỗi giây", en: "5xx per second" } },
              { code: "histogram_quantile(0.99, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))", note: { vi: "latency p99, phải cộng bucket theo le trước", en: "p99 latency, sum the buckets by le first" } },
            ],
          },
        },
        {
          id: "alertmanager-grafana",
          title: { vi: "Gửi cảnh báo với Alertmanager, xem bằng Grafana", en: "Alerting with Alertmanager, viewing in Grafana" },
          key: {
            vi: "Prometheus kiểm tra điều kiện cảnh báo, Alertmanager gom và gửi đi, Grafana vẽ biểu đồ.",
            en: "Prometheus checks alert conditions, Alertmanager groups and sends them, Grafana draws the charts.",
          },
          points: [
            {
              vi: "`for: 5m` chỉ báo khi điều kiện kéo dài đủ 5 phút.",
              en: "`for: 5m` fires only when the condition lasts 5 minutes.",
            },
            {
              vi: "Inhibition: node hỏng thì không gửi cảnh báo của Pod trên đó.",
              en: "Inhibition: when a node is down, alerts for its Pods aren't sent.",
            },
            {
              vi: "Silence tạm tắt cảnh báo trong lúc bảo trì đã báo trước.",
              en: "A silence mutes alerts during planned maintenance.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "Prometheus",
              note: { vi: "lưu metric, kiểm tra rule", en: "stores metrics, checks rules" },
              children: [
                {
                  label: "Alertmanager",
                  note: { vi: "gom nhóm rồi gửi", en: "groups, then sends" },
                  children: [
                    { label: "Slack", note: "warning" },
                    { label: "PagerDuty", note: "critical" },
                  ],
                },
                { label: "Grafana", note: { vi: "đọc metric để vẽ", en: "reads metrics to draw charts" } },
              ],
            },
          },
        },
        {
          id: "loki-vs-elk",
          title: { vi: "Lưu log tập trung: Loki và ELK", en: "Centralised logs: Loki vs ELK" },
          key: {
            vi: "Loki chỉ index label nên rẻ; ELK index toàn bộ nội dung nên tìm mạnh hơn.",
            en: "Loki indexes only labels, so it is cheap; ELK indexes the full text, so it searches better.",
          },
          points: [
            {
              vi: "Ghi log JSON kèm traceId để tìm mọi log của một request.",
              en: "Log JSON with a traceId to find every log line of one request.",
            },
            {
              vi: "Không đặt traceId làm label Loki vì có quá nhiều giá trị.",
              en: "Don't make traceId a Loki label: it has far too many values.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Loki",
                items: [
                  { vi: "Chỉ index label", en: "Indexes labels only" },
                  { vi: "Lưu ở object storage, chi phí thấp", en: "Object storage, low cost" },
                  { vi: "Hợp với log app có traceId", en: "Suits app logs with a traceId" },
                ],
              },
              {
                name: "ELK",
                items: [
                  { vi: "Index toàn bộ nội dung", en: "Indexes the full text" },
                  { vi: "Cần nhiều RAM và đĩa, chi phí cao", en: "Needs memory and disk, high cost" },
                  { vi: "Hợp với tìm kiếm, phân tích sâu", en: "Suits search and deep analysis" },
                ],
              },
            ],
          },
        },
        {
          id: "otel-collector",
          title: { vi: "Thu trace, metric, log với OpenTelemetry Collector", en: "Collecting telemetry with the OpenTelemetry Collector" },
          key: {
            vi: "Ứng dụng gửi trace, metric, log tới Collector, rồi Collector chuyển tới nơi lưu.",
            en: "Applications send traces, metrics and logs to the Collector, which forwards them to storage.",
          },
          points: [
            {
              vi: "Đổi nơi lưu thì chỉ sửa cấu hình Collector, không sửa code.",
              en: "To change storage, edit the Collector config, not the code.",
            },
            {
              vi: "Java agent tự tạo trace cho HTTP, JDBC và Kafka.",
              en: "The Java agent creates traces for HTTP, JDBC and Kafka by itself.",
            },
            {
              vi: "Tail sampling giữ trace lỗi hoặc chậm để giảm dung lượng.",
              en: "Tail sampling keeps failed or slow traces to save space.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "receivers", items: [{ vi: "OTLP từ ứng dụng", en: "OTLP from apps" }] },
              { label: "processors", items: ["tail_sampling", "batch"] },
              { label: "exporters", items: ["Tempo: trace", "Prometheus: metric", "Loki: log"] },
            ],
          },
        },
        {
          id: "golden-signals",
          title: { vi: "Bốn golden signals để giám sát service", en: "The four golden signals of monitoring" },
          key: {
            vi: "Bốn golden signals cần theo dõi ở mỗi service là latency, traffic, errors và saturation.",
            en: "The four golden signals to watch on every service are latency, traffic, errors and saturation.",
          },
          points: [
            {
              vi: "RED gồm rate, errors, duration, dùng cho service nhận request.",
              en: "RED means rate, errors, duration, for services that take requests.",
            },
            {
              vi: "USE gồm utilization, saturation, errors, dùng cho CPU, RAM, đĩa.",
              en: "USE means utilization, saturation, errors, for CPU, memory and disks.",
            },
            {
              vi: "Request lỗi trả về rất nhanh, nên đo latency của nó riêng.",
              en: "Failed requests often return fast, so measure their latency separately.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Tín hiệu", en: "Signal" }, { vi: "Đo bằng", en: "Measured by" }],
            rows: [
              ["Latency", "p50 / p99"],
              ["Traffic", "req/s"],
              ["Errors", { vi: "tỉ lệ 5xx", en: "5xx ratio" }],
              ["Saturation", { vi: "CPU, pool kết nối, hàng đợi", en: "CPU, connection pool, queue" }],
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Cardinality cao là gì, vì sao nguy hiểm?",
            en: "What is high cardinality and why is it dangerous?",
          },
          a: {
            vi: "Cardinality là số tổ hợp giá trị label của một metric. Mỗi tổ hợp là một time series Prometheus phải giữ trong RAM, nên thêm label như userId có thể tạo hàng triệu series và làm Prometheus hết bộ nhớ. Em chỉ dùng label có ít giá trị.",
            en: "Cardinality is the number of label value combinations of a metric. Each one is a time series Prometheus keeps in memory, so a label like userId can create millions of series and run it out of memory. I only use labels with few values.",
          },
          question: { topic: "devops", slug: "prometheus-pull-model-cardinality" },
        },
        {
          q: {
            vi: "Tính p99 latency bằng PromQL thế nào?",
            en: "How do you compute p99 latency in PromQL?",
          },
          a: {
            vi: "Em lấy `rate` của các bucket histogram, cộng lại theo label `le` bằng `sum by (le)`, rồi đưa vào `histogram_quantile(0.99, ...)`. Kết quả là ước lượng, độ chính xác phụ thuộc vào cách chia bucket.",
            en: "I take the `rate` of the histogram buckets, add them up with `sum by (le)`, and pass that to `histogram_quantile(0.99, ...)`. The result is an estimate whose accuracy depends on the bucket boundaries.",
          },
          question: { topic: "devops", slug: "promql-rate-irate-histogram-quantile" },
        },
        {
          q: {
            vi: "Golden signals gồm những gì?",
            en: "What are the golden signals?",
          },
          a: {
            vi: "Gồm latency là thời gian trả lời, traffic là lượng request, errors là tỉ lệ lỗi và saturation là mức tài nguyên đã dùng, ví dụ connection pool gần đầy. Với service mới, em làm dashboard cho bốn chỉ số này trước.",
            en: "They are latency, how long responses take; traffic, how many requests arrive; errors, the failure rate; and saturation, how full resources are, such as a nearly exhausted connection pool. For a new service I build a dashboard of these four first.",
          },
          question: { topic: "devops", slug: "golden-signals-red-use" },
        },
      ],
      recall: [
        {
          vi: "Prometheus chủ động gọi ứng dụng để lấy metric.",
          en: "Prometheus calls applications to fetch metrics.",
        },
        {
          vi: "Không dùng userId làm label của metric.",
          en: "Don't use userId as a metric label.",
        },
        {
          vi: "Dùng `rate()` với counter, `histogram_quantile` cho p99.",
          en: "Use `rate()` on counters, `histogram_quantile` for p99.",
        },
        {
          vi: "Alertmanager gom nhóm và gửi cảnh báo.",
          en: "Alertmanager groups and sends alerts.",
        },
        {
          vi: "Loki index label, ELK index toàn bộ nội dung.",
          en: "Loki indexes labels, ELK indexes the full text.",
        },
        {
          vi: "Golden signals: latency, traffic, errors, saturation.",
          en: "Golden signals: latency, traffic, errors, saturation.",
        },
      ],
    },
    {
      id: "sre-incidents",
      title: { vi: "SRE và xử lý sự cố", en: "SRE and incident response" },
      topics: ["devops"],
      picture: "monitor",
      blocks: [
        {
          id: "sli-slo-sla",
          title: { vi: "SLI, SLO và SLA khác nhau thế nào", en: "SLI vs SLO vs SLA" },
          key: {
            vi: "SLI là số đo, SLO là mục tiêu nội bộ, SLA là cam kết với khách.",
            en: "An SLI is the actual measurement, an SLO the internal target, an SLA the promise to customers.",
          },
          points: [
            {
              vi: "Ví dụ SLI: tỉ lệ request thành công dưới 300 ms.",
              en: "Example SLI: the share of requests that succeed within 300 ms.",
            },
            {
              vi: "SLO đặt cao hơn SLA để kịp sửa trước khi vi phạm.",
              en: "Set the SLO above the SLA so you can fix things before breaking the promise.",
            },
            {
              vi: "Mục tiêu 100% rất tốn kém và không còn chỗ để deploy.",
              en: "A 100% target is very expensive and leaves no room to deploy.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "SLI", note: { vi: "đo được 99,95%", en: "measured at 99.95%" } },
              { label: "SLO", note: { vi: "mục tiêu nội bộ 99,9%", en: "internal target of 99.9%" } },
              { label: "SLA", note: { vi: "cam kết với khách 99,5%", en: "99.5% promised to customers" } },
            ],
          },
          hook: {
            vi: "SLI xuống dưới SLO thì nhóm xử lý ngay, trước khi vi phạm SLA.",
            en: "When the SLI drops below the SLO, the team acts before the SLA is broken.",
          },
        },
        {
          id: "error-budget",
          title: { vi: "Error budget và burn rate", en: "Error budget and burn rate" },
          key: {
            vi: "Error budget là phần lỗi được phép, bằng 100% trừ SLO.",
            en: "The error budget is the failure you may allow: 100% minus the SLO.",
          },
          points: [
            {
              vi: "Burn rate là tốc độ dùng budget so với mức cho phép.",
              en: "Burn rate is how fast the budget is spent relative to the allowed pace.",
            },
            {
              vi: "Burn rate 14,4 trong 1 giờ dùng 2% budget của 30 ngày.",
              en: "A burn rate of 14.4 for 1 hour spends 2% of a 30-day budget.",
            },
            {
              vi: "Hết budget thì ngừng ra tính năng để sửa độ ổn định.",
              en: "When the budget is spent, pause new features and fix reliability.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "SLO 99%, được lỗi mỗi 30 ngày", en: "SLO 99%, downtime allowed per 30 days" }, value: 432, show: { vi: "7,2 giờ", en: "7.2 hours" } },
              { label: { vi: "SLO 99,9%", en: "SLO 99.9%" }, value: 43.2, show: { vi: "43 phút", en: "43 minutes" } },
              { label: { vi: "SLO 99,99%", en: "SLO 99.99%" }, value: 4.32, show: { vi: "4,3 phút", en: "4.3 minutes" } },
            ],
          },
        },
        {
          id: "on-call-runbook",
          title: { vi: "Trực on-call và runbook xử lý sự cố", en: "On-call duty and incident runbooks" },
          key: {
            vi: "Khi có sự cố, em khôi phục dịch vụ trước rồi mới tìm nguyên nhân gốc.",
            en: "In an incident I restore the service first and look for the root cause afterwards.",
          },
          points: [
            {
              vi: "Runbook ghi dấu hiệu, lệnh cần chạy, khi nào gọi thêm người.",
              en: "A runbook lists the symptoms, the commands to run and when to call for help.",
            },
            {
              vi: "Incident commander điều phối và quyết định, không trực tiếp sửa lỗi.",
              en: "The incident commander coordinates and decides but doesn't do the fixing.",
            },
            {
              vi: "Sự cố bắt đầu ngay sau deploy thì rollback trước tiên.",
              en: "If the incident began right after a deploy, roll back first.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "phát hiện", en: "detect" },
              { vi: "phân loại", en: "triage" },
              { vi: "giảm thiệt hại", en: "mitigate" },
              { vi: "khắc phục", en: "resolve" },
              "postmortem",
            ],
          },
        },
        {
          id: "postmortem",
          title: { vi: "Viết postmortem không đổ lỗi (blameless)", en: "Writing a blameless postmortem" },
          key: {
            vi: "Postmortem ghi lại sự cố và cách ngăn lặp lại, không quy lỗi cho cá nhân.",
            en: "A postmortem records the incident and how to prevent it, without blaming anyone.",
          },
          hook: {
            vi: "Kết luận \"lần sau cẩn thận hơn\" là dấu hiệu chưa tìm ra nguyên nhân gốc.",
            en: "Concluding \"be more careful next time\" means the root cause hasn't been found.",
          },
          points: [
            {
              vi: "5 whys là hỏi tại sao liên tiếp để tìm nguyên nhân.",
              en: "The 5 whys technique keeps asking why until it reaches the root cause.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "Postmortem",
              children: [
                { label: { vi: "Diễn biến theo giờ", en: "Timeline" } },
                { label: { vi: "Ảnh hưởng", en: "Impact" }, note: { vi: "bao nhiêu người, bao lâu", en: "how many users, how long" } },
                { label: { vi: "Nguyên nhân gốc", en: "Root cause" } },
                { label: { vi: "Việc cần làm", en: "Actions" }, note: { vi: "có người nhận và hạn", en: "with an owner and a deadline" } },
              ],
            },
          },
        },
        {
          id: "crashloop-oomkilled",
          title: { vi: "Xử lý Pod Java bị OOMKilled", en: "Fixing an OOMKilled Java Pod" },
          key: {
            vi: "OOMKilled nghĩa là container dùng quá memory limit nên bị kernel kill, exit code 137.",
            en: "OOMKilled means the container exceeded its memory limit and the kernel killed it, exit code 137.",
          },
          points: [
            {
              vi: "`kubectl logs --previous` đọc log của lần chạy trước khi bị kill.",
              en: "`kubectl logs --previous` shows the logs of the run that was killed.",
            },
            {
              vi: "Tăng limit mà RAM vẫn tăng mãi thì nghi memory leak.",
              en: "If memory keeps growing after raising the limit, suspect a memory leak.",
            },
            {
              vi: "Exit code 137 không kèm OOMKilled có thể do liveness probe lỗi.",
              en: "Exit code 137 without OOMKilled can come from a failing liveness probe.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Memory limit của container", en: "Container memory limit" }, value: 1024, show: "1024 MiB" },
              { label: { vi: "Heap tối đa với `-XX:MaxRAMPercentage=75`", en: "Maximum heap with `-XX:MaxRAMPercentage=75`" }, value: 768, show: "768 MiB" },
              {
                label: { vi: "Còn lại cho metaspace, stack của thread, direct buffer", en: "Left for metaspace, thread stacks, direct buffers" },
                value: 256,
                show: "256 MiB",
              },
            ],
          },
          hook: {
            vi: "`kubectl describe pod` cho biết Reason, `kubectl top pod` cho biết RAM đang dùng (cần metrics-server).",
            en: "`kubectl describe pod` shows the Reason; `kubectl top pod` shows current memory use (needs metrics-server).",
          },
          wide: true,
        },
        {
          id: "disk-full",
          title: { vi: "Xử lý server Linux bị đầy đĩa", en: "Fixing a full disk on Linux" },
          key: {
            vi: "Em tìm phân vùng đầy bằng `df`, rồi tìm thư mục chiếm chỗ bằng `du`.",
            en: "I find the full partition with `df`, then the directory taking the space with `du`.",
          },
          points: [
            {
              vi: "Xoá file đang mở chỉ giải phóng đĩa khi tiến trình đóng.",
              en: "Deleting an open file frees no space until the process closes it.",
            },
            {
              vi: "Quá nhiều file nhỏ làm hết inode dù đĩa còn dung lượng.",
              en: "Too many small files use up inodes even with disk space left.",
            },
            {
              vi: "Dọn xong thì đặt giới hạn log để không bị lại.",
              en: "After cleaning up, set log limits so it doesn't happen again.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Không ghi được file", en: "Can't write files" },
              children: [
                {
                  label: { vi: "Hết dung lượng", en: "Out of space" },
                  note: "`df -h`",
                  children: [
                    { label: { vi: "Thư mục lớn", en: "Large directories" }, note: "`du -xh / --max-depth=2 | sort -h | tail`" },
                    { label: { vi: "File đã xoá, tiến trình còn mở", en: "Deleted files still open" }, note: "`lsof +L1`" },
                    { label: { vi: "Image, build cache", en: "Images, build cache" }, note: "`docker system df`" },
                  ],
                },
                { label: { vi: "Hết inode", en: "Out of inodes" }, note: "`df -i`" },
              ],
            },
          },
          hook: {
            vi: "File log đang được ghi thì làm rỗng bằng `truncate -s 0 app.log`, đĩa trống ngay mà không cần restart app.",
            en: "Empty a log that is still being written with `truncate -s 0 app.log`: space is freed at once, no app restart needed.",
          },
        },
        {
          id: "dns-debug",
          title: { vi: "Debug lỗi DNS trong Kubernetes", en: "Debugging DNS in Kubernetes" },
          key: {
            vi: "Em phân giải tên Service từ trong Pod, rồi kiểm tra Pod và log của CoreDNS.",
            en: "I resolve the Service name from inside the Pod, then check the CoreDNS Pods and logs.",
          },
          points: [
            {
              vi: "Image không có `nslookup` thì gắn container tạm bằng `kubectl debug`.",
              en: "If the image has no `nslookup`, attach a temporary container with `kubectl debug`.",
            },
            {
              vi: "Log CoreDNS: `kubectl -n kube-system logs -l k8s-app=kube-dns`",
              en: "CoreDNS logs: `kubectl -n kube-system logs -l k8s-app=kube-dns`",
            },
            {
              vi: "NetworkPolicy chặn cổng 53 cũng làm mọi tên không phân giải được.",
              en: "A NetworkPolicy blocking port 53 also makes every lookup fail.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Pod", "CoreDNS"],
            steps: [
              { lane: 0, text: { vi: "hỏi `example.com.prod.svc.cluster.local`", en: "asks for `example.com.prod.svc.cluster.local`" }, to: true },
              { lane: 1, text: { vi: "không có (NXDOMAIN)", en: "not found (NXDOMAIN)" }, to: true },
              { lane: 0, text: { vi: "thử các đuôi còn lại, cũng không có", en: "tries the other suffixes, also not found" } },
              { lane: 0, text: { vi: "hỏi `example.com`", en: "asks for `example.com`" }, to: true },
              { lane: 1, text: { vi: "trả về IP", en: "returns the IP" }, to: true },
            ],
          },
          hook: {
            vi: "Với `ndots:5` trong `/etc/resolv.conf`, tên miền ngoài bị thử thêm đuôi cluster trước.",
            en: "With `ndots:5` in `/etc/resolv.conf`, external names are first tried with the cluster suffixes.",
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Error budget là gì, dùng để quyết định gì?",
            en: "What is an error budget and what does it decide?",
          },
          a: {
            vi: "Error budget là phần lỗi được phép, bằng 100% trừ SLO. SLO 99,9% thì mỗi 30 ngày được lỗi khoảng 43 phút. Còn budget thì nhóm tiếp tục ra tính năng, hết budget thì dừng lại để sửa độ ổn định.",
            en: "The error budget is the failure you may allow: 100% minus the SLO. A 99.9% SLO allows about 43 minutes per 30 days. While budget remains the team keeps shipping features; once it is spent, the team stops to fix reliability.",
          },
          question: { topic: "devops", slug: "slo-error-budget-policy" },
        },
        {
          q: {
            vi: "Pod Spring Boot bị OOMKilled liên tục, xử lý thế nào?",
            en: "A Spring Boot pod keeps getting OOMKilled. What do you do?",
          },
          a: {
            vi: "Em xác nhận Reason là OOMKilled bằng `kubectl describe pod`, rồi so heap tối đa với memory limit. Nếu heap gần bằng limit thì em đặt `MaxRAMPercentage` khoảng 75 hoặc tăng limit. Nếu RAM vẫn tăng đều theo thời gian thì em lấy heap dump để tìm memory leak.",
            en: "I confirm the Reason is OOMKilled with `kubectl describe pod`, then compare the maximum heap with the memory limit. If the heap is close to the limit I set `MaxRAMPercentage` to around 75 or raise the limit. If memory still climbs steadily I take a heap dump to look for a leak.",
          },
          question: { topic: "devops", slug: "jvm-container-crashloop-oomkilled-debug" },
        },
        {
          q: {
            vi: "Server báo đầy đĩa, làm gì trước?",
            en: "The server's disk is full. What first?",
          },
          a: {
            vi: "Em chạy `df -h` để biết phân vùng nào đầy, rồi `du` để tìm thư mục lớn, thường là log hoặc image Docker. Nếu xoá file mà đĩa không giảm, em dùng `lsof +L1` tìm tiến trình còn mở file đó. Sau cùng em đặt giới hạn log để không bị lại.",
            en: "I run `df -h` to see which partition is full, then `du` to find the large directory, usually logs or Docker images. If deleting files frees nothing, `lsof +L1` shows the process still holding them open. Finally I set log limits so it doesn't happen again.",
          },
          question: { topic: "devops", slug: "log-disk-full-journald-logrotate-docker" },
        },
      ],
      recall: [
        {
          vi: "SLI là số đo, SLO mục tiêu, SLA cam kết.",
          en: "SLI is the measurement, SLO the target, SLA the promise.",
        },
        {
          vi: "Hết error budget thì ưu tiên sửa độ ổn định.",
          en: "When the error budget is spent, fix reliability first.",
        },
        {
          vi: "Gặp sự cố, khôi phục trước, tìm nguyên nhân sau.",
          en: "In an incident, restore first and find the cause later.",
        },
        {
          vi: "Postmortem ghi việc cần làm, người nhận và hạn.",
          en: "A postmortem lists actions with owners and deadlines.",
        },
        {
          vi: "OOMKilled là container dùng quá memory limit.",
          en: "OOMKilled means the container exceeded its memory limit.",
        },
        {
          vi: "Đầy đĩa thì chạy `df`, `du`, rồi `lsof +L1`.",
          en: "For a full disk run `df`, `du`, then `lsof +L1`.",
        },
      ],
    },
    {
      id: "devsecops",
      title: { vi: "DevSecOps và quản lý secret", en: "DevSecOps and secret management" },
      topics: ["devops"],
      picture: "shield",
      blocks: [
        {
          id: "pipeline-scans",
          title: { vi: "Quét bảo mật trong pipeline: SAST, SCA", en: "Security scans in the pipeline: SAST, SCA" },
          key: {
            vi: "Mỗi PR được quét code, dependency và image; lỗ hổng nghiêm trọng thì chặn merge.",
            en: "Every PR has its code, dependencies and image scanned; critical vulnerabilities block the merge.",
          },
          points: [
            {
              vi: "SAST quét code mình viết, công cụ có Semgrep và CodeQL.",
              en: "SAST scans the code we write, with tools like Semgrep and CodeQL.",
            },
            {
              vi: "SCA tìm thư viện có lỗ hổng, công cụ có Dependabot, Trivy.",
              en: "SCA finds vulnerable libraries, with tools like Dependabot and Trivy.",
            },
            {
              vi: "Chỉ chặn lỗi CRITICAL đã có bản vá để PR không kẹt.",
              en: "Block only CRITICALs that have a fix, so PRs don't get stuck.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "pre-commit", items: [{ vi: "gitleaks: secret", en: "gitleaks: secrets" }] },
              {
                label: "pull request",
                items: [{ vi: "gitleaks: secret", en: "gitleaks: secrets" }, "CodeQL: code", { vi: "Dependabot: thư viện", en: "Dependabot: libraries" }],
              },
              { label: { vi: "sau build", en: "after the build" }, items: ["Trivy: image", { vi: "tạo SBOM", en: "create the SBOM" }] },
              { label: { vi: "đang chạy", en: "running" }, items: [{ vi: "Trivy: quét lại image", en: "Trivy: rescan the image" }] },
            ],
          },
          wide: true,
        },
        {
          id: "trivy-sbom",
          title: { vi: "Quét image bằng Trivy và tạo SBOM", en: "Scanning images with Trivy and creating an SBOM" },
          key: {
            vi: "SBOM là danh sách mọi thư viện và gói có trong image, kèm version.",
            en: "An SBOM is a list of every library and package in the image, with versions.",
          },
          points: [
            {
              vi: "CVE mới xuất hiện, tra SBOM để biết image nào bị dính.",
              en: "When a new CVE appears, the SBOMs show which images are affected.",
            },
            {
              vi: "Hai định dạng SBOM phổ biến là CycloneDX và SPDX.",
              en: "The two common SBOM formats are CycloneDX and SPDX.",
            },
            {
              vi: "Nên quét lại image đang chạy vì luôn có CVE mới.",
              en: "Rescan running images, because new CVEs keep appearing.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "trivy image --severity CRITICAL --ignore-unfixed --exit-code 1 app:$SHA", note: { vi: "có CRITICAL đã có bản vá thì job lỗi", en: "a fixable CRITICAL fails the job" } },
              { code: "trivy image --format cyclonedx -o sbom.json app:$SHA", note: { vi: "xuất SBOM", en: "export the SBOM" } },
            ],
          },
        },
        {
          id: "least-privilege",
          title: { vi: "Least privilege với IAM và RBAC", en: "Least privilege with IAM and RBAC" },
          key: {
            vi: "Least privilege nghĩa là mỗi service, pipeline chỉ có đúng quyền nó cần dùng.",
            en: "Least privilege means each service and pipeline has only the permissions it uses.",
          },
          points: [
            {
              vi: "Pod trên EKS lấy quyền AWS qua IRSA hoặc Pod Identity.",
              en: "Pods on EKS get AWS permissions through IRSA or Pod Identity.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Quá rộng", en: "Too broad" },
                items: [
                  "`Action: *`",
                  "`Resource: *`",
                  { vi: "Nhiều service chung một IAM role", en: "Several services share one IAM role" },
                  { vi: "App dùng ServiceAccount `default`", en: "The app uses the `default` ServiceAccount" },
                ],
              },
              {
                name: { vi: "Vừa đủ", en: "Just enough" },
                items: [
                  "`s3:GetObject`, `s3:PutObject`",
                  { vi: "Object trong đúng một bucket", en: "Objects in exactly one bucket" },
                  { vi: "Mỗi service một IAM role", en: "One IAM role per service" },
                  { vi: "ServiceAccount riêng, RBAC trong một namespace", en: "Its own ServiceAccount, RBAC in one namespace" },
                ],
              },
            ],
          },
        },
        {
          id: "secrets-kubernetes",
          title: { vi: "Vault, External Secrets và Sealed Secrets", en: "Vault, External Secrets and Sealed Secrets" },
          key: {
            vi: "Secret thật để ở kho bên ngoài như Vault, rồi đồng bộ vào Kubernetes.",
            en: "Real secrets live in an external store such as Vault and are synced into Kubernetes.",
          },
          points: [
            {
              vi: "Không commit manifest Secret lên Git vì base64 giải mã được ngay.",
              en: "Never commit a Secret manifest to Git: base64 decodes instantly.",
            },
            {
              vi: "Ai tạo được Pod trong namespace thì đọc được Secret ở đó.",
              en: "Anyone who can create Pods in a namespace can read its Secrets.",
            },
          ],
          hook: {
            vi: "External Secrets vẫn tạo Secret trong cluster, nên vẫn cần mã hoá etcd và giới hạn bằng RBAC.",
            en: "External Secrets still creates a Secret in the cluster, so etcd encryption and RBAC limits are still needed.",
          },
          art: {
            kind: "table",
            head: [{ vi: "Cách", en: "Option" }, { vi: "Hoạt động", en: "How it works" }, { vi: "Hợp với", en: "Best for" }],
            rows: [
              ["Vault", { vi: "kho secret tự vận hành, cấp mật khẩu tạm có hạn", en: "a store you run, issuing short-lived passwords" }, { vi: "nhiều team, nhiều cloud", en: "many teams, many clouds" }],
              ["External Secrets", { vi: "đồng bộ từ Secrets Manager, Vault", en: "syncs from Secrets Manager, Vault" }, { vi: "đã có kho của cloud", en: "an existing cloud store" }],
              ["Sealed Secrets", { vi: "mã hoá, commit được lên Git", en: "encrypted, safe to commit" }, { vi: "GitOps nhỏ, không kho ngoài", en: "small GitOps, no external store" }],
            ],
          },
        },
        {
          id: "image-signing",
          title: { vi: "Ký và xác minh image bằng cosign", en: "Signing and verifying images with cosign" },
          key: {
            vi: "CI ký image sau khi build, cluster chỉ chạy image có chữ ký hợp lệ.",
            en: "CI signs the image after building it, and the cluster runs only images with a valid signature.",
          },
          points: [
            {
              vi: "Ký keyless dùng danh tính OIDC của CI, không phải giữ key.",
              en: "Keyless signing uses the CI's OIDC identity, so there is no key to store.",
            },
            {
              vi: "Ký theo digest vì tag có thể bị trỏ sang image khác.",
              en: "Sign by digest, because a tag can be moved to another image.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["CI", "Cluster"],
            steps: [
              { lane: 0, text: { vi: "push image, lấy digest `sha256:ab12...`", en: "pushes the image, gets digest `sha256:ab12...`" } },
              { lane: 0, text: { vi: "ký digest bằng `cosign sign`", en: "signs the digest with `cosign sign`" } },
              { lane: 0, text: { vi: "deploy image theo digest", en: "deploys the image by digest" }, to: true },
              { lane: 1, text: { vi: "Kyverno kiểm tra chữ ký rồi cho chạy", en: "Kyverno verifies the signature and allows it" } },
              { lane: 1, text: { vi: "image không có chữ ký: từ chối Pod", en: "unsigned image: the Pod is rejected" }, bad: true },
            ],
          },
          hook: {
            vi: "`cosign verify` cần `--certificate-identity-regexp` và `--certificate-oidc-issuer` để chỉ nhận chữ ký từ CI của mình.",
            en: "`cosign verify` needs `--certificate-identity-regexp` and `--certificate-oidc-issuer` to accept only our CI's signatures.",
          },
        },
        {
          id: "secret-leak",
          title: { vi: "Xử lý khi lộ secret trên Git", en: "Handling a secret leaked to Git" },
          key: {
            vi: "Lộ secret thì phải thu hồi và cấp secret mới ngay, trước khi dọn Git.",
            en: "When a secret leaks, revoke it and issue a new one before cleaning up Git.",
          },
          points: [
            {
              vi: "Xoá commit không đủ, vì bản clone và fork vẫn còn secret.",
              en: "Deleting the commit isn't enough: clones and forks still have the secret.",
            },
            {
              vi: "Xem CloudTrail để biết access key đã bị ai dùng chưa.",
              en: "Check CloudTrail to see whether anyone used the access key.",
            },
            {
              vi: "Cài gitleaks ở pre-commit và CI để chặn lần sau.",
              en: "Run gitleaks in pre-commit and CI to stop the next one.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "thu hồi", en: "revoke" },
              { vi: "cấp secret mới", en: "issue a new secret" },
              { vi: "kiểm tra audit log", en: "check audit logs" },
              { vi: "dọn lịch sử Git", en: "clean the Git history" },
              { vi: "chặn bằng gitleaks", en: "block with gitleaks" },
            ],
          },
          wide: true,
        },
      ],
      questions: [
        {
          q: {
            vi: "Pipeline DevSecOps gồm những bước quét nào?",
            en: "Which scans belong in a DevSecOps pipeline?",
          },
          a: {
            vi: "Em quét secret trước bằng gitleaks, rồi SAST cho code và SCA cho thư viện. Build xong thì quét image bằng Trivy và tạo SBOM. Pipeline chỉ chặn lỗ hổng CRITICAL đã có bản vá, phần còn lại tạo ticket để xử lý sau.",
            en: "I scan for secrets first with gitleaks, then run SAST on the code and SCA on the libraries. After the build I scan the image with Trivy and create an SBOM. The pipeline blocks only CRITICALs that have a fix; the rest become tickets.",
          },
          question: { topic: "devops", slug: "devsecops-pipeline-sast-sca-trivy-sbom" },
        },
        {
          q: {
            vi: "Quản lý secret cho CI và Kubernetes thế nào?",
            en: "How do you manage secrets for CI and Kubernetes?",
          },
          a: {
            vi: "Em để secret trong một kho như Vault hoặc AWS Secrets Manager. CI đăng nhập cloud bằng OIDC nên không lưu key lâu dài. Trong cluster, External Secrets Operator đồng bộ secret từ kho vào Kubernetes, và RBAC giới hạn ai được đọc.",
            en: "I keep secrets in a store such as Vault or AWS Secrets Manager. CI logs in to the cloud with OIDC, so it holds no long-lived keys. In the cluster, the External Secrets Operator syncs secrets into Kubernetes, and RBAC limits who can read them.",
          },
          question: { topic: "devops", slug: "secrets-management-ci-kubernetes" },
        },
        {
          q: {
            vi: "Lỡ commit secret lên repo, làm gì?",
            en: "A secret got committed to the repo. What now?",
          },
          a: {
            vi: "Em thu hồi secret và cấp cái mới ngay, kể cả khi repo là private. Sau đó em xem audit log để biết nó đã bị dùng chưa, rồi mới dọn lịch sử Git và bật gitleaks để chặn lần sau.",
            en: "I revoke the secret and issue a new one right away, even if the repo is private. Then I check the audit logs to see whether it was used, clean the Git history and turn on gitleaks to prevent a repeat.",
          },
          question: { topic: "devops", slug: "secret-committed-to-repo" },
        },
      ],
      recall: [
        {
          vi: "SAST quét code mình viết, SCA quét thư viện.",
          en: "SAST scans our code, SCA scans libraries.",
        },
        {
          vi: "SBOM cho biết image nào dính CVE mới.",
          en: "An SBOM shows which images a new CVE affects.",
        },
        {
          vi: "Mỗi service một IAM role, tránh quyền `*`.",
          en: "One IAM role per service; avoid `*` permissions.",
        },
        {
          vi: "Secret thật để ở Vault hoặc Secrets Manager.",
          en: "Keep real secrets in Vault or Secrets Manager.",
        },
        {
          vi: "Ký image theo digest, cluster kiểm tra chữ ký.",
          en: "Sign images by digest; the cluster verifies the signature.",
        },
        {
          vi: "Lộ secret thì thu hồi trước, dọn Git sau.",
          en: "If a secret leaks, revoke first and clean Git later.",
        },
      ],
    },
  ],
};
