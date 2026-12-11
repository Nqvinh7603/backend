import type { Notebook } from "../types";

// Sổ tay Docker và DevOps: image, container, Compose, CI/CD, Terraform và AWS cốt lõi. Ví dụ đóng gói service Spring Boot + PostgreSQL. Luật độ dài ở types.ts.
export const dockerDevops: Notebook = {
  id: "docker-devops",
  title: { vi: "Docker và DevOps", en: "Docker and DevOps" },
  summary: {
    vi: "Image và container, Docker Compose, CI/CD cơ bản, Terraform và AWS cốt lõi.",
    en: "Images and containers, Docker Compose, CI/CD basics, Terraform and core AWS.",
  },
  priceVnd: 39_000,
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
