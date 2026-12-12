import type { Notebook } from "../types";

// Sổ tay DevOps (id giữ `docker-devops`, mã gói NB_DOCKER_DEVOPS): Docker, Compose, CI/CD, Linux, Kubernetes, AWS, mạng,
// database, giám sát, Terraform. Thứ tự học trước học sau. Ví dụ đóng gói service Spring Boot + PostgreSQL. Luật độ dài ở types.ts.
export const dockerDevops: Notebook = {
  id: "docker-devops",
  title: { vi: "DevOps", en: "DevOps" },
  summary: {
    vi: "Docker, Compose, CI/CD, Linux, Kubernetes, AWS, mạng và giám sát, Terraform.",
    en: "Docker, Compose, CI/CD, Linux, Kubernetes, AWS, networking and monitoring, Terraform.",
  },
  priceVnd: 29_000,
  pages: [
    {
      id: "images-containers",
      title: { vi: "Image và container", en: "Images and containers" },
      topics: ["devops"],
      blocks: [
        {
          id: "image-vs-container",
          title: { vi: "Image và container", en: "Image vs container" },
          key: {
            vi: "Image là khuôn chỉ đọc; container là tiến trình chạy từ image đó.",
            en: "An image is a read-only template; a container is a process running from it.",
          },
          hook: {
            vi: "Image như class, container như object.",
            en: "Image is the class, container is the object.",
          },
          points: [
            {
              vi: "Container dùng chung kernel với host, không phải máy ảo.",
              en: "Containers share the host kernel; they are not VMs.",
            },
            {
              vi: "Ghi vào lớp ghi của container: xoá container là mất.",
              en: "Writes go to the container's writable layer: gone on removal.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["Dockerfile", "docker build", "image", "registry", "docker run", "container"],
          },
        },
        {
          id: "layers-cache",
          title: { vi: "Layer và cache", en: "Layers and the build cache" },
          key: {
            vi: "RUN, COPY, ADD tạo layer; một layer đổi thì mọi layer sau build lại.",
            en: "RUN, COPY, ADD create layers; change one and every layer after rebuilds.",
          },
          hook: {
            vi: "Ít đổi lên trên, hay đổi xuống dưới.",
            en: "Rarely changed on top, often changed below.",
          },
          points: [
            {
              vi: "`.dockerignore` bỏ `target/`, `.git`: context nhỏ, cache ổn định.",
              en: "`.dockerignore` drops `target/`, `.git`: small context, stable cache.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "COPY pom.xml .",
                note: { vi: "ít đổi", en: "rarely changes" },
              },
              {
                code: "RUN mvn dependency:go-offline",
                note: {
                  vi: "dùng cache khi pom không đổi",
                  en: "cached while pom is unchanged",
                },
              },
              {
                code: "COPY src ./src",
                note: {
                  vi: "sửa code chỉ build lại từ đây",
                  en: "code edits rebuild from here",
                },
              },
            ],
          },
        },
        {
          id: "multi-stage",
          title: "Multi-stage build",
          key: {
            vi: "Build bằng image JDK, chỉ copy jar sang image JRE nhỏ để chạy.",
            en: "Build in a JDK image, copy only the jar into a small JRE image.",
          },
          points: [
            {
              vi: "Image chạy không có Maven, source: nhỏ, ít lỗ hổng.",
              en: "No Maven or sources at runtime: smaller, fewer vulnerabilities.",
            },
            {
              vi: "Chạy bằng user thường, không chạy bằng root.",
              en: "Run as a regular user, not root.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "FROM maven:3.9-eclipse-temurin-21 AS build",
                note: { vi: "stage build", en: "build stage" },
              },
              {
                code: "FROM eclipse-temurin:21-jre",
                note: { vi: "stage chạy", en: "runtime stage" },
              },
              { code: "COPY --from=build /app/target/app.jar app.jar" },
            ],
          },
        },
        {
          id: "cmd-entrypoint",
          title: "CMD vs ENTRYPOINT",
          key: {
            vi: "ENTRYPOINT là lệnh cố định; CMD là mặc định, tham số docker run thay nó.",
            en: "ENTRYPOINT is the fixed command; CMD is a default, replaced by docker run arguments.",
          },
          points: [
            {
              vi: "Có cả hai: CMD thành tham số mặc định của ENTRYPOINT.",
              en: "With both, CMD becomes ENTRYPOINT's default arguments.",
            },
            {
              vi: "Dạng exec (mảng JSON): Java là PID 1, nhận được SIGTERM.",
              en: "Exec form (JSON array): Java is PID 1 and receives SIGTERM.",
            },
            {
              vi: "Dạng shell bọc `/bin/sh -c`: tín hiệu không tới Java.",
              en: "Shell form wraps `/bin/sh -c`: signals don't reach Java.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: 'ENTRYPOINT ["java", "-jar", "app.jar"]' },
              {
                code: 'CMD ["--spring.profiles.active=prod"]',
                note: {
                  vi: "docker run img --x thay dòng này",
                  en: "docker run img --x replaces this",
                },
              },
            ],
          },
        },
        {
          id: "copy-vs-add",
          title: "COPY vs ADD",
          key: {
            vi: "Mặc định dùng COPY; ADD chỉ khi cần tự giải nén file tar cục bộ.",
            en: "Default to COPY; use ADD only to auto-extract a local tar file.",
          },
          points: [
            {
              vi: "ADD tự giải nén và tải được URL: dễ gây bất ngờ.",
              en: "ADD auto-extracts and fetches URLs: easy to surprise you.",
            },
          ],
        },
        {
          id: "volumes",
          title: { vi: "Volume và bind mount", en: "Volumes vs bind mounts" },
          key: {
            vi: "Dữ liệu cần giữ để ngoài container: volume cho DB, bind mount khi dev.",
            en: "Keep data outside the container: volumes for DBs, bind mounts for dev.",
          },
          points: [],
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
          title: { vi: "JVM trong container", en: "The JVM in a container" },
          key: {
            vi: "JVM hiện đại đọc giới hạn RAM của container; chỉnh heap bằng MaxRAMPercentage.",
            en: "Modern JVMs read the container memory limit; size the heap with MaxRAMPercentage.",
          },
          points: [
            {
              vi: "Chừa chỗ ngoài heap: metaspace, stack thread, direct buffer.",
              en: "Leave room off-heap: metaspace, thread stacks, direct buffers.",
            },
            {
              vi: "Vượt limit: bị kill (exit 137), không phải OutOfMemoryError.",
              en: "Over the limit: OOMKilled (exit 137), not an OutOfMemoryError.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75",
                note: {
                  vi: "heap tối đa 75% limit",
                  en: "max heap = 75% of the limit",
                },
              },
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
            vi: "Container dùng chung kernel host nên nhẹ, khởi động nhanh; VM có kernel riêng.",
            en: "Containers share the host kernel, so they are light and fast; a VM has its own kernel.",
          },
          question: { topic: "devops", slug: "container-vs-virtual-machine" },
        },
        {
          q: {
            vi: "Dockerfile cho Spring Boot nên viết thế nào?",
            en: "How should a Spring Boot Dockerfile look?",
          },
          a: {
            vi: "Multi-stage, layer ít đổi đặt trước, JRE nhỏ, user thường, ENTRYPOINT dạng exec.",
            en: "Multi-stage, stable layers first, slim JRE, non-root user, exec-form ENTRYPOINT.",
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
            vi: "Volume do Docker quản lý, hợp dữ liệu; bind mount gắn thư mục host, hợp dev.",
            en: "Volumes are Docker-managed, good for data; bind mounts map a host folder, good for dev.",
          },
          question: { topic: "devops", slug: "docker-volumes-bind-mounts" },
        },
      ],
      recall: [
        {
          vi: "Image chỉ đọc; container là tiến trình đang chạy.",
          en: "Image is read-only; a container is a running process.",
        },
        {
          vi: "Ít đổi lên trên, hay đổi xuống dưới.",
          en: "Rarely changed on top, often changed below.",
        },
        {
          vi: "Multi-stage: build bằng JDK, chạy bằng JRE.",
          en: "Multi-stage: build with a JDK, run on a JRE.",
        },
        {
          vi: "ENTRYPOINT cố định, CMD là mặc định.",
          en: "ENTRYPOINT is fixed, CMD is the default.",
        },
        {
          vi: "Mặc định COPY; ADD khi cần giải nén.",
          en: "COPY by default; ADD only to extract.",
        },
        { vi: "Dữ liệu DB để trong volume.", en: "Keep DB data in a volume." },
      ],
    },
    {
      id: "compose",
      title: { vi: "Docker Compose", en: "Docker Compose" },
      topics: ["devops"],
      blocks: [
        {
          id: "what-compose",
          title: { vi: "Compose là gì", en: "What Compose is" },
          key: {
            vi: "Compose khai báo nhiều container trong một file YAML, chạy bằng một lệnh.",
            en: "Compose declares several containers in one YAML file, run with one command.",
          },
          points: [
            {
              vi: "Hợp dev, test, một máy; nhiều máy thì Kubernetes.",
              en: "Fits dev, test, a single host; many hosts need Kubernetes.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "docker compose up -d",
                note: { vi: "dựng và chạy nền", en: "create and run detached" },
              },
              { code: "docker compose logs -f app" },
              {
                code: "docker compose down",
                note: {
                  vi: "xoá container, giữ volume",
                  en: "removes containers, keeps volumes",
                },
              },
            ],
          },
        },
        {
          id: "service-dns",
          title: {
            vi: "Gọi nhau bằng tên service",
            en: "Calling by service name",
          },
          key: {
            vi: "Các service chung network mặc định, gọi nhau bằng tên service.",
            en: "Services share a default network and reach each other by service name.",
          },
          points: [
            {
              vi: "Trong container, `localhost` là chính container đó.",
              en: "Inside a container, `localhost` is that container itself.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/app",
                note: { vi: "db là tên service", en: "db is the service name" },
              },
            ],
          },
        },
        {
          id: "ports",
          title: "ports",
          key: {
            vi: "`ports` mở cổng ra host; service nội bộ gọi nhau không cần ports.",
            en: "`ports` publishes to the host; services talk internally without it.",
          },
          points: [
            {
              vi: '`"8080:8080"` là cổng host : cổng container.',
              en: '`"8080:8080"` is host port : container port.',
            },
            {
              vi: "Chỉ mở thứ host cần; DB thật đừng mở ra ngoài.",
              en: "Publish only what the host needs; never expose a real DB.",
            },
          ],
        },
        {
          id: "depends-on",
          title: "depends_on",
          key: {
            vi: "depends_on mặc định chỉ chờ container chạy, không chờ DB sẵn sàng.",
            en: "depends_on by default waits for the container to start, not for the DB to be ready.",
          },
          points: [
            {
              vi: "Cần healthcheck ở db và `condition: service_healthy`.",
              en: "Needs a healthcheck on db and `condition: service_healthy`.",
            },
            {
              vi: "App vẫn nên tự retry kết nối.",
              en: "The app should still retry its connection.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "depends_on: { db: { condition: service_healthy } }",
                note: { vi: "ở service app", en: "on the app service" },
              },
              {
                code: 'healthcheck: { test: ["CMD-SHELL", "pg_isready -U app"] }',
                note: { vi: "ở service db", en: "on the db service" },
              },
            ],
          },
        },
        {
          id: "volumes-env",
          title: {
            vi: "Volume và biến môi trường",
            en: "Volumes and environment",
          },
          key: {
            vi: "Volume có tên giữ dữ liệu qua down/up; `down -v` xoá luôn dữ liệu.",
            en: "Named volumes keep data across down/up; `down -v` deletes the data too.",
          },
          points: [
            {
              vi: "Cấu hình qua `environment` và file `.env`.",
              en: "Configure via `environment` and an `.env` file.",
            },
            {
              vi: "`.env` có secret thật thì đưa vào `.gitignore`.",
              en: "An `.env` with real secrets belongs in `.gitignore`.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "image: postgres:16" },
              {
                code: 'volumes: ["pgdata:/var/lib/postgresql/data"]',
                note: {
                  vi: "đường dẫn của postgres 16",
                  en: "path for postgres 16",
                },
              },
            ],
          },
        },
        {
          id: "override",
          title: {
            vi: "Nhiều file theo môi trường",
            en: "Files per environment",
          },
          key: {
            vi: "`compose.yaml` dùng chung; `compose.override.yaml` cho dev được tự gộp.",
            en: "`compose.yaml` is shared; `compose.override.yaml` for dev is merged automatically.",
          },
          points: [
            {
              vi: "Môi trường khác: thêm file bằng `-f`.",
              en: "Other environments: add files with `-f`.",
            },
            {
              vi: "Spring Boot 3.1+: `spring-boot-docker-compose` tự chạy compose khi dev.",
              en: "Spring Boot 3.1+: `spring-boot-docker-compose` starts compose in dev.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Khi nào dùng Docker Compose?",
            en: "When do you use Docker Compose?",
          },
          a: {
            vi: "Chạy nhiều container trên một máy: dev, test, demo; nhiều máy thì Kubernetes.",
            en: "Several containers on one host: dev, test, demos; many hosts need Kubernetes.",
          },
          question: { topic: "devops", slug: "docker-compose-when-to-use" },
        },
        {
          q: {
            vi: "Container gọi nhau thế nào trong Compose?",
            en: "How do containers reach each other in Compose?",
          },
          a: {
            vi: "Qua network chung, DNS nội bộ phân giải tên service.",
            en: "Over a shared network; internal DNS resolves service names.",
          },
          question: { topic: "devops", slug: "docker-network-drivers-dns" },
        },
        {
          q: {
            vi: "`-p 8080:80` nghĩa là gì?",
            en: "What does `-p 8080:80` mean?",
          },
          a: {
            vi: "Cổng 8080 của host chuyển vào cổng 80 của container.",
            en: "Host port 8080 forwards to container port 80.",
          },
          question: { topic: "devops", slug: "docker-port-mapping-publish" },
        },
      ],
      recall: [
        {
          vi: "Một file YAML, một lệnh up.",
          en: "One YAML file, one up command.",
        },
        {
          vi: "Gọi nhau bằng tên service, không localhost.",
          en: "Call by service name, not localhost.",
        },
        { vi: "ports là host:container.", en: "ports is host:container." },
        {
          vi: "depends_on cần condition service_healthy.",
          en: "depends_on needs condition service_healthy.",
        },
        {
          vi: "down -v xoá luôn dữ liệu.",
          en: "down -v deletes the data too.",
        },
      ],
    },
    {
      id: "ci-cd",
      title: { vi: "CI/CD cơ bản", en: "CI/CD basics" },
      topics: ["devops"],
      blocks: [
        {
          id: "ci-vs-cd",
          title: "CI vs CD",
          key: {
            vi: "CI: mỗi push đều build và test; CD: bản qua test được đưa đi tự động.",
            en: "CI: every push builds and tests; CD: passing builds ship automatically.",
          },
          points: [
            {
              vi: "Continuous delivery: luôn sẵn sàng, prod cần người duyệt.",
              en: "Continuous delivery: always releasable, prod needs an approval.",
            },
            {
              vi: "Continuous deployment: qua test là tự lên prod.",
              en: "Continuous deployment: green means it goes to prod.",
            },
          ],
        },
        {
          id: "stages",
          title: { vi: "Các bước pipeline", en: "Pipeline stages" },
          key: {
            vi: "Pipeline đi từ nhanh đến chậm: lỗi rẻ thì báo sớm.",
            en: "A pipeline runs fast to slow: cheap failures surface first.",
          },
          points: [
            {
              vi: "Required checks chặn merge khi CI đỏ.",
              en: "Required checks block merging on red CI.",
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
          title: { vi: "Build một lần", en: "Build once" },
          key: {
            vi: "Build image một lần, tag theo commit SHA, đưa cùng image qua mọi môi trường.",
            en: "Build the image once, tag it with the commit SHA, promote it everywhere.",
          },
          points: [
            {
              vi: "Môi trường chỉ khác nhau ở config và secret.",
              en: "Environments differ only in config and secrets.",
            },
            {
              vi: "Deploy bằng tag `latest`: không biết đang chạy bản nào.",
              en: "Deploying `latest`: you can't tell which build runs.",
            },
          ],
        },
        {
          id: "secrets",
          title: { vi: "Secret trong CI", en: "Secrets in CI" },
          key: {
            vi: "Secret nằm trong kho secret, chỉ cấp lúc chạy; không trong repo hay image.",
            en: "Secrets live in a secret store, injected at run time; never in the repo or image.",
          },
          points: [
            {
              vi: "Lộ secret: thu hồi, xoay ngay; xoá commit chưa đủ.",
              en: "Leaked secret: revoke and rotate now; deleting the commit isn't enough.",
            },
            {
              vi: "Đừng truyền secret qua ARG, ENV: nằm lại trong image.",
              en: "Don't pass secrets via ARG or ENV: they stay in the image.",
            },
            {
              vi: "Vào cloud bằng OIDC thay cho access key lâu dài.",
              en: "Reach the cloud via OIDC instead of long-lived keys.",
            },
          ],
        },
        {
          id: "deploy-strategies",
          title: {
            vi: "Rolling, blue-green, canary",
            en: "Rolling, blue-green, canary",
          },
          key: {
            vi: "Rolling thay dần, blue-green đổi cả cụm, canary thử trên ít người trước.",
            en: "Rolling replaces gradually, blue-green switches all, canary tries a few users first.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Ưu", en: "Pros" }, { vi: "Nhược", en: "Cons" }],
            rows: [
              [
                "Rolling",
                { vi: "ít tốn máy", en: "few extra machines" },
                {
                  vi: "hai bản chạy song song một lúc",
                  en: "two versions run side by side",
                },
              ],
              [
                "Blue-green",
                {
                  vi: "đổi traffic một lần, rollback tức thì",
                  en: "one switch, instant rollback",
                },
                {
                  vi: "tốn gấp đôi lúc deploy",
                  en: "double capacity while deploying",
                },
              ],
              [
                "Canary",
                { vi: "lỗi chỉ trúng ít người", en: "bugs hit few users" },
                {
                  vi: "cần metric tốt để quyết",
                  en: "needs good metrics to decide",
                },
              ],
            ],
          },
        },
        {
          id: "db-migration",
          title: {
            vi: "Migration khi deploy",
            en: "Migrations during deploys",
          },
          key: {
            vi: "Schema mới phải chạy được với cả code cũ lẫn code mới: expand rồi contract.",
            en: "The new schema must work with old and new code: expand, then contract.",
          },
          points: [
            {
              vi: "Flyway, Liquibase: migration có version, không sửa file đã chạy.",
              en: "Flyway, Liquibase: versioned migrations; never edit an applied one.",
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
          title: { vi: "Sau khi deploy", en: "After the deploy" },
          key: {
            vi: "Deploy xong chưa phải xong: theo dõi health, metric, sẵn sàng rollback.",
            en: "Deployed isn't done: watch health and metrics, be ready to roll back.",
          },
          points: [
            {
              vi: "Readiness pass mới nhận traffic.",
              en: "Traffic only after readiness passes.",
            },
            {
              vi: "Graceful shutdown cho request dở chạy xong; Boot 3.4+ bật mặc định.",
              en: "Graceful shutdown lets in-flight requests finish; on by default in Boot 3.4+.",
            },
            {
              vi: "Rollback: deploy lại image tag cũ.",
              en: "Rollback: redeploy the previous image tag.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Pipeline CI/CD cho Spring Boot gồm những bước nào?",
            en: "What stages does a Spring Boot CI/CD pipeline have?",
          },
          a: {
            vi: "Build, unit test, integration test, build image, push, deploy staging rồi prod.",
            en: "Build, unit tests, integration tests, build image, push, deploy to staging, then prod.",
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
            vi: "Blue-green chuyển toàn bộ traffic một lần; canary chuyển dần từng phần nhỏ.",
            en: "Blue-green switches all traffic at once; canary shifts it in small steps.",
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
            vi: "Thu hồi và xoay secret ngay, rồi mới dọn lịch sử git.",
            en: "Revoke and rotate it at once, then clean the git history.",
          },
          question: { topic: "devops", slug: "secret-committed-to-repo" },
        },
      ],
      recall: [
        {
          vi: "CI: mỗi push đều build và test.",
          en: "CI: every push builds and tests.",
        },
        {
          vi: "Build một lần, tag theo commit SHA.",
          en: "Build once, tag with the commit SHA.",
        },
        {
          vi: "Secret không ở repo, không ở image.",
          en: "No secrets in the repo or the image.",
        },
        {
          vi: "Lộ secret: xoay ngay, xoá commit chưa đủ.",
          en: "Leaked secret: rotate now; deleting isn't enough.",
        },
        {
          vi: "Canary: ít người trước, xem metric, tăng dần.",
          en: "Canary: few users, watch metrics, ramp up.",
        },
        {
          vi: "Migration: expand trước, contract sau.",
          en: "Migrations: expand first, contract later.",
        },
      ],
    },
    {
      id: "linux-ops",
      title: { vi: "Linux và vận hành server", en: "Linux and running a server" },
      topics: ["devops"],
      blocks: [
        {
          id: "systemd-unit",
          title: { vi: "Chạy app bằng systemd", en: "Running the app with systemd" },
          key: {
            vi: "systemd giữ app chạy nền, tự chạy lại khi app chết và khi reboot.",
            en: "systemd keeps the app running in the background, restarting it after crashes and reboots.",
          },
          points: [
            {
              vi: "`Restart=on-failure`: app chết là tự chạy lại.",
              en: "`Restart=on-failure`: a crashed app starts again.",
            },
            {
              vi: "Chạy bằng user riêng, secret để trong `EnvironmentFile`.",
              en: "Run as a dedicated user; secrets go in an `EnvironmentFile`.",
            },
            {
              vi: "Sửa file unit xong phải `systemctl daemon-reload`.",
              en: "After editing a unit file, run `systemctl daemon-reload`.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "ExecStart=/usr/bin/java -jar /opt/app/app.jar",
                note: { vi: "đường dẫn tuyệt đối", en: "absolute paths" },
              },
              { code: "User=app", note: { vi: "không chạy bằng root", en: "not root" } },
              {
                code: "systemctl enable --now app",
                note: { vi: "chạy khi boot và chạy ngay", en: "start at boot and right now" },
              },
            ],
          },
        },
        {
          id: "journalctl",
          title: { vi: "Đọc log bằng journalctl", en: "Reading logs with journalctl" },
          key: {
            vi: "App ghi log ra stdout, systemd gom vào journal, đọc bằng journalctl.",
            en: "The app logs to stdout, systemd collects it into the journal, journalctl reads it.",
          },
          points: [
            {
              vi: "`-p err` chỉ lọc lỗi; `-b` từ lần boot này.",
              en: "`-p err` shows errors only; `-b` since this boot.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "journalctl -u app -f", note: { vi: "xem trực tiếp", en: "follow live" } },
              { code: 'journalctl -u app --since "1 hour ago"', note: { vi: "log một giờ qua", en: "the last hour" } },
              {
                code: "systemctl status app",
                note: { vi: "trạng thái và vài dòng log cuối", en: "state plus the last log lines" },
              },
            ],
          },
        },
        {
          id: "troubleshoot-order",
          title: { vi: "Server có vấn đề: soi theo thứ tự", en: "Server trouble: check in order" },
          key: {
            vi: "Soi theo thứ tự: đĩa, RAM và CPU, cổng, rồi mới đọc log.",
            en: "Check in order: disk, memory and CPU, ports, then the logs.",
          },
          points: [
            {
              vi: "`free -h`: nhìn cột available, không phải cột free.",
              en: "`free -h`: read the available column, not free.",
            },
            {
              vi: "Xoá file mà đĩa không giảm: `lsof +L1` tìm tiến trình giữ.",
              en: "Deleted files but the disk is still full: `lsof +L1` finds the holder.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["df -h, du -sh", "top, free -h", "ss -ltnp, lsof -i :8080", "journalctl"],
          },
        },
        {
          id: "ssh-firewall",
          title: { vi: "SSH và firewall", en: "SSH and the firewall" },
          key: {
            vi: "SSH chỉ cho đăng nhập bằng key; firewall chặn hết, chỉ mở 22, 80, 443.",
            en: "SSH with keys only; the firewall denies everything except 22, 80 and 443.",
          },
          points: [
            {
              vi: "Mở `ufw allow OpenSSH` trước khi `ufw enable`, kẻo tự khoá mình.",
              en: "Run `ufw allow OpenSSH` before `ufw enable`, or you lock yourself out.",
            },
            {
              vi: "fail2ban chặn IP đoán mật khẩu nhiều lần.",
              en: "fail2ban bans IPs after repeated failed logins.",
            },
            {
              vi: "Bẫy: cổng Docker publish đi vòng qua ufw.",
              en: "Trap: ports published by Docker bypass ufw.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "PasswordAuthentication no", note: { vi: "chỉ key", en: "keys only" } },
              { code: "PermitRootLogin no", note: { vi: "trong sshd_config", en: "in sshd_config" } },
            ],
          },
        },
        {
          id: "permissions",
          title: { vi: "Quyền file", en: "File permissions" },
          key: {
            vi: "Cấp quyền ít nhất đủ dùng; `chmod 777` là cho mọi người ghi.",
            en: "Grant the least that works; `chmod 777` lets everyone write.",
          },
          hook: {
            vi: "r=4, w=2, x=1; ba số: chủ, nhóm, người khác.",
            en: "r=4, w=2, x=1; three digits: owner, group, others.",
          },
          points: [
            {
              vi: "File secret: `chmod 600`, chủ là user chạy app.",
              en: "Secret files: `chmod 600`, owned by the app user.",
            },
            {
              vi: "Thư mục cần quyền x mới vào được.",
              en: "A directory needs x before you can enter it.",
            },
            {
              vi: "Permission denied: sửa chủ bằng `chown`, đừng mở 777.",
              en: "Permission denied: fix the owner with `chown`; don't open 777.",
            },
          ],
        },
        {
          id: "cron-vs-timer",
          title: "cron vs systemd timer",
          key: {
            vi: "cron gọn cho việc đơn giản; systemd timer có log, chạy bù, không chạy chồng.",
            en: "cron is fine for simple jobs; systemd timers add logs, catch-up runs and no overlap.",
          },
          points: [
            {
              vi: "Bẫy: cron chạy với PATH tối giản, dùng đường dẫn tuyệt đối.",
              en: "Trap: cron runs with a minimal PATH; use absolute paths.",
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
            vi: "Reverse proxy giữ cert TLS, app chỉ nghe localhost; Caddy tự xin cert Let's Encrypt.",
            en: "The reverse proxy holds the TLS cert, the app listens on localhost; Caddy gets Let's Encrypt certs itself.",
          },
          points: [
            {
              vi: "Nginx: certbot xin cert, timer tự gia hạn.",
              en: "Nginx: certbot gets the cert; a timer renews it.",
            },
            {
              vi: "Cert ngắn hạn, Let's Encrypt không còn email nhắc: tự giám sát.",
              en: "Certs are short-lived and Let's Encrypt no longer emails reminders: monitor expiry.",
            },
            {
              vi: "App đọc header `X-Forwarded-Proto` để biết request là HTTPS.",
              en: "The app reads `X-Forwarded-Proto` to know the request was HTTPS.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "trình duyệt", en: "browser" }, "Nginx / Caddy :443", "app 127.0.0.1:8080"],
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
            vi: "Unit systemd: user riêng, Restart=on-failure, enable khi boot, log qua journalctl.",
            en: "A systemd unit: dedicated user, Restart=on-failure, enabled at boot, logs via journalctl.",
          },
          question: { topic: "devops", slug: "spring-boot-systemd-service" },
        },
        {
          q: {
            vi: "Server chậm hoặc app không lên, kiểm tra gì trước?",
            en: "The server is slow or the app won't start. What do you check first?",
          },
          a: {
            vi: "Đĩa (df), RAM và CPU (free, top), cổng (ss -ltnp), rồi đọc log.",
            en: "Disk (df), memory and CPU (free, top), ports (ss -ltnp), then the logs.",
          },
          question: { topic: "devops", slug: "linux-server-troubleshooting-disk-cpu-port" },
        },
        {
          q: {
            vi: "Bảo vệ SSH trên VPS thế nào?",
            en: "How do you harden SSH on a VPS?",
          },
          a: {
            vi: "Chỉ key, tắt login root, ufw chỉ mở cổng cần, fail2ban chặn IP dò.",
            en: "Keys only, no root login, ufw opens only needed ports, fail2ban bans probing IPs.",
          },
          question: { topic: "devops", slug: "ssh-hardening-ufw-fail2ban" },
        },
      ],
      recall: [
        {
          vi: "systemd: Restart=on-failure, enable --now.",
          en: "systemd: Restart=on-failure, enable --now.",
        },
        { vi: "Xem log: journalctl -u app -f.", en: "Logs: journalctl -u app -f." },
        {
          vi: "Soi đĩa, RAM, CPU, cổng, rồi log.",
          en: "Check disk, memory, CPU, ports, then logs.",
        },
        {
          vi: "SSH chỉ key; allow OpenSSH trước enable.",
          en: "SSH keys only; allow OpenSSH before enable.",
        },
        { vi: "Không bao giờ chmod 777.", en: "Never chmod 777." },
        {
          vi: "Cert ngắn hạn: tự gia hạn, tự giám sát.",
          en: "Short-lived certs: auto-renew and monitor.",
        },
      ],
    },
    {
      id: "kubernetes",
      title: { vi: "Kubernetes", en: "Kubernetes" },
      topics: ["devops"],
      blocks: [
        {
          id: "compose-to-k8s",
          title: { vi: "Từ Compose sang Kubernetes", en: "From Compose to Kubernetes" },
          key: {
            vi: "Kubernetes như Compose cho nhiều máy, tự kéo hệ thống về trạng thái khai báo.",
            en: "Kubernetes is Compose for many machines, always pulling the system back to the declared state.",
          },
          hook: {
            vi: "Khai báo muốn gì, không ra lệnh làm gì.",
            en: "Declare what you want, not what to do.",
          },
          points: [],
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
              [{ vi: "Nginx làm proxy", en: "Nginx as a proxy" }, "Ingress"],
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
          title: "Pod, Deployment, Service",
          key: {
            vi: "Pod chạy container, Deployment giữ đủ số Pod, Service cho địa chỉ ổn định.",
            en: "A Pod runs containers, a Deployment keeps enough Pods, a Service gives a stable address.",
          },
          points: [
            {
              vi: "Pod chết là mất, IP đổi: đừng gọi thẳng IP Pod.",
              en: "Pods die and their IPs change: never call a Pod IP.",
            },
            {
              vi: "Service chọn Pod theo label, chia tải giữa chúng.",
              en: "A Service picks Pods by label and balances across them.",
            },
            {
              vi: "Gọi nội bộ: `app.prod.svc.cluster.local`, cùng namespace chỉ cần `app`.",
              en: "Internal calls: `app.prod.svc.cluster.local`, or just `app` in the same namespace.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "kubectl apply -f app.yaml", note: { vi: "khai báo trạng thái muốn có", en: "declare the desired state" } },
              { code: "kubectl get pods -o wide", note: { vi: "Pod nào, chạy ở node nào", en: "which Pods, on which nodes" } },
              { code: "kubectl port-forward svc/app 8080:80", note: { vi: "gọi thử từ máy mình", en: "try it from your machine" } },
            ],
          },
        },
        {
          id: "probes",
          title: { vi: "Readiness, liveness, startup", en: "Readiness, liveness, startup" },
          key: {
            vi: "Readiness hỏng: ngừng nhận traffic; liveness hỏng: restart; startup: chờ app khởi động xong.",
            en: "Readiness fails: no traffic; liveness fails: restart; startup: wait until the app has booted.",
          },
          points: [
            {
              vi: "Liveness không kiểm tra DB: DB chậm là restart hàng loạt.",
              en: "Liveness must not check the DB: a slow DB restarts everything.",
            },
            {
              vi: "Startup probe cho Spring Boot khởi động chậm, thay initialDelay dài.",
              en: "A startup probe covers slow Spring Boot starts instead of a long initialDelay.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "livenessProbe: /actuator/health/liveness",
                note: { vi: "Boot tự bật khi chạy trên K8s", en: "Boot enables these on Kubernetes" },
              },
              { code: "readinessProbe: /actuator/health/readiness" },
            ],
          },
        },
        {
          id: "requests-limits",
          title: { vi: "Requests, limits và JVM", en: "Requests, limits and the JVM" },
          key: {
            vi: "Requests để chọn node; limits là trần: vượt RAM bị kill, vượt CPU bị bóp.",
            en: "Requests pick the node; limits are ceilings: over memory gets killed, over CPU gets throttled.",
          },
          points: [
            {
              vi: "Đặt request RAM bằng limit, heap `MaxRAMPercentage` khoảng 75.",
              en: "Set the memory request equal to the limit; heap via `MaxRAMPercentage` around 75.",
            },
            {
              vi: "Limit CPU thấp làm JVM khởi động rất chậm.",
              en: "A low CPU limit makes the JVM start very slowly.",
            },
            {
              vi: "HPA tính % CPU theo requests: thiếu requests thì HPA không chạy.",
              en: "HPA measures CPU % against requests: no requests, no scaling.",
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
          title: "ConfigMap vs Secret",
          key: {
            vi: "ConfigMap cho cấu hình thường, Secret cho mật khẩu; Secret chỉ base64, không phải mã hoá.",
            en: "ConfigMap for plain config, Secret for passwords; a Secret is only base64, not encryption.",
          },
          points: [
            {
              vi: "Bật mã hoá etcd, giới hạn RBAC đọc Secret.",
              en: "Enable etcd encryption and limit who can read Secrets with RBAC.",
            },
            {
              vi: "Secret thật thường lấy từ vault: External Secrets, Secrets Manager.",
              en: "Real secrets often come from a vault: External Secrets, Secrets Manager.",
            },
            {
              vi: "Đổi ConfigMap dạng env: phải restart Pod mới nhận.",
              en: "ConfigMaps used as env vars apply only after a Pod restart.",
            },
          ],
        },
        {
          id: "exposing",
          title: { vi: "Mở app ra ngoài", en: "Exposing the app" },
          key: {
            vi: "Nhiều app HTTP: một Ingress định tuyến theo host, path, thay vì mỗi app một LB.",
            en: "Many HTTP apps: one Ingress routes by host and path instead of one LB per app.",
          },
          points: [
            {
              vi: "Ingress cần một ingress controller chạy trong cluster.",
              en: "An Ingress needs an ingress controller running in the cluster.",
            },
            {
              vi: "ingress-nginx đã ngừng bảo trì (3/2026): chọn controller khác hoặc Gateway API.",
              en: "ingress-nginx is retired (March 2026): pick another controller or Gateway API.",
            },
            {
              vi: "TLS thường kết thúc ở Ingress, cert do cert-manager cấp.",
              en: "TLS usually terminates at the Ingress, with certs from cert-manager.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Truy cập từ", en: "Reachable from" }],
            rows: [
              ["ClusterIP", { vi: "trong cluster", en: "inside the cluster" }],
              ["NodePort", { vi: "IP node : cổng 30000–32767", en: "node IP : port 30000–32767" }],
              ["LoadBalancer", { vi: "LB của cloud, mỗi Service một cái", en: "a cloud LB, one per Service" }],
              ["Ingress", { vi: "một cổng HTTP(S) cho nhiều Service", en: "one HTTP(S) entry for many Services" }],
            ],
          },
        },
        {
          id: "rolling-update",
          title: { vi: "Rolling update và rollback", en: "Rolling updates and rollback" },
          key: {
            vi: "Deployment thay Pod dần dần; Pod mới ready rồi mới tắt Pod cũ.",
            en: "A Deployment replaces Pods gradually; old Pods stop only once new ones are ready.",
          },
          points: [
            {
              vi: "`maxSurge`: thêm tối đa mấy Pod; `maxUnavailable`: được thiếu mấy.",
              en: "`maxSurge`: how many extra Pods; `maxUnavailable`: how many may be missing.",
            },
            {
              vi: "Mặc định 25% / 25%; `maxUnavailable: 0` để luôn đủ Pod.",
              en: "Defaults are 25% / 25%; `maxUnavailable: 0` keeps full capacity.",
            },
            {
              vi: "Cần readiness đúng và graceful shutdown, không thì rớt request.",
              en: "Needs correct readiness and graceful shutdown, or requests drop.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "kubectl set image deployment/app app=app:4f2c1a9", note: { vi: "tag theo commit SHA", en: "tag = commit SHA" } },
              { code: "kubectl rollout status deployment/app", note: { vi: "chờ xong", en: "wait until done" } },
              { code: "kubectl rollout undo deployment/app", note: { vi: "về bản trước", en: "back to the previous revision" } },
            ],
          },
        },
        {
          id: "debug-pods",
          title: { vi: "Pod lỗi: CrashLoopBackOff, OOMKilled", en: "Failing Pods: CrashLoopBackOff, OOMKilled" },
          key: {
            vi: "Xem describe và events trước, rồi log của lần chạy trước bằng `--previous`.",
            en: "Read describe and events first, then the previous run's logs with `--previous`.",
          },
          points: [
            {
              vi: "CrashLoopBackOff: app chết liên tục, K8s chờ lâu dần rồi thử lại.",
              en: "CrashLoopBackOff: the app keeps dying; Kubernetes waits longer before each retry.",
            },
            {
              vi: "OOMKilled, exit 137: tăng limit RAM hoặc giảm heap.",
              en: "OOMKilled, exit 137: raise the memory limit or shrink the heap.",
            },
            {
              vi: "ImagePullBackOff: sai tên, sai tag image hoặc thiếu quyền registry.",
              en: "ImagePullBackOff: wrong image name or tag, or no registry access.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "kubectl describe pod app-7d9f", note: "Last State, Reason, Events" },
              { code: "kubectl logs app-7d9f --previous", note: { vi: "log trước lần chết", en: "logs from before the crash" } },
              { code: "kubectl get events --sort-by=.lastTimestamp", note: { vi: "chuyện gì vừa xảy ra", en: "what just happened" } },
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
            vi: "Readiness hỏng thì ngừng nhận traffic; liveness hỏng thì container bị restart.",
            en: "Failing readiness stops traffic; failing liveness restarts the container.",
          },
          question: { topic: "devops", slug: "kubernetes-readiness-liveness-probes" },
        },
        {
          q: {
            vi: "Pod Spring Boot bị CrashLoopBackOff, debug thế nào?",
            en: "A Spring Boot Pod is in CrashLoopBackOff. How do you debug it?",
          },
          a: {
            vi: "describe xem Reason và exit code, logs --previous, events; 137 là OOMKilled.",
            en: "describe for Reason and exit code, logs --previous, events; 137 means OOMKilled.",
          },
          question: { topic: "devops", slug: "jvm-container-crashloop-oomkilled-debug" },
        },
        {
          q: {
            vi: "Rolling update và rollback trong Kubernetes chạy thế nào?",
            en: "How do rolling updates and rollbacks work in Kubernetes?",
          },
          a: {
            vi: "Thay Pod dần theo maxSurge, maxUnavailable; lỗi thì `kubectl rollout undo`.",
            en: "Pods are replaced per maxSurge and maxUnavailable; on failure, `kubectl rollout undo`.",
          },
          question: { topic: "devops", slug: "kubernetes-rolling-update-rollback" },
        },
      ],
      recall: [
        {
          vi: "Compose cho một máy, Kubernetes cho nhiều máy.",
          en: "Compose for one host, Kubernetes for many.",
        },
        { vi: "Gọi Service, đừng gọi IP Pod.", en: "Call the Service, never a Pod IP." },
        { vi: "Readiness ngắt traffic, liveness restart.", en: "Readiness cuts traffic, liveness restarts." },
        { vi: "Liveness không kiểm tra DB.", en: "Liveness never checks the DB." },
        { vi: "Exit 137 là OOMKilled.", en: "Exit 137 means OOMKilled." },
        { vi: "Secret chỉ base64, không phải mã hoá.", en: "A Secret is base64, not encryption." },
      ],
    },
    {
      id: "aws-core",
      title: { vi: "AWS dịch vụ cốt lõi", en: "AWS core services" },
      topics: ["devops"],
      blocks: [
        {
          id: "ec2",
          title: "EC2",
          key: {
            vi: "EC2 là máy ảo tính tiền theo thời gian chạy; ổ đĩa EBS gắn qua mạng.",
            en: "EC2 is a VM billed for the time it runs; its disk is EBS, attached over the network.",
          },
          points: [
            {
              vi: "Bẫy: stop/start đổi IP public; cần IP cố định thì Elastic IP.",
              en: "Trap: stop/start changes the public IP; for a fixed one, use an Elastic IP.",
            },
            {
              vi: "Hay hỏi: đổi cỡ máy? Snapshot, stop, đổi type, start.",
              en: "Asked: resizing? Snapshot, stop, change the type, start.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Nhớ", en: "Remember" }],
            rows: [
              [{ vi: "Họ máy", en: "Families" }, { vi: "t burst, m cân bằng, c CPU, r RAM", en: "t burst, m balanced, c CPU, r memory" }],
              ["EBS", { vi: "còn khi stop; ổ root mặc định xoá khi terminate", en: "survives stop; the root volume is deleted on terminate by default" }],
              ["Snapshot", { vi: "backup tăng dần, chép được sang region khác", en: "incremental backup, copyable to another region" }],
              ["Elastic IP", { vi: "IP cố định; IPv4 public nào cũng tính tiền", en: "a fixed IP; every public IPv4 is billed" }],
            ],
          },
        },
        {
          id: "vpc",
          title: { vi: "VPC, subnet, SG và NACL", en: "VPC, subnets, SGs and NACLs" },
          key: {
            vi: "VPC là mạng riêng; subnet public có đường ra Internet Gateway, private thì không.",
            en: "A VPC is your private network; public subnets route to an Internet Gateway, private ones don't.",
          },
          points: [
            {
              vi: "App, DB ở private; ra Internet qua NAT Gateway, tốn tiền.",
              en: "Apps and DBs sit private; outbound goes via a NAT Gateway, which costs money.",
            },
            {
              vi: "Bẫy: SG của DB mở 0.0.0.0/0; hãy chỉ cho SG app.",
              en: "Trap: a DB SG open to 0.0.0.0/0; allow only the app's SG.",
            },
            {
              vi: "Hay hỏi: EC2 không vào được RDS? Soi SG, route, NACL.",
              en: "Asked: EC2 can't reach RDS? Check SGs, routes, NACLs.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "Security Group", "NACL"],
            rows: [
              [{ vi: "Gắn vào", en: "Attached to" }, { vi: "ENI của instance", en: "an instance's ENI" }, "subnet"],
              ["Stateful", { vi: "có: chiều về tự mở", en: "yes: return traffic allowed" }, { vi: "không: phải mở cổng về", en: "no: open return ports too" }],
              ["Deny", { vi: "không, chỉ allow", en: "no, allow only" }, { vi: "có, xét theo số thứ tự", en: "yes, by rule number" }],
            ],
          },
        },
        {
          id: "iam-apps",
          title: { vi: "IAM cho app", en: "IAM for apps" },
          key: {
            vi: "Người dùng là user, máy và app dùng role; không access key trong code.",
            en: "People are users; machines and apps use roles; no access keys in code.",
          },
          points: [
            {
              vi: "EC2 nhận role qua instance profile, ECS qua task role.",
              en: "EC2 gets a role via an instance profile; ECS via a task role.",
            },
            {
              vi: "Bẫy: IMDSv1 để SSRF lấy được credentials; bắt buộc IMDSv2.",
              en: "Trap: IMDSv1 lets SSRF steal credentials; require IMDSv2.",
            },
            {
              vi: "Policy được xét ra sao: xem trang Terraform và AWS.",
              en: "How policies are evaluated: see the Terraform and AWS page.",
            },
          ],
        },
        {
          id: "s3",
          title: "S3",
          key: {
            vi: "S3 lưu object theo bucket và key: bền, rẻ, gần như không giới hạn.",
            en: "S3 stores objects by bucket and key: durable, cheap, practically unlimited.",
          },
          points: [
            {
              vi: "Bucket private, presigned URL; lifecycle đẩy file cũ sang lớp rẻ.",
              en: "Private buckets, presigned URLs; lifecycle moves old files to cheaper classes.",
            },
            {
              vi: "Bẫy: presigned URL ký bằng role hết hạn theo credentials tạm.",
              en: "Trap: a URL signed with role credentials dies when they expire.",
            },
            {
              vi: "Hay hỏi: upload file lớn? Presigned PUT thẳng lên S3, multipart.",
              en: "Asked: large uploads? Presigned PUT straight to S3, multipart.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["S3 Standard", { vi: "Standard-IA (sau 30 ngày)", en: "Standard-IA (after 30 days)" }, "Glacier", { vi: "xoá", en: "expire" }],
          },
        },
        {
          id: "rds",
          title: "RDS",
          key: {
            vi: "RDS là DB được AWS lo backup, vá lỗi, failover; bạn vẫn lo schema và query.",
            en: "RDS is a database where AWS handles backups, patching and failover; schema and queries are still yours.",
          },
          points: [
            {
              vi: "Bẫy: Multi-AZ để chịu lỗi, không chia tải đọc.",
              en: "Trap: Multi-AZ is for failover, not read scaling.",
            },
            {
              vi: "Read replica bất đồng bộ: đọc ngay sau ghi có thể cũ.",
              en: "Read replicas are async: a read right after a write may be stale.",
            },
            {
              vi: "Hay hỏi: sau failover? App kết nối lại cùng endpoint DNS.",
              en: "Asked: after failover? The app reconnects to the same DNS endpoint.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "Multi-AZ", "Read replica"],
            rows: [
              [{ vi: "Sao chép", en: "Replication" }, { vi: "đồng bộ", en: "synchronous" }, { vi: "bất đồng bộ", en: "asynchronous" }],
              [{ vi: "Để làm gì", en: "Purpose" }, { vi: "chịu lỗi, failover tự động", en: "availability, automatic failover" }, { vi: "chia tải đọc", en: "read scaling" }],
              [{ vi: "Đọc được standby", en: "Readable standby" }, { vi: "không (bản một standby)", en: "no (single standby)" }, { vi: "có", en: "yes" }],
            ],
          },
        },
        {
          id: "ecs-eks",
          title: "ECS Fargate vs EKS",
          key: {
            vi: "Fargate chạy container không cần quản lý máy; EKS là Kubernetes do AWS giữ control plane.",
            en: "Fargate runs containers with no servers to manage; EKS is Kubernetes with an AWS-run control plane.",
          },
          points: [
            {
              vi: "Team nhỏ, vài service: ECS Fargate đủ và ít việc.",
              en: "Small team, a few services: ECS Fargate is enough and low-effort.",
            },
            {
              vi: "Bẫy: chọn EKS vì CV, rồi tốn người vận hành.",
              en: "Trap: choosing EKS for the CV, then paying in ops effort.",
            },
            {
              vi: "Hay hỏi: khi nào EKS? Cần hệ sinh thái K8s, nhiều cloud.",
              en: "Asked: when EKS? You need the K8s ecosystem or multi-cloud.",
            },
          ],
        },
        {
          id: "cloudwatch",
          title: "CloudWatch",
          key: {
            vi: "CloudWatch gom log, metric và báo động khi metric vượt ngưỡng.",
            en: "CloudWatch collects logs and metrics and raises alarms when a metric crosses a threshold.",
          },
          points: [
            {
              vi: "Bẫy: log group mặc định giữ mãi, tiền tăng dần; đặt retention.",
              en: "Trap: log groups keep logs forever by default and costs grow; set retention.",
            },
            {
              vi: "RAM và đĩa EC2 không có sẵn: cần CloudWatch agent.",
              en: "EC2 memory and disk metrics aren't built in: install the CloudWatch agent.",
            },
            {
              vi: "Hay hỏi: alarm gì? Lỗi 5xx, latency p99, CPU, DB connections.",
              en: "Asked: which alarms? 5xx errors, p99 latency, CPU, DB connections.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["metric", "alarm", "SNS", "email, Slack, on-call"],
          },
        },
        {
          id: "route53",
          title: "Route 53",
          key: {
            vi: "Route 53 là DNS: trỏ tên miền tới IP, ALB, CloudFront; TTL là thời gian cache.",
            en: "Route 53 is DNS: it points names at IPs, ALBs or CloudFront; TTL is how long answers are cached.",
          },
          points: [
            {
              vi: "Alias dùng được ở tên gốc; CNAME thì không.",
              en: "Alias works at the zone apex; CNAME doesn't.",
            },
            {
              vi: "Bẫy: TTL dài thì đổi IP xong vẫn vào máy cũ.",
              en: "Trap: with a long TTL, clients keep hitting the old server after the switch.",
            },
            {
              vi: "Hay hỏi: chuyển server? Hạ TTL trước, đổi record, giữ máy cũ.",
              en: "Asked: moving servers? Lower TTL first, switch the record, keep the old box.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "VPC, subnet và security group là gì?",
            en: "What are a VPC, subnets and security groups?",
          },
          a: {
            vi: "VPC là mạng riêng, subnet chia public và private, SG là firewall stateful của instance.",
            en: "A VPC is a private network, subnets split public from private, an SG is a stateful instance firewall.",
          },
          question: { topic: "devops", slug: "aws-vpc-subnet-security-group" },
        },
        {
          q: {
            vi: "RDS Multi-AZ và read replica khác nhau thế nào?",
            en: "RDS Multi-AZ vs read replica?",
          },
          a: {
            vi: "Multi-AZ đồng bộ để failover; read replica bất đồng bộ để chia tải đọc.",
            en: "Multi-AZ is synchronous, for failover; read replicas are async, for read scaling.",
          },
          question: { topic: "devops", slug: "aws-rds-multi-az-vs-read-replica" },
        },
        {
          q: {
            vi: "Chọn ECS Fargate, EKS hay Lambda?",
            en: "ECS Fargate, EKS or Lambda?",
          },
          a: {
            vi: "Fargate cho container ít vận hành, EKS khi cần Kubernetes, Lambda cho việc ngắn theo sự kiện.",
            en: "Fargate for low-ops containers, EKS when you need Kubernetes, Lambda for short event-driven work.",
          },
          question: { topic: "devops", slug: "aws-ecs-fargate-vs-eks-vs-lambda" },
        },
      ],
      recall: [
        {
          vi: "Stop/start đổi IP public, Elastic IP thì không.",
          en: "Stop/start changes the public IP; an Elastic IP doesn't.",
        },
        { vi: "SG stateful, NACL stateless.", en: "SGs are stateful, NACLs stateless." },
        { vi: "App dùng role, không access key.", en: "Apps use roles, not access keys." },
        { vi: "S3 private, chia sẻ bằng presigned URL.", en: "S3 stays private; share via presigned URLs." },
        { vi: "Multi-AZ chịu lỗi, replica chia tải đọc.", en: "Multi-AZ for failover, replicas for reads." },
        { vi: "Log group: luôn đặt retention.", en: "Log groups: always set retention." },
      ],
    },
    {
      id: "network-db-monitoring",
      title: { vi: "Mạng, database và giám sát cho DevOps", en: "Networking, databases and monitoring for DevOps" },
      topics: ["devops"],
      blocks: [
        {
          id: "net-toolkit",
          title: { vi: "Soi mạng theo từng tầng", en: "Debugging the network layer by layer" },
          key: {
            vi: "Soi từ dưới lên: DNS, cổng TCP, TLS, rồi mới tới HTTP.",
            en: "Work bottom-up: DNS, the TCP port, TLS, and only then HTTP.",
          },
          points: [
            {
              vi: "Thiếu chain trung gian: trình duyệt vẫn qua, client Java lỗi.",
              en: "Missing intermediate cert: browsers may cope, Java clients fail.",
            },
            {
              vi: "`openssl x509 -noout -enddate` xem ngày hết hạn cert.",
              en: "`openssl x509 -noout -enddate` shows the expiry date.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Tầng", en: "Layer" }, { vi: "Lệnh", en: "Command" }],
            rows: [
              ["DNS", "`dig +short api.example.com`"],
              ["TCP", "`ss -ltnp`, `nc -vz host 443`"],
              [{ vi: "Đường đi", en: "Route" }, "`mtr host`, `traceroute host`"],
              ["TLS", "`openssl s_client -connect host:443 -servername host`"],
              ["HTTP", "`curl -v https://host/health`"],
            ],
          },
        },
        {
          id: "db-dump-restore",
          title: { vi: "Backup và restore DB", en: "Database backup and restore" },
          key: {
            vi: "Dump logic chỉ về lúc dump; về đúng thời điểm cần base backup cộng WAL.",
            en: "A logical dump restores to dump time only; point-in-time needs a base backup plus WAL.",
          },
          points: [
            {
              vi: "`pg_dump -Fc` rồi `pg_restore -j 4`: nén, restore song song.",
              en: "`pg_dump -Fc` then `pg_restore -j 4`: compressed, parallel restore.",
            },
            {
              vi: "MySQL: `mysqldump --single-transaction` để không khoá bảng InnoDB.",
              en: "MySQL: `mysqldump --single-transaction` avoids locking InnoDB tables.",
            },
            {
              vi: "MySQL PITR: dump cộng binlog; RDS có sẵn khi bật backup.",
              en: "MySQL PITR: dump plus binlog; RDS offers it with automated backups on.",
            },
          ],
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
          title: { vi: "Quyền DB và số kết nối", en: "DB roles and connections" },
          key: {
            vi: "App dùng role ít quyền; kết nối có hạn, dùng pool chứ đừng tăng max_connections.",
            en: "The app uses a least-privilege role; connections are scarce, so pool them instead of raising max_connections.",
          },
          points: [
            {
              vi: "App không dùng superuser, không có quyền DROP; migration dùng role khác.",
              en: "The app never uses a superuser and can't DROP; migrations use another role.",
            },
            {
              vi: "Mỗi kết nối Postgres là một tiến trình, tốn RAM.",
              en: "Each Postgres connection is a process and costs memory.",
            },
            {
              vi: "Tổng pool mọi instance phải nhỏ hơn max_connections; cần thì PgBouncer.",
              en: "Pools across all instances must stay under max_connections; add PgBouncer if needed.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_rw;",
                note: { vi: "đủ cho CRUD", en: "enough for CRUD" },
              },
              {
                code: "spring.datasource.hikari.maximum-pool-size=10",
                note: { vi: "nhân với số instance", en: "times the number of instances" },
              },
            ],
          },
        },
        {
          id: "backup-321",
          title: { vi: "Backup 3-2-1 và diễn tập restore", en: "3-2-1 backups and restore drills" },
          key: {
            vi: "Backup chưa từng restore thử thì coi như chưa có.",
            en: "A backup you have never restored doesn't count.",
          },
          hook: {
            vi: "3 bản, 2 loại lưu trữ, 1 bản ở nơi khác.",
            en: "3 copies, 2 media, 1 off-site.",
          },
          points: [
            {
              vi: "Diễn tập định kỳ: restore, kiểm dữ liệu, đo thời gian.",
              en: "Drill regularly: restore, check the data, time it.",
            },
            {
              vi: "Một bản không xoá được (Object Lock): chống ransomware, xoá nhầm.",
              en: "Keep one copy undeletable (Object Lock) against ransomware and mistakes.",
            },
            {
              vi: "Báo động khi backup đêm qua không chạy.",
              en: "Alert when last night's backup didn't run.",
            },
          ],
        },
        {
          id: "server-logs",
          title: { vi: "Log trên server", en: "Logs on a server" },
          key: {
            vi: "Log nào cũng phải có giới hạn, không thì sớm muộn đầy đĩa.",
            en: "Every log needs a limit, or sooner or later it fills the disk.",
          },
          points: [
            {
              vi: "Bẫy: Docker mặc định không giới hạn log container.",
              en: "Trap: Docker doesn't cap container logs by default.",
            },
            {
              vi: "Đặt trong `/etc/docker/daemon.json`; chỉ áp cho container tạo mới.",
              en: "Set it in `/etc/docker/daemon.json`; it only applies to new containers.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Nguồn", en: "Source" }, { vi: "Giới hạn bằng", en: "Limit with" }],
            rows: [
              ["journald", "`SystemMaxUse=1G`"],
              [{ vi: "file log của app", en: "app log files" }, { vi: "logrotate: xoay, nén, giữ N bản", en: "logrotate: rotate, compress, keep N" }],
              ["Docker json-file", "`max-size: 10m`, `max-file: 3`"],
            ],
          },
        },
        {
          id: "alerting",
          title: { vi: "Giám sát: báo động cái gì", en: "Monitoring: what to alert on" },
          key: {
            vi: "Báo động thứ người dùng cảm thấy hoặc sắp sập; còn lại để dashboard.",
            en: "Alert on what users feel or what is about to break; the rest goes on dashboards.",
          },
          points: [
            {
              vi: "Mỗi alert phải có việc cần làm, không thì sẽ bị lờ.",
              en: "Every alert needs an action, or people learn to ignore it.",
            },
            {
              vi: "AWS dùng CloudWatch alarm; tự host thì Prometheus, Alertmanager, Grafana.",
              en: "On AWS, CloudWatch alarms; self-hosted, Prometheus, Alertmanager and Grafana.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Báo khi", en: "Alert when" }, { vi: "Vì sao", en: "Why" }],
            rows: [
              [{ vi: "đĩa > 85%", en: "disk > 85%" }, { vi: "đầy là DB, log chết", en: "a full disk kills the DB and logs" }],
              [
                { vi: "CPU credit (máy t) sắp hết", en: "CPU credits (t instances) running out" },
                { vi: "bị bóp CPU hoặc tính thêm tiền", en: "throttled or billed extra" },
              ],
              [{ vi: "tỉ lệ 5xx tăng", en: "5xx rate rises" }, { vi: "người dùng đang lỗi", en: "users are failing" }],
              [{ vi: "latency p95 vượt ngưỡng", en: "p95 latency over target" }, { vi: "người dùng đang chờ", en: "users are waiting" }],
              [{ vi: "cert còn dưới 14 ngày", en: "cert expires within 14 days" }, { vi: "hết hạn là sập HTTPS", en: "expiry breaks HTTPS" }],
            ],
          },
        },
        {
          id: "jenkins-vs-gitlab",
          title: "Jenkins vs GitLab CI",
          key: {
            vi: "Jenkins tự host, plugin nhiều, tự lo bảo trì; GitLab CI đi kèm repo, file YAML.",
            en: "Jenkins is self-hosted with many plugins and upkeep is yours; GitLab CI ships with the repo as YAML.",
          },
          points: [
            {
              vi: "Jenkins: `Jenkinsfile` declarative, agent chạy job, plugin phải cập nhật.",
              en: "Jenkins: declarative `Jenkinsfile`, agents run jobs, plugins need updates.",
            },
            {
              vi: "GitLab CI: `.gitlab-ci.yml`, stage, runner, cache, artifact.",
              en: "GitLab CI: `.gitlab-ci.yml`, stages, runners, cache, artifacts.",
            },
            {
              vi: "Ý tưởng giống nhau: build một lần, test, deploy có duyệt.",
              en: "Same ideas: build once, test, deploy with approval.",
            },
          ],
        },
        {
          id: "ansible",
          title: "Ansible",
          key: {
            vi: "Ansible cấu hình nhiều server qua SSH, không cần agent; task chạy lại không đổi gì.",
            en: "Ansible configures many servers over SSH with no agent; rerunning a task changes nothing.",
          },
          hook: {
            vi: "Terraform dựng máy, Ansible cấu hình máy.",
            en: "Terraform builds the box, Ansible configures it.",
          },
          points: [
            {
              vi: "Role gom task, template, biến theo việc: nginx, java, postgres.",
              en: "Roles bundle tasks, templates and variables per job: nginx, java, postgres.",
            },
            {
              vi: "Handler chỉ chạy khi có task báo changed, vd restart nginx.",
              en: "Handlers run only when a task reports changed, e.g. restart nginx.",
            },
            {
              vi: "Secret mã hoá bằng `ansible-vault`, commit được.",
              en: "Secrets are encrypted with `ansible-vault` and can be committed.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Nên đặt alert cho cái gì?", en: "What should you alert on?" },
          a: {
            vi: "Thứ người dùng cảm thấy: lỗi 5xx, latency p95; thứ sắp sập: đĩa, cert.",
            en: "What users feel: 5xx errors, p95 latency; what is about to break: disk, certs.",
          },
          question: { topic: "devops", slug: "prometheus-grafana-slo-alerting" },
        },
        {
          q: { vi: "Jenkins, GitLab CI hay GitHub Actions?", en: "Jenkins, GitLab CI or GitHub Actions?" },
          a: {
            vi: "Repo ở đâu dùng CI ở đó; Jenkins khi cần tự host, tuỳ biến sâu.",
            en: "Use the CI where the repo lives; Jenkins when you need self-hosting and deep customisation.",
          },
          question: { topic: "devops", slug: "gitlab-ci-vs-github-actions-vs-jenkins" },
        },
        {
          q: { vi: "Ansible khác Terraform thế nào?", en: "Ansible vs Terraform?" },
          a: {
            vi: "Terraform dựng hạ tầng có state; Ansible cấu hình server, task idempotent.",
            en: "Terraform provisions infrastructure with state; Ansible configures servers with idempotent tasks.",
          },
          question: { topic: "devops", slug: "ansible-playbook-idempotency-vs-terraform" },
        },
      ],
      recall: [
        { vi: "Soi mạng: DNS, TCP, TLS, rồi HTTP.", en: "Network: DNS, TCP, TLS, then HTTP." },
        { vi: "Backup chưa restore thử là chưa có.", en: "An untested backup isn't a backup." },
        { vi: "3 bản, 2 loại, 1 nơi khác.", en: "3 copies, 2 media, 1 off-site." },
        { vi: "Tổng pool nhỏ hơn max_connections.", en: "Total pools stay under max_connections." },
        { vi: "Log nào cũng cần giới hạn.", en: "Every log needs a limit." },
        { vi: "Alert phải có việc cần làm.", en: "Every alert needs an action." },
      ],
    },
    {
      id: "terraform-aws",
      title: { vi: "Terraform và AWS cốt lõi", en: "Terraform and core AWS" },
      topics: ["devops"],
      blocks: [
        {
          id: "terraform-state",
          title: { vi: "State và lock", en: "State and locking" },
          key: {
            vi: "State là sổ ghi resource; để chung ở S3, mỗi lúc một người ghi.",
            en: "State is the resource ledger; keep it in S3, one writer at a time.",
          },
          hook: {
            vi: "Một sổ cái, một cây bút.",
            en: "One ledger, one pen.",
          },
          points: [
            {
              vi: "Terraform 1.11+: `use_lockfile = true`, DynamoDB đã deprecated.",
              en: "Terraform 1.11+: `use_lockfile = true`; DynamoDB locking is deprecated.",
            },
            {
              vi: "Bucket state: versioning, mã hoá, chặn public.",
              en: "State bucket: versioning, encryption, no public access.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["code .tf", "plan", { vi: "review", en: "review" }, "apply", "state"],
          },
        },
        {
          id: "modules-envs",
          title: { vi: "Module và môi trường", en: "Modules and environments" },
          key: {
            vi: "Module có version dùng chung; mỗi môi trường một thư mục, một state, một account.",
            en: "Shared versioned modules; one directory, state and account per environment.",
          },
          points: [
            {
              vi: "Pin `version` hoặc `?ref=v1.2.0`, nâng qua PR.",
              en: "Pin `version` or `?ref=v1.2.0`; upgrade through PRs.",
            },
            {
              vi: "Workspace không phải ranh giới quyền.",
              en: "Workspaces are not a permission boundary.",
            },
            {
              vi: "`for_each` theo key, `count` chỉ để bật tắt.",
              en: "`for_each` by key; `count` only for on/off.",
            },
          ],
        },
        {
          id: "refactor-safely",
          title: { vi: "Refactor không xoá", en: "Refactor without destroying" },
          key: {
            vi: "Đổi địa chỉ resource bằng `moved`, nhận resource cũ bằng `import`.",
            en: "Change addresses with `moved`; adopt existing resources with `import`.",
          },
          points: [
            {
              vi: "Plan có `-/+` cho DB: dừng lại đọc kỹ.",
              en: "A `-/+` on a DB in the plan: stop and read.",
            },
            {
              vi: "`prevent_destroy` mất theo khi xoá block.",
              en: "`prevent_destroy` disappears with the deleted block.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "moved {", note: { vi: "đổi tên, không destroy", en: "rename, no destroy" } },
              { code: "  from = aws_db_instance.main", note: { vi: "địa chỉ cũ", en: "old address" } },
              { code: "  to = module.db.aws_db_instance.this }", note: { vi: "địa chỉ mới", en: "new address" } },
            ],
          },
        },
        {
          id: "iam-evaluation",
          title: { vi: "IAM quyết định thế nào", en: "How IAM decides" },
          key: {
            vi: "Explicit deny thắng tất cả; SCP và boundary chỉ đặt trần; cần một Allow.",
            en: "An explicit deny wins; SCPs and boundaries set ceilings; you need one Allow.",
          },
          points: [
            {
              vi: "Role cho máy và CI: credentials tạm, không access key.",
              en: "Roles for machines and CI: temporary credentials, no access keys.",
            },
            {
              vi: "CI vào AWS bằng OIDC, khoá `sub` theo repo.",
              en: "CI reaches AWS through OIDC, `sub` pinned to the repo.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Explicit Deny", note: { vi: "thắng mọi Allow", en: "beats every Allow" } },
              { label: "SCP", note: { vi: "trần của account", en: "account ceiling" } },
              { label: "Permission boundary", note: { vi: "trần của role", en: "role ceiling" } },
              { label: { vi: "Identity hoặc resource policy", en: "Identity or resource policy" }, note: { vi: "nơi cấp Allow", en: "where Allow comes from" } },
            ],
          },
        },
        {
          id: "edge-and-balancers",
          title: { vi: "Cổng vào: CloudFront, ALB, NLB", en: "Front doors: CloudFront, ALB, NLB" },
          key: {
            vi: "CloudFront cache ở edge, ALB chia tải HTTP, NLB cho TCP và IP tĩnh.",
            en: "CloudFront caches at the edge, ALB balances HTTP, NLB handles TCP and static IPs.",
          },
          points: [
            {
              vi: "S3 private, CloudFront đọc qua OAC.",
              en: "S3 stays private; CloudFront reads through OAC.",
            },
            {
              vi: "Deploy bằng tên file hash, không invalidation.",
              en: "Deploy with hashed file names, not invalidations.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "người dùng", en: "user" }, "CloudFront", "ALB", "ECS / EC2", "RDS"],
          },
        },
        {
          id: "dr-strategies",
          title: { vi: "DR: RTO và RPO", en: "DR: RTO and RPO" },
          key: {
            vi: "RTO: bao lâu chạy lại; RPO: mất bao nhiêu dữ liệu. Chọn rẻ nhất vẫn đạt.",
            en: "RTO: time to recover; RPO: data you may lose. Pick the cheapest that meets both.",
          },
          hook: {
            vi: "Nến, máy phát tắt, máy phát chạy, hai lưới điện.",
            en: "Candles, generator off, generator idling, two grids.",
          },
          points: [],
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
            vi: "Sổ ghi resource đang quản lý; để ở S3 có lock, không ở Git.",
            en: "The ledger of managed resources; in S3 with locking, never in Git.",
          },
          question: { topic: "devops", slug: "aws-terraform-state-plan-apply" },
        },
        {
          q: {
            vi: "User, role và policy khác nhau thế nào?",
            en: "User vs role vs policy?",
          },
          a: {
            vi: "User có key cố định, role cấp credentials tạm, policy ghi quyền.",
            en: "Users hold fixed keys, roles give temporary credentials, policies list permissions.",
          },
          question: { topic: "devops", slug: "aws-iam-user-role-policy" },
        },
        {
          q: {
            vi: "Hệ thống chịu một AZ sập thế nào?",
            en: "How does a system survive losing one AZ?",
          },
          a: {
            vi: "Mỗi tầng chạy ở ít nhất hai AZ, dư công suất cho AZ còn lại.",
            en: "Every tier in at least two AZs, with spare capacity in the rest.",
          },
          question: { topic: "devops", slug: "aws-multi-az-high-availability" },
        },
      ],
      recall: [
        {
          vi: "State ở S3, bật `use_lockfile`.",
          en: "State in S3 with `use_lockfile`.",
        },
        {
          vi: "Module pin version, nâng qua PR.",
          en: "Pin module versions; upgrade via PR.",
        },
        {
          vi: "Refactor bằng `moved`, không destroy.",
          en: "Refactor with `moved`, never destroy.",
        },
        {
          vi: "Explicit deny luôn thắng.",
          en: "An explicit deny always wins.",
        },
        {
          vi: "CI vào AWS bằng OIDC, không key.",
          en: "CI uses OIDC, no access keys.",
        },
        {
          vi: "DR: chọn rẻ nhất vẫn đạt RTO, RPO.",
          en: "DR: cheapest option meeting RTO and RPO.",
        },
      ],
    },
  ],
};
