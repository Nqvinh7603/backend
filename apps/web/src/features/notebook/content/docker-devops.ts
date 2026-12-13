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
    {
      id: "jenkins",
      title: { vi: "Jenkins", en: "Jenkins" },
      topics: ["devops"],
      blocks: [
        {
          id: "controller-agent",
          title: { vi: "Controller và agent", en: "Controller and agents" },
          key: {
            vi: "Controller lên lịch và giữ cấu hình; agent chạy build, controller không chạy job.",
            en: "The controller schedules and holds config; agents run builds, never the controller.",
          },
          hook: {
            vi: "Controller là quản đốc, agent là thợ.",
            en: "The controller is the foreman, agents are the workers.",
          },
          points: [
            {
              vi: "Đặt số executor của controller bằng 0.",
              en: "Set the controller's executors to 0.",
            },
            {
              vi: "Agent nối qua inbound (JNLP) hoặc SSH, chọn bằng label.",
              en: "Agents connect via inbound (JNLP) or SSH, picked by label.",
            },
            {
              vi: "Backup `JENKINS_HOME`; cấu hình bằng JCasC, không bấm tay.",
              en: "Back up `JENKINS_HOME`; configure with JCasC, not clicks.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["git push", "webhook", "controller", { vi: "agent theo label", en: "agent by label" }, { vi: "kết quả", en: "result" }],
          },
        },
        {
          id: "declarative-pipeline",
          title: { vi: "Jenkinsfile declarative", en: "Declarative Jenkinsfile" },
          key: {
            vi: "Pipeline nằm trong repo: `agent`, `stages`, `steps`, review như code.",
            en: "The pipeline lives in the repo: `agent`, `stages`, `steps`, reviewed like code.",
          },
          points: [
            {
              vi: "`when { branch 'main' }` chỉ deploy từ main.",
              en: "`when { branch 'main' }` deploys only from main.",
            },
            {
              vi: "`options { timeout(time: 20) }` để job treo không giữ agent.",
              en: "`options { timeout(time: 20) }` so a hung job frees its agent.",
            },
            {
              vi: "Declarative trước; scripted chỉ khi cần logic Groovy phức tạp.",
              en: "Declarative first; scripted only for complex Groovy logic.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "pipeline { agent { label 'linux' }", note: { vi: "chạy trên agent có label", en: "run on a labelled agent" } },
              { code: "  stages { stage('Test') { steps { sh './mvnw verify' } } }", note: { vi: "mỗi stage một bước", en: "one step per stage" } },
              { code: "  post { always { junit '**/surefire-reports/*.xml' } } }", note: { vi: "luôn gom kết quả test", en: "always publish test results" } },
            ],
          },
        },
        {
          id: "parallel-post",
          title: { vi: "parallel và post", en: "parallel and post" },
          key: {
            vi: "`parallel` chạy các nhánh cùng lúc; `post` dọn và báo bất kể kết quả.",
            en: "`parallel` runs branches at once; `post` cleans up and notifies whatever the result.",
          },
          points: [
            {
              vi: "`failFast true`: một nhánh đỏ, dừng các nhánh khác.",
              en: "`failFast true`: one red branch stops the others.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Khối post", en: "post block" }, { vi: "Khi chạy", en: "Runs when" }],
            rows: [
              ["always", { vi: "mọi kết quả", en: "every result" }],
              ["failure", { vi: "build đỏ: báo Slack", en: "red build: notify Slack" }],
              ["changed", { vi: "trạng thái khác lần trước", en: "status differs from last run" }],
              ["cleanup", { vi: "sau cùng: `cleanWs()`", en: "last: `cleanWs()`" }],
            ],
          },
        },
        {
          id: "shared-library",
          title: { vi: "Shared library", en: "Shared library" },
          key: {
            vi: "Logic pipeline dùng chung để ở repo riêng, gọi bằng `@Library`, pin theo tag.",
            en: "Shared pipeline logic lives in its own repo, loaded with `@Library`, pinned to a tag.",
          },
          hook: {
            vi: "Shared library với pipeline như jar với code.",
            en: "A shared library is to pipelines what a jar is to code.",
          },
          points: [
            {
              vi: "`vars/deployApp.groovy` thành bước `deployApp()` trong Jenkinsfile.",
              en: "`vars/deployApp.groovy` becomes a `deployApp()` step.",
            },
            {
              vi: "Pin `@Library('ci@v1.4')`, không dùng nhánh trôi.",
              en: "Pin `@Library('ci@v1.4')`, not a moving branch.",
            },
            {
              vi: "Trăm repo, Jenkinsfile mười dòng, sửa một chỗ.",
              en: "A hundred repos, ten-line Jenkinsfiles, one place to fix.",
            },
          ],
        },
        {
          id: "credentials",
          title: { vi: "Credentials", en: "Credentials" },
          key: {
            vi: "Secret để trong Credentials store, lấy bằng `withCredentials`, Jenkins tự che trong log.",
            en: "Secrets live in the credentials store, used via `withCredentials`, masked in logs.",
          },
          points: [
            {
              vi: "Phạm vi theo folder: team nào thấy secret team đó.",
              en: "Scope by folder: each team sees only its secrets.",
            },
            {
              vi: "Lên cloud: OIDC hoặc IAM role, bớt key tĩnh.",
              en: "For cloud: OIDC or IAM roles, fewer static keys.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "withCredentials([string(credentialsId: 'sonar', variable: 'TOKEN')]) {", note: { vi: "lấy secret theo id", en: "fetch the secret by id" } },
              { code: "  sh 'mvn sonar:sonar -Dsonar.token=$TOKEN'", note: { vi: "nháy đơn: shell đọc biến, Groovy không", en: "single quotes: the shell expands it, not Groovy" } },
              { code: "}", note: { vi: "ra khỏi khối là hết", en: "gone outside the block" } },
            ],
          },
        },
        {
          id: "kubernetes-agents",
          title: { vi: "Agent trên Kubernetes", en: "Agents on Kubernetes" },
          key: {
            vi: "Plugin Kubernetes tạo một pod cho mỗi build, xong là xoá: sạch và co giãn.",
            en: "The Kubernetes plugin starts one pod per build and deletes it after: clean and elastic.",
          },
          points: [
            {
              vi: "Pod template: container `jnlp` cộng container `maven`, `docker`.",
              en: "Pod template: the `jnlp` container plus `maven`, `docker` containers.",
            },
            {
              vi: "Cache Maven bằng PVC, nếu không mỗi build tải lại.",
              en: "Cache Maven on a PVC, or every build downloads again.",
            },
            {
              vi: "Build image không cần Docker socket: Kaniko hoặc Buildah.",
              en: "Build images without the Docker socket: Kaniko or Buildah.",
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
            vi: "`agent`, `stages`/`steps`, `when`, `post`, `options`; để trong repo.",
            en: "`agent`, `stages`/`steps`, `when`, `post`, `options`; kept in the repo.",
          },
          question: { topic: "devops", slug: "jenkins-declarative-pipeline-basics" },
        },
        {
          q: {
            vi: "Chạy agent Jenkins trên Kubernetes có lợi gì?",
            en: "Why run Jenkins agents on Kubernetes?",
          },
          a: {
            vi: "Mỗi build một pod sạch, xong xoá, co giãn theo hàng đợi.",
            en: "One clean pod per build, deleted after, scaling with the queue.",
          },
          question: { topic: "devops", slug: "jenkins-agents-kubernetes-pods" },
        },
        {
          q: {
            vi: "Khi nào dùng shared library?",
            en: "When do you use a shared library?",
          },
          a: {
            vi: "Nhiều repo lặp pipeline: gom vào library, pin theo tag.",
            en: "Many repos repeat the pipeline: move it into a library pinned to a tag.",
          },
          question: { topic: "devops", slug: "jenkins-shared-library-parallel-post" },
        },
      ],
      recall: [
        {
          vi: "Controller 0 executor, build chạy ở agent.",
          en: "Controller has 0 executors; agents build.",
        },
        {
          vi: "Jenkinsfile declarative nằm trong repo.",
          en: "The declarative Jenkinsfile lives in the repo.",
        },
        {
          vi: "`parallel` cho nhánh độc lập, `post` để dọn.",
          en: "`parallel` for independent branches, `post` to clean up.",
        },
        {
          vi: "Shared library pin theo tag.",
          en: "Pin shared libraries to a tag.",
        },
        {
          vi: "Secret qua `withCredentials`, sh nháy đơn.",
          en: "Secrets via `withCredentials`, single-quoted sh.",
        },
        {
          vi: "Mỗi build một pod, xong xoá.",
          en: "One pod per build, then deleted.",
        },
      ],
    },
    {
      id: "ci-platforms",
      title: { vi: "GitLab CI và GitHub Actions", en: "GitLab CI and GitHub Actions" },
      topics: ["devops"],
      blocks: [
        {
          id: "stages-needs-rules",
          title: "Stages, needs, rules",
          key: {
            vi: "Stage chạy tuần tự; `needs` tạo DAG để job chạy ngay khi phụ thuộc xong.",
            en: "Stages run in order; `needs` builds a DAG so a job starts once its deps finish.",
          },
          points: [
            {
              vi: "`rules: if` chọn job theo nhánh, MR, tag.",
              en: "`rules: if` picks jobs by branch, MR or tag.",
            },
            {
              vi: "`rules: changes` bỏ qua job khi thư mục không đổi.",
              en: "`rules: changes` skips a job when its folder is untouched.",
            },
            {
              vi: "GitHub: `needs` giữa job, `on` + `if` thay rules.",
              en: "GitHub: `needs` between jobs; `on` + `if` replace rules.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "deploy:", note: { vi: "job deploy", en: "deploy job" } },
              { code: "  needs: [test, build-image]", note: { vi: "chạy ngay khi hai job xong", en: "starts when both finish" } },
              { code: "  rules: [{ if: '$CI_COMMIT_BRANCH == \"main\"' }]", note: { vi: "chỉ trên main", en: "main only" } },
            ],
          },
        },
        {
          id: "runners",
          title: { vi: "Runner", en: "Runners" },
          key: {
            vi: "Runner là máy chạy job; hosted tiện, self-hosted khi cần mạng riêng hoặc máy lớn.",
            en: "Runners execute jobs; hosted is easy, self-hosted for private networks or big machines.",
          },
          hook: {
            vi: "Không build trên server production.",
            en: "Never build on production servers.",
          },
          points: [
            {
              vi: "GitLab chọn runner bằng `tags`, GitHub bằng `runs-on`.",
              en: "GitLab picks runners by `tags`, GitHub by `runs-on`.",
            },
            {
              vi: "Executor docker hoặc kubernetes: mỗi job một môi trường sạch.",
              en: "Docker or Kubernetes executor: a clean environment per job.",
            },
            {
              vi: "Self-hosted không nhận PR từ fork công khai.",
              en: "Self-hosted runners never run PRs from public forks.",
            },
          ],
        },
        {
          id: "cache-vs-artifacts",
          title: { vi: "Cache và artifacts", en: "Cache vs artifacts" },
          key: {
            vi: "Cache để tăng tốc, mất cũng được; artifact là đầu ra job sau cần.",
            en: "Cache speeds things up and may vanish; artifacts are outputs later jobs need.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "Cache", "Artifact"],
            rows: [
              [{ vi: "Dùng cho", en: "For" }, "`~/.m2`, `node_modules`", { vi: "jar, báo cáo test", en: "jar, test reports" }],
              ["Key", { vi: "hash `pom.xml`, lockfile", en: "hash of `pom.xml`, lockfile" }, { vi: "theo pipeline", en: "per pipeline" }],
              [{ vi: "Mất thì", en: "If missing" }, { vi: "build chậm hơn", en: "slower build" }, { vi: "job sau hỏng", en: "later job fails" }],
            ],
          },
        },
        {
          id: "environments-approvals",
          title: { vi: "Environment và duyệt", en: "Environments and approvals" },
          key: {
            vi: "Job deploy gắn environment để có lịch sử, khoá secret và người duyệt.",
            en: "Deploy jobs target an environment for history, scoped secrets and approvers.",
          },
          points: [
            {
              vi: "GitHub: required reviewers, wait timer, chỉ nhánh `main`.",
              en: "GitHub: required reviewers, wait timer, `main` branch only.",
            },
            {
              vi: "GitLab: protected environment, `when: manual` cho production.",
              en: "GitLab: protected environments, `when: manual` for production.",
            },
            {
              vi: "Secret production chỉ job của environment đó đọc được.",
              en: "Only that environment's jobs can read production secrets.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["build", "staging", { vi: "duyệt", en: "approve" }, "production"],
          },
        },
        {
          id: "reusable-workflows",
          title: { vi: "Workflow dùng lại", en: "Reusable workflows" },
          key: {
            vi: "Viết pipeline một lần, các repo gọi lại; pin theo tag hoặc SHA.",
            en: "Write the pipeline once and call it from every repo; pin to a tag or SHA.",
          },
          points: [
            {
              vi: "GitHub: `workflow_call` hoặc composite action.",
              en: "GitHub: `workflow_call` or a composite action.",
            },
            {
              vi: "GitLab: `include: project` hoặc CI/CD component.",
              en: "GitLab: `include: project` or a CI/CD component.",
            },
            {
              vi: "Action bên thứ ba: pin commit SHA, không tag.",
              en: "Third-party actions: pin a commit SHA, not a tag.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "jobs: { ci: {", note: { vi: "job gọi workflow chung", en: "job calling the shared workflow" } },
              { code: "  uses: org/ci/.github/workflows/java.yml@v2", note: { vi: "pin tag", en: "pinned tag" } },
              { code: "  secrets: inherit } }", note: { vi: "truyền secret xuống", en: "pass secrets down" } },
            ],
          },
        },
        {
          id: "oidc-to-aws",
          title: { vi: "OIDC tới AWS", en: "OIDC to AWS" },
          key: {
            vi: "CI xin token OIDC, AWS đổi lấy credentials tạm: không lưu access key.",
            en: "CI requests an OIDC token and AWS swaps it for temporary credentials: no stored keys.",
          },
          points: [
            {
              vi: "Trust policy khoá `sub` theo repo và nhánh.",
              en: "The trust policy pins `sub` to repo and branch.",
            },
            {
              vi: "GitHub cần `permissions: id-token: write`.",
              en: "GitHub needs `permissions: id-token: write`.",
            },
            {
              vi: "Role deploy chỉ quyền deploy, không admin.",
              en: "The deploy role gets deploy rights only, never admin.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "job CI", en: "CI job" }, { vi: "token OIDC", en: "OIDC token" }, "STS AssumeRoleWithWebIdentity", { vi: "credentials 1 giờ", en: "1-hour credentials" }],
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
            vi: "Job chạy ngay khi phụ thuộc xong, không đợi cả stage.",
            en: "A job starts when its deps finish, not the whole stage.",
          },
          question: { topic: "devops", slug: "gitlab-ci-needs-dag-rules" },
        },
        {
          q: {
            vi: "Cache khác artifacts thế nào?",
            en: "Cache vs artifacts?",
          },
          a: {
            vi: "Cache tăng tốc, mất được; artifact là đầu ra bắt buộc.",
            en: "Cache speeds up and may vanish; artifacts are required outputs.",
          },
          question: { topic: "devops", slug: "gitlab-ci-cache-vs-artifacts" },
        },
        {
          q: {
            vi: "CI vào AWS không cần access key thế nào?",
            en: "How does CI reach AWS without access keys?",
          },
          a: {
            vi: "OIDC: token của CI đổi lấy role tạm qua STS.",
            en: "OIDC: the CI token is exchanged for a temporary role via STS.",
          },
          question: { topic: "devops", slug: "aws-sts-assume-role-cross-account-oidc" },
        },
      ],
      recall: [
        {
          vi: "Stage tuần tự, `needs` tạo DAG.",
          en: "Stages in order; `needs` makes a DAG.",
        },
        {
          vi: "`rules` chọn job theo nhánh, thay đổi.",
          en: "`rules` pick jobs by branch and changes.",
        },
        {
          vi: "Cache tăng tốc, artifact chuyển đầu ra.",
          en: "Cache speeds up; artifacts carry outputs.",
        },
        {
          vi: "Production cần environment và người duyệt.",
          en: "Production needs an environment and approvers.",
        },
        {
          vi: "Workflow dùng lại pin tag, action pin SHA.",
          en: "Reusable workflows pin tags; actions pin SHAs.",
        },
        {
          vi: "OIDC tới AWS, không access key.",
          en: "OIDC to AWS, no access keys.",
        },
      ],
    },
    {
      id: "helm",
      title: { vi: "Helm", en: "Helm" },
      topics: ["devops"],
      blocks: [
        {
          id: "chart-structure",
          title: { vi: "Cấu trúc chart", en: "Chart structure" },
          key: {
            vi: "Chart là gói template Kubernetes; values điền vào, release là một lần cài.",
            en: "A chart packages Kubernetes templates; values fill them in; a release is one install.",
          },
          hook: {
            vi: "Chart là class, values là tham số, release là object.",
            en: "Chart is the class, values the arguments, release the object.",
          },
          points: [
            {
              vi: "`Chart.yaml`: tên, `version` của chart, `appVersion` của app.",
              en: "`Chart.yaml`: name, chart `version`, app `appVersion`.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Chart.yaml", note: { vi: "tên, version", en: "name, version" } },
              { label: "values.yaml", note: { vi: "giá trị mặc định", en: "defaults" } },
              { label: "templates/", note: "deployment, service, ingress" },
              { label: "templates/_helpers.tpl", note: { vi: "tên, label dùng chung", en: "shared names, labels" } },
            ],
          },
        },
        {
          id: "values-per-env",
          title: { vi: "Values theo môi trường", en: "Values per environment" },
          key: {
            vi: "Một chart, nhiều file values: `values.yaml` mặc định, `values-prod.yaml` chỉ ghi phần khác.",
            en: "One chart, many values files: defaults in `values.yaml`, only differences in `values-prod.yaml`.",
          },
          points: [
            {
              vi: "File sau ghi đè file trước; `--set` ghi đè tất cả.",
              en: "Later files override earlier ones; `--set` overrides all.",
            },
            {
              vi: "Không để secret trong values commit lên Git.",
              en: "Never commit secrets in values files.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "helm template api ./chart -f values-prod.yaml", note: { vi: "xem manifest sẽ ra", en: "render the manifests" } },
              { code: "helm diff upgrade api ./chart -f values-prod.yaml", note: { vi: "khác gì bản đang chạy", en: "diff against what runs" } },
            ],
          },
        },
        {
          id: "templates-helpers",
          title: { vi: "Template và helper", en: "Templates and helpers" },
          key: {
            vi: "Template dùng Go template; helper `define` một lần, `include` mọi nơi cho label và tên.",
            en: "Templates use Go templating; define a helper once and `include` it for names and labels.",
          },
          points: [
            {
              vi: "`required` báo lỗi sớm khi thiếu value.",
              en: "`required` fails early when a value is missing.",
            },
            {
              vi: "Annotation checksum của ConfigMap: đổi config là pod restart.",
              en: "A ConfigMap checksum annotation restarts pods on config change.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "image: {{ required \"image.tag\" .Values.image.tag }}", note: { vi: "thiếu tag là dừng", en: "stops without a tag" } },
              { code: "labels: {{- include \"api.labels\" . | nindent 4 }}", note: { vi: "label dùng chung, giữ thụt lề", en: "shared labels, indentation kept" } },
            ],
          },
        },
        {
          id: "upgrade-atomic",
          title: { vi: "Deploy an toàn với --atomic", en: "Safe deploys with --atomic" },
          key: {
            vi: "`helm upgrade --install --atomic --wait`: đợi pod ready, lỗi thì tự rollback.",
            en: "`helm upgrade --install --atomic --wait`: wait for ready pods, roll back on failure.",
          },
          points: [
            {
              vi: "`--install`: chưa có release thì cài, có thì nâng.",
              en: "`--install`: installs if missing, upgrades if present.",
            },
            {
              vi: "Đặt `--timeout 5m`, khớp với readiness probe.",
              en: "Set `--timeout 5m` to match readiness probes.",
            },
            {
              vi: "Helm 4: `--atomic` đổi tên thành `--rollback-on-failure`.",
              en: "Helm 4: `--atomic` is renamed `--rollback-on-failure`.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "helm upgrade --install api ./chart -n prod \\", note: { vi: "cài hoặc nâng", en: "install or upgrade" } },
              { code: "  -f values-prod.yaml --set image.tag=$SHA \\", note: { vi: "tag theo commit", en: "tag per commit" } },
              { code: "  --atomic --wait --timeout 5m", note: { vi: "lỗi là rollback", en: "roll back on failure" } },
            ],
          },
        },
        {
          id: "hooks-rollback",
          title: { vi: "Hook và rollback", en: "Hooks and rollback" },
          key: {
            vi: "Hook chạy job ở thời điểm định trước; `helm rollback` quay về revision cũ.",
            en: "Hooks run jobs at set points; `helm rollback` returns to an earlier revision.",
          },
          points: [
            {
              vi: "`pre-upgrade` cho migration DB, `hook-weight` để xếp thứ tự.",
              en: "`pre-upgrade` for DB migrations; `hook-weight` for ordering.",
            },
            {
              vi: "`hook-delete-policy` để job cũ không chặn lần sau.",
              en: "`hook-delete-policy` so old jobs don't block the next run.",
            },
            {
              vi: "Rollback không lùi migration DB: migration phải tương thích ngược.",
              en: "Rollback does not undo DB migrations: keep them backward compatible.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "helm history api -n prod", note: { vi: "xem các revision", en: "list revisions" } },
              { code: "helm rollback api 41 -n prod --wait", note: { vi: "về revision 41", en: "back to revision 41" } },
            ],
          },
        },
        {
          id: "helm-vs-kustomize",
          title: { vi: "Helm và Kustomize", en: "Helm vs Kustomize" },
          key: {
            vi: "Helm: template có tham số, đóng gói, phân phối; Kustomize: YAML thuần, vá bằng overlay.",
            en: "Helm: parameterised templates, packaged and shared; Kustomize: plain YAML patched by overlays.",
          },
          hook: {
            vi: "Hay dùng cả hai: Helm cài chart, Kustomize vá thêm.",
            en: "Often both: Helm installs the chart, Kustomize patches it.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "Helm", "Kustomize"],
            rows: [
              [{ vi: "Cách làm", en: "Approach" }, { vi: "template + values", en: "templates + values" }, { vi: "base + overlay vá", en: "base + patched overlays" }],
              [{ vi: "Hợp với", en: "Best for" }, { vi: "chart bên thứ ba, nhiều tham số", en: "third-party charts, many knobs" }, { vi: "app nội bộ, ít biến thể", en: "in-house apps, few variants" }],
              ["Rollback", { vi: "có revision sẵn", en: "built-in revisions" }, { vi: "nhờ Git hoặc Argo CD", en: "via Git or Argo CD" }],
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
            vi: "Một chart, `values.yaml` mặc định, file theo môi trường chỉ ghi phần khác.",
            en: "One chart, defaults in `values.yaml`, per-env files with only the differences.",
          },
          question: { topic: "devops", slug: "helm-charts-values-per-env" },
        },
        {
          q: {
            vi: "`--atomic` làm gì khi deploy?",
            en: "What does `--atomic` do on deploy?",
          },
          a: {
            vi: "Đợi release khoẻ; lỗi hoặc quá giờ thì tự rollback.",
            en: "Waits for a healthy release; on failure or timeout it rolls back.",
          },
          question: { topic: "devops", slug: "helm-upgrade-atomic-hooks" },
        },
        {
          q: {
            vi: "Chọn Helm hay Kustomize?",
            en: "Helm or Kustomize?",
          },
          a: {
            vi: "Helm khi cần đóng gói, tham số; Kustomize khi YAML thuần, ít biến thể.",
            en: "Helm to package and parameterise; Kustomize for plain YAML with few variants.",
          },
          question: { topic: "devops", slug: "helm-vs-kustomize" },
        },
      ],
      recall: [
        {
          vi: "Chart là template, values điền vào.",
          en: "Charts are templates; values fill them.",
        },
        {
          vi: "Values theo môi trường chỉ ghi phần khác.",
          en: "Per-env values hold only differences.",
        },
        {
          vi: "`helm diff` trước, deploy sau.",
          en: "`helm diff` first, deploy second.",
        },
        {
          vi: "Deploy bằng `--atomic --wait`, lỗi tự rollback.",
          en: "Deploy with `--atomic --wait`; failures roll back.",
        },
        {
          vi: "Migration ở hook, phải tương thích ngược.",
          en: "Migrations in hooks, backward compatible.",
        },
        {
          vi: "Helm đóng gói, Kustomize vá YAML.",
          en: "Helm packages, Kustomize patches YAML.",
        },
      ],
    },
    {
      id: "gitops-argocd",
      title: { vi: "GitOps với Argo CD", en: "GitOps with Argo CD" },
      topics: ["devops"],
      blocks: [
        {
          id: "gitops-pull",
          title: { vi: "GitOps là gì", en: "What GitOps is" },
          key: {
            vi: "Git là trạng thái mong muốn; agent trong cluster kéo về và làm cluster khớp Git.",
            en: "Git holds the desired state; an in-cluster agent pulls it and makes the cluster match.",
          },
          hook: {
            vi: "Git là nguồn sự thật, cluster là bản sao.",
            en: "Git is the source of truth; the cluster is a copy.",
          },
          points: [
            {
              vi: "CI build image, CD chỉ đổi tag trong repo config.",
              en: "CI builds the image; CD only bumps the tag in the config repo.",
            },
            {
              vi: "Cluster không mở quyền cho CI: pull, không push.",
              en: "CI gets no cluster credentials: pull, not push.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "commit tag mới", en: "commit new tag" },
              { vi: "repo config", en: "config repo" },
              { vi: "Argo CD so sánh", en: "Argo CD diffs" },
              { vi: "sync vào cluster", en: "sync to cluster" },
            ],
          },
        },
        {
          id: "sync-self-heal",
          title: "Sync, prune, self-heal",
          key: {
            vi: "Auto-sync áp Git vào cluster; self-heal sửa drift tay; prune xoá thứ Git đã bỏ.",
            en: "Auto-sync applies Git; self-heal reverts manual drift; prune deletes what Git removed.",
          },
          points: [
            {
              vi: "Synced/OutOfSync và Healthy/Degraded là hai trục riêng.",
              en: "Synced/OutOfSync and Healthy/Degraded are separate axes.",
            },
            {
              vi: "`kubectl edit` trên prod sẽ bị self-heal ghi đè.",
              en: "`kubectl edit` on prod gets overwritten by self-heal.",
            },
            {
              vi: "`ignoreDifferences` cho field do HPA hoặc controller đổi.",
              en: "`ignoreDifferences` for fields that HPA or controllers change.",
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
            vi: "App-of-apps: một Application quản các Application con; ApplicationSet sinh app từ generator.",
            en: "App-of-apps: one Application manages child Applications; ApplicationSet generates apps from a generator.",
          },
          points: [
            {
              vi: "Generator: list, cluster, thư mục Git, pull request.",
              en: "Generators: list, cluster, Git directory, pull request.",
            },
            {
              vi: "AppProject giới hạn repo, namespace, cluster được deploy.",
              en: "AppProject limits which repos, namespaces and clusters apps may use.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "root app", note: { vi: "trỏ tới thư mục apps/", en: "points at apps/" } },
              { label: "ApplicationSet", note: { vi: "sinh app theo thư mục, cluster", en: "generates apps per folder or cluster" } },
              { label: "Application", note: { vi: "một service ở một môi trường", en: "one service in one environment" } },
            ],
          },
        },
        {
          id: "sync-waves",
          title: { vi: "Sync wave và hook", en: "Sync waves and hooks" },
          key: {
            vi: "Sync wave xếp thứ tự áp: số nhỏ trước, wave sau đợi wave trước khoẻ.",
            en: "Sync waves order the apply: lower numbers first, each wave waits for the previous one to be healthy.",
          },
          points: [
            {
              vi: "Annotation `argocd.argoproj.io/sync-wave: \"-1\"` cho CRD, namespace.",
              en: "Annotation `argocd.argoproj.io/sync-wave: \"-1\"` for CRDs, namespaces.",
            },
            {
              vi: "Hook `PreSync` chạy migration trước khi app mới lên.",
              en: "A `PreSync` hook runs migrations before the new app starts.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["wave -1: CRD, namespace", "PreSync: migration", "wave 0: app", "wave 1: ingress"],
          },
        },
        {
          id: "gitops-rollback",
          title: "Rollback",
          key: {
            vi: "Rollback chuẩn GitOps là `git revert`; rollback trên UI chỉ tạm, auto-sync sẽ áp lại Git.",
            en: "The GitOps rollback is `git revert`; a UI rollback is temporary, auto-sync reapplies Git.",
          },
          hook: {
            vi: "Muốn đổi cluster, đổi Git.",
            en: "To change the cluster, change Git.",
          },
          points: [
            {
              vi: "Rollback trên UI cần tắt auto-sync trước.",
              en: "A UI rollback needs auto-sync off first.",
            },
            {
              vi: "Image tag bất biến theo SHA, không dùng `latest`.",
              en: "Immutable image tags by SHA, never `latest`.",
            },
          ],
        },
        {
          id: "argo-rollouts",
          title: "Argo Rollouts canary",
          key: {
            vi: "Rollout thay Deployment: chuyển dần traffic, đo metric, xấu thì tự quay về.",
            en: "A Rollout replaces the Deployment: shift traffic gradually, check metrics, abort if bad.",
          },
          points: [
            {
              vi: "Bước: `setWeight` 10, pause, AnalysisRun đọc Prometheus.",
              en: "Steps: `setWeight` 10, pause, an AnalysisRun reads Prometheus.",
            },
            {
              vi: "Chia traffic chính xác cần ingress hoặc service mesh.",
              en: "Exact traffic split needs an ingress controller or service mesh.",
            },
            {
              vi: "Blue-green cũng có: `activeService`, `previewService`.",
              en: "Blue-green too: `activeService`, `previewService`.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["10%", { vi: "phân tích", en: "analysis" }, "50%", { vi: "phân tích", en: "analysis" }, "100%"],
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
            vi: "Agent trong cluster kéo từ Git, tự sửa drift; CI không giữ quyền cluster.",
            en: "An in-cluster agent pulls from Git and fixes drift; CI holds no cluster credentials.",
          },
          question: { topic: "devops", slug: "gitops-argocd-vs-push-deploy" },
        },
        {
          q: {
            vi: "Sync wave dùng để làm gì?",
            en: "What are sync waves for?",
          },
          a: {
            vi: "Xếp thứ tự áp: CRD, migration trước, app sau.",
            en: "Ordering the apply: CRDs and migrations first, apps after.",
          },
          question: { topic: "devops", slug: "argocd-app-of-apps-sync-waves" },
        },
        {
          q: {
            vi: "Canary với Argo Rollouts chạy thế nào?",
            en: "How does a canary with Argo Rollouts work?",
          },
          a: {
            vi: "Tăng dần % traffic, mỗi bước đo metric, xấu thì abort.",
            en: "Raise traffic step by step, check metrics each step, abort if bad.",
          },
          question: { topic: "devops", slug: "argo-rollouts-canary-analysis" },
        },
      ],
      recall: [
        {
          vi: "Git là trạng thái mong muốn.",
          en: "Git is the desired state.",
        },
        {
          vi: "CI đổi tag, Argo CD kéo về.",
          en: "CI bumps the tag; Argo CD pulls.",
        },
        {
          vi: "Self-heal ghi đè sửa tay.",
          en: "Self-heal overwrites manual edits.",
        },
        {
          vi: "ApplicationSet sinh app cho nhiều service, cluster.",
          en: "ApplicationSet generates apps across services and clusters.",
        },
        {
          vi: "Sync wave: số nhỏ áp trước.",
          en: "Sync waves: lower numbers first.",
        },
        {
          vi: "Rollback bằng `git revert`, canary bằng Rollouts.",
          en: "Roll back with `git revert`; canary with Rollouts.",
        },
      ],
    },
    {
      id: "observability",
      title: { vi: "Observability: metric, log, trace", en: "Observability: metrics, logs, traces" },
      topics: ["devops"],
      blocks: [
        {
          id: "prometheus-pull",
          title: { vi: "Prometheus kéo metric", en: "Prometheus pulls metrics" },
          key: {
            vi: "Prometheus định kỳ scrape `/metrics` của từng target, lưu chuỗi thời gian theo label.",
            en: "Prometheus scrapes each target's `/metrics` on an interval and stores time series by label.",
          },
          hook: {
            vi: "Pull: Prometheus biết ngay ai im lặng.",
            en: "Pull: Prometheus notices who goes silent.",
          },
          points: [
            "Spring Boot: Actuator + Micrometer, `/actuator/prometheus`.",
            {
              vi: "Job ngắn hạn mới cần Pushgateway.",
              en: "Only short-lived jobs need the Pushgateway.",
            },
            {
              vi: "`up == 0` là target scrape lỗi.",
              en: "`up == 0` means a failed scrape.",
            },
          ],
        },
        {
          id: "cardinality",
          title: "Cardinality",
          key: {
            vi: "Mỗi tổ hợp label là một chuỗi; label như userId làm nổ bộ nhớ.",
            en: "Every label combination is a series; labels like userId blow up memory.",
          },
          points: [
            {
              vi: "Label tốt: method, status, route mẫu như `/orders/{id}`.",
              en: "Good labels: method, status, templated route like `/orders/{id}`.",
            },
            {
              vi: "Chi tiết từng request để ở log và trace.",
              en: "Per-request detail belongs in logs and traces.",
            },
          ],
          art: {
            kind: "table",
            head: ["Labels", { vi: "Số chuỗi", en: "Series" }],
            rows: [
              ["method x status", "5 x 6 = 30"],
              ["+ route (50)", { vi: "1.500", en: "1,500" }],
              ["+ userId (1M)", { vi: "1,5 tỷ: sập", en: "1.5 billion: down" }],
            ],
          },
        },
        {
          id: "promql",
          title: { vi: "PromQL: rate và histogram_quantile", en: "PromQL: rate and histogram_quantile" },
          key: {
            vi: "Counter chỉ tăng, luôn bọc `rate()`; p99 tính từ bucket bằng `histogram_quantile`.",
            en: "Counters only go up, so wrap them in `rate()`; compute p99 from buckets with `histogram_quantile`.",
          },
          points: [
            {
              vi: "Cửa sổ `rate` ít nhất 4 lần scrape interval.",
              en: "A `rate` window of at least 4 scrape intervals.",
            },
            {
              vi: "Không lấy trung bình của p99 giữa các pod.",
              en: "Never average p99s across pods.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "sum(rate(http_server_requests_seconds_count{status=~\"5..\"}[5m]))", note: { vi: "lỗi 5xx mỗi giây", en: "5xx per second" } },
              { code: "histogram_quantile(0.99, sum by (le) (rate(http_server_requests_seconds_bucket[5m])))", note: { vi: "độ trễ p99, `sum by (le)` trước", en: "p99 latency, `sum by (le)` first" } },
            ],
          },
        },
        {
          id: "alertmanager-grafana",
          title: { vi: "Alertmanager và Grafana", en: "Alertmanager and Grafana" },
          key: {
            vi: "Prometheus đánh giá rule; Alertmanager gom nhóm, chặn trùng, định tuyến; Grafana để xem.",
            en: "Prometheus evaluates rules; Alertmanager groups, dedupes and routes; Grafana is for viewing.",
          },
          points: [
            {
              vi: "`for: 5m` để bỏ nhiễu chớp nhoáng.",
              en: "`for: 5m` filters out brief blips.",
            },
            {
              vi: "Inhibition: node sập thì tắt cảnh báo pod trên node.",
              en: "Inhibition: a down node silences its pods' alerts.",
            },
            {
              vi: "Cảnh báo theo triệu chứng người dùng, không theo CPU.",
              en: "Alert on user symptoms, not CPU.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["rule", "Prometheus", "Alertmanager", "Slack / PagerDuty"],
          },
        },
        {
          id: "loki-vs-elk",
          title: { vi: "Log: Loki và ELK", en: "Logs: Loki vs ELK" },
          key: {
            vi: "Loki chỉ đánh index label, rẻ; ELK đánh index toàn văn, tìm mạnh nhưng tốn.",
            en: "Loki indexes only labels and is cheap; ELK indexes full text, powerful but costly.",
          },
          hook: {
            vi: "Log ra stdout dạng JSON, kèm traceId.",
            en: "Log JSON to stdout with a traceId.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "Loki", "ELK"],
            rows: [
              ["Index", "label", { vi: "toàn văn", en: "full text" }],
              [{ vi: "Chi phí", en: "Cost" }, { vi: "thấp, lưu object storage", en: "low, object storage" }, { vi: "cao, cần RAM và đĩa", en: "high, needs RAM and disk" }],
              [{ vi: "Hợp với", en: "Best for" }, { vi: "log app có traceId", en: "app logs with a traceId" }, { vi: "tìm kiếm, phân tích sâu", en: "search and deep analysis" }],
            ],
          },
        },
        {
          id: "otel-collector",
          title: "OpenTelemetry Collector",
          key: {
            vi: "App gửi OTLP về Collector; Collector lọc, lấy mẫu, đẩy tới nhiều backend.",
            en: "Apps send OTLP to the Collector; it filters, samples and exports to many backends.",
          },
          points: [
            "Pipeline: receivers → processors → exporters.",
            {
              vi: "Đổi backend không phải sửa code app.",
              en: "Switching backends needs no app code change.",
            },
            {
              vi: "Java agent tự gắn trace cho HTTP, JDBC, Kafka.",
              en: "The Java agent auto-traces HTTP, JDBC and Kafka.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["app (OTLP)", "Collector", "Prometheus / Tempo / Loki"],
          },
        },
        {
          id: "golden-signals",
          title: "Golden signals",
          key: {
            vi: "Bốn tín hiệu vàng: latency, traffic, errors, saturation; đủ để biết dịch vụ có ổn.",
            en: "Four golden signals: latency, traffic, errors, saturation; enough to tell if a service is OK.",
          },
          points: [
            {
              vi: "RED cho service, USE cho tài nguyên máy.",
              en: "RED for services, USE for machine resources.",
            },
            {
              vi: "Latency tách request thành công và request lỗi.",
              en: "Split latency of successful and failed requests.",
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
            vi: "Quá nhiều tổ hợp label, mỗi tổ hợp một chuỗi: Prometheus hết RAM.",
            en: "Too many label combinations, each a series: Prometheus runs out of memory.",
          },
          question: { topic: "devops", slug: "prometheus-pull-model-cardinality" },
        },
        {
          q: {
            vi: "Tính p99 latency bằng PromQL thế nào?",
            en: "How do you compute p99 latency in PromQL?",
          },
          a: {
            vi: "`histogram_quantile` trên `sum by (le)` của `rate` các bucket.",
            en: "`histogram_quantile` over `sum by (le)` of the bucket `rate`.",
          },
          question: { topic: "devops", slug: "promql-rate-irate-histogram-quantile" },
        },
        {
          q: {
            vi: "Golden signals gồm những gì?",
            en: "What are the golden signals?",
          },
          a: {
            vi: "Latency, traffic, errors, saturation: bốn chỉ số phải có đầu tiên.",
            en: "Latency, traffic, errors, saturation: the first four to have.",
          },
          question: { topic: "devops", slug: "golden-signals-red-use" },
        },
      ],
      recall: [
        {
          vi: "Prometheus kéo `/metrics` theo chu kỳ.",
          en: "Prometheus pulls `/metrics` on an interval.",
        },
        {
          vi: "Không đưa userId vào label.",
          en: "No userId in labels.",
        },
        {
          vi: "Counter luôn bọc `rate()`.",
          en: "Always wrap counters in `rate()`.",
        },
        {
          vi: "Cảnh báo theo triệu chứng, gom ở Alertmanager.",
          en: "Alert on symptoms, route via Alertmanager.",
        },
        {
          vi: "Loki index label, ELK index toàn văn.",
          en: "Loki indexes labels, ELK full text.",
        },
        {
          vi: "Collector OTel tách app khỏi backend.",
          en: "The OTel Collector decouples apps from backends.",
        },
      ],
    },
    {
      id: "sre-incidents",
      title: { vi: "SRE và xử lý sự cố", en: "SRE and incident response" },
      topics: ["devops"],
      blocks: [
        {
          id: "sli-slo-sla",
          title: "SLI, SLO, SLA",
          key: {
            vi: "SLI là số đo, SLO là mục tiêu nội bộ, SLA là cam kết có phạt.",
            en: "An SLI is a measurement, an SLO an internal target, an SLA a contract with penalties.",
          },
          points: [
            {
              vi: "SLI: tỉ lệ request tốt trên tổng request.",
              en: "SLI: good requests over total requests.",
            },
            {
              vi: "SLO chặt hơn SLA để còn chỗ phản ứng.",
              en: "Set the SLO tighter than the SLA to leave room.",
            },
            {
              vi: "100% là mục tiêu sai: đắt và chậm ra tính năng.",
              en: "100% is the wrong target: costly and slows features.",
            },
          ],
          art: {
            kind: "table",
            head: ["SLO", { vi: "Được phép hỏng mỗi 30 ngày", en: "Allowed downtime per 30 days" }],
            rows: [
              ["99%", { vi: "7,2 giờ", en: "7.2 hours" }],
              [{ vi: "99,9%", en: "99.9%" }, { vi: "43 phút", en: "43 minutes" }],
              [{ vi: "99,99%", en: "99.99%" }, { vi: "4,3 phút", en: "4.3 minutes" }],
            ],
          },
        },
        {
          id: "error-budget",
          title: "Error budget",
          key: {
            vi: "Error budget = 100% - SLO; còn budget thì ship nhanh, hết thì ưu tiên ổn định.",
            en: "Error budget = 100% - SLO; budget left means ship fast, none left means stabilise.",
          },
          hook: {
            vi: "Budget là tiền được tiêu cho rủi ro.",
            en: "The budget is money you may spend on risk.",
          },
          points: [
            {
              vi: "Cảnh báo theo burn rate, không theo từng lỗi.",
              en: "Alert on burn rate, not individual errors.",
            },
            {
              vi: "Burn rate 14,4 trong 1 giờ: gọi người ngay.",
              en: "Burn rate 14.4 over 1 hour: page someone now.",
            },
            {
              vi: "Policy viết sẵn: hết budget thì đóng băng release.",
              en: "Agree the policy upfront: no budget, release freeze.",
            },
          ],
        },
        {
          id: "on-call-runbook",
          title: { vi: "On-call và runbook", en: "On-call and runbooks" },
          key: {
            vi: "Mỗi cảnh báo gọi người phải hành động được và có runbook đi kèm.",
            en: "Every paging alert must be actionable and come with a runbook.",
          },
          points: [
            {
              vi: "Runbook: dấu hiệu, kiểm gì, lệnh gì, khi nào escalate.",
              en: "Runbook: symptoms, checks, commands, when to escalate.",
            },
            {
              vi: "Vai trò: incident commander, người sửa, người thông báo.",
              en: "Roles: incident commander, fixer, communicator.",
            },
            {
              vi: "Giảm thiệt hại trước: rollback ngay, tìm gốc sau.",
              en: "Mitigate first: roll back now, root cause later.",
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
          title: { vi: "Postmortem không đổ lỗi", en: "Blameless postmortem" },
          key: {
            vi: "Postmortem tìm lỗ hổng hệ thống, không tìm người; chốt bằng việc có chủ và hạn.",
            en: "A postmortem looks for system gaps, not people, and ends with owned, dated actions.",
          },
          hook: {
            vi: "Người sai là triệu chứng, hệ thống cho phép sai là bệnh.",
            en: "The mistake is a symptom; the system that allowed it is the disease.",
          },
          points: [
            {
              vi: "Gồm: timeline, ảnh hưởng, nguyên nhân gốc, action items.",
              en: "Contents: timeline, impact, root cause, action items.",
            },
            {
              vi: "Hỏi \"5 why\" tới khi gặp quy trình, công cụ.",
              en: "Ask \"5 whys\" until you reach process or tooling.",
            },
          ],
        },
        {
          id: "crashloop-oomkilled",
          title: "CrashLoopBackOff, OOMKilled",
          key: {
            vi: "Đọc log lần chạy trước; exit 137 kèm OOMKilled là vượt memory limit.",
            en: "Read the previous run's logs; exit 137 with OOMKilled means the memory limit was hit.",
          },
          points: [
            {
              vi: "JVM: `-XX:MaxRAMPercentage=75`, chừa chỗ cho off-heap.",
              en: "JVM: `-XX:MaxRAMPercentage=75`, leaving room for off-heap.",
            },
            {
              vi: "Probe liveness quá gắt cũng gây restart vòng.",
              en: "An over-strict liveness probe also causes restart loops.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "kubectl logs api-7d9f --previous", note: { vi: "log lần chết trước", en: "logs of the last crash" } },
              { code: "kubectl describe pod api-7d9f", note: "Last State, Reason, Events" },
              { code: "kubectl top pod api-7d9f", note: { vi: "memory đang dùng thật", en: "actual memory use" } },
            ],
          },
        },
        {
          id: "disk-full",
          title: { vi: "Đầy đĩa", en: "Disk full" },
          key: {
            vi: "Tìm thư mục lớn, rồi file đã xoá mà tiến trình còn giữ.",
            en: "Find the big directories, then deleted files still held open by a process.",
          },
          points: [
            {
              vi: "Hết inode cũng báo đầy: `df -i`.",
              en: "Running out of inodes also looks full: `df -i`.",
            },
            {
              vi: "Chặn tái diễn: logrotate, giới hạn log Docker, journald.",
              en: "Prevent repeats: logrotate, Docker log limits, journald caps.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "df -h && df -i", note: { vi: "phân vùng nào đầy, block hay inode", en: "which mount is full, blocks or inodes" } },
              { code: "du -xh / --max-depth=2 | sort -h | tail", note: { vi: "thư mục lớn nhất", en: "largest directories" } },
              { code: "lsof +L1", note: { vi: "file đã xoá còn bị giữ", en: "deleted files still open" } },
            ],
          },
        },
        {
          id: "dns-debug",
          title: { vi: "Lỗi DNS", en: "DNS failures" },
          key: {
            vi: "Kiểm từ trong pod: resolv.conf, CoreDNS, rồi `nslookup` tên đầy đủ.",
            en: "Check from inside the pod: resolv.conf, CoreDNS, then `nslookup` the full name.",
          },
          points: [
            {
              vi: "`ndots:5` làm tên ngoài thử nhiều lần, chậm.",
              en: "`ndots:5` makes external names try many suffixes, slowly.",
            },
            {
              vi: "Ngoài cluster: `dig +trace`, kiểm TTL khi đổi record.",
              en: "Outside the cluster: `dig +trace`, mind TTL when changing records.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "kubectl exec -it api-7d9f -- cat /etc/resolv.conf", note: "nameserver, search, ndots" },
              { code: "kubectl exec -it api-7d9f -- nslookup db.prod.svc.cluster.local", note: { vi: "phân giải tên service", en: "resolve the service name" } },
              { code: "kubectl -n kube-system logs -l k8s-app=kube-dns", note: { vi: "log CoreDNS", en: "CoreDNS logs" } },
            ],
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
            vi: "100% trừ SLO; còn thì ship, hết thì dừng tính năng, sửa ổn định.",
            en: "100% minus the SLO; budget left means ship, none left means freeze features and fix reliability.",
          },
          question: { topic: "devops", slug: "slo-error-budget-policy" },
        },
        {
          q: {
            vi: "Pod Spring Boot bị OOMKilled liên tục, xử lý thế nào?",
            en: "A Spring Boot pod keeps getting OOMKilled. What do you do?",
          },
          a: {
            vi: "Xem `--previous`, so heap với limit, đặt `MaxRAMPercentage`, chỉnh limit.",
            en: "Check `--previous`, compare heap with the limit, set `MaxRAMPercentage`, adjust the limit.",
          },
          question: { topic: "devops", slug: "jvm-container-crashloop-oomkilled-debug" },
        },
        {
          q: {
            vi: "Server báo đầy đĩa, làm gì trước?",
            en: "The server's disk is full. What first?",
          },
          a: {
            vi: "`df`, `du` tìm thủ phạm, `lsof +L1`, rồi bật logrotate.",
            en: "`df`, `du` to find the culprit, `lsof +L1`, then set up logrotate.",
          },
          question: { topic: "devops", slug: "log-disk-full-journald-logrotate-docker" },
        },
      ],
      recall: [
        {
          vi: "SLI đo, SLO mục tiêu, SLA hợp đồng.",
          en: "SLI measures, SLO targets, SLA contracts.",
        },
        {
          vi: "Hết error budget thì ưu tiên ổn định.",
          en: "No error budget left: reliability first.",
        },
        {
          vi: "Cảnh báo phải hành động được, có runbook.",
          en: "Alerts must be actionable, with a runbook.",
        },
        {
          vi: "Rollback trước, tìm nguyên nhân sau.",
          en: "Roll back first, root cause later.",
        },
        {
          vi: "Exit 137 kèm OOMKilled: vượt memory limit.",
          en: "Exit 137 with OOMKilled: memory limit hit.",
        },
        {
          vi: "Đầy đĩa: `df`, `du`, `lsof +L1`.",
          en: "Disk full: `df`, `du`, `lsof +L1`.",
        },
      ],
    },
    {
      id: "devsecops",
      title: { vi: "DevSecOps và secrets", en: "DevSecOps and secrets" },
      topics: ["devops"],
      blocks: [
        {
          id: "pipeline-scans",
          title: { vi: "Quét trong pipeline", en: "Scanning in the pipeline" },
          key: {
            vi: "Mỗi PR chạy SAST, quét dependency và image; lỗi nghiêm trọng thì chặn merge.",
            en: "Every PR runs SAST, dependency and image scans; critical findings block the merge.",
          },
          points: [
            "SAST: Semgrep, CodeQL; SCA: Dependabot, Trivy.",
            {
              vi: "Quét secret: gitleaks ở pre-commit và CI.",
              en: "Secret scanning: gitleaks in pre-commit and CI.",
            },
            {
              vi: "Chặn CRITICAL có bản vá, không chặn mọi thứ.",
              en: "Block fixable CRITICALs, not everything.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["commit", "gitleaks", "SAST", "build", "Trivy", "push"],
          },
        },
        {
          id: "trivy-sbom",
          title: { vi: "Trivy và SBOM", en: "Trivy and SBOM" },
          key: {
            vi: "SBOM liệt kê mọi thành phần trong image; có nó, CVE mới tra trong phút.",
            en: "An SBOM lists every component in the image; with it, a new CVE is checked in minutes.",
          },
          points: [
            {
              vi: "Định dạng: CycloneDX hoặc SPDX, lưu cùng image.",
              en: "Formats: CycloneDX or SPDX, stored with the image.",
            },
            {
              vi: "Base image nhỏ (distroless) thì ít CVE.",
              en: "A small base image (distroless) means fewer CVEs.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "trivy image --severity CRITICAL --ignore-unfixed --exit-code 1 app:$SHA", note: { vi: "CRITICAL có bản vá: đỏ", en: "fixable CRITICAL: fail" } },
              { code: "trivy image --format cyclonedx -o sbom.json app:$SHA", note: { vi: "xuất SBOM", en: "export the SBOM" } },
            ],
          },
        },
        {
          id: "least-privilege",
          title: { vi: "Quyền tối thiểu", en: "Least privilege" },
          key: {
            vi: "Mỗi máy, pipeline, pod chỉ có đúng quyền cần, credentials tạm, có hạn.",
            en: "Each machine, pipeline and pod gets only what it needs, with short-lived credentials.",
          },
          hook: {
            vi: "Hỏi: token này lộ thì mất gì?",
            en: "Ask: if this token leaks, what do we lose?",
          },
          points: [
            {
              vi: "IAM: role riêng cho từng service, không dùng `*`.",
              en: "IAM: one role per service, no `*`.",
            },
            {
              vi: "Pod lấy quyền AWS qua IRSA hoặc Pod Identity.",
              en: "Pods get AWS access via IRSA or Pod Identity.",
            },
            {
              vi: "Kubernetes: ServiceAccount riêng, RBAC theo namespace.",
              en: "Kubernetes: own ServiceAccount, namespace-scoped RBAC.",
            },
          ],
        },
        {
          id: "secrets-kubernetes",
          title: { vi: "Secret trên Kubernetes", en: "Secrets on Kubernetes" },
          key: {
            vi: "Secret Kubernetes chỉ là base64; secret thật để ở kho ngoài, đồng bộ vào cluster.",
            en: "A Kubernetes Secret is only base64; keep real secrets in an external store, synced in.",
          },
          hook: {
            vi: "Bật mã hoá etcd, giới hạn ai được `get secret`.",
            en: "Enable etcd encryption and limit who can `get secret`.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Cách", en: "Option" }, { vi: "Hoạt động", en: "How it works" }, { vi: "Hợp với", en: "Best for" }],
            rows: [
              ["Vault", { vi: "kho riêng, secret động, có hạn", en: "own store, dynamic expiring secrets" }, { vi: "nhiều team, nhiều cloud", en: "many teams, many clouds" }],
              ["External Secrets", { vi: "đồng bộ từ Secrets Manager, Vault", en: "syncs from Secrets Manager, Vault" }, { vi: "đã có kho của cloud", en: "an existing cloud store" }],
              ["Sealed Secrets", { vi: "mã hoá, commit được lên Git", en: "encrypted, safe to commit" }, { vi: "GitOps nhỏ, không kho ngoài", en: "small GitOps, no external store" }],
            ],
          },
        },
        {
          id: "image-signing",
          title: { vi: "Ký image với cosign", en: "Signing images with cosign" },
          key: {
            vi: "CI ký image theo digest; cluster chỉ chạy image có chữ ký hợp lệ.",
            en: "CI signs the image by digest; the cluster runs only images with a valid signature.",
          },
          points: [
            {
              vi: "Keyless: ký bằng OIDC của CI, ghi vào Rekor.",
              en: "Keyless: sign with the CI's OIDC identity, logged in Rekor.",
            },
            {
              vi: "Kiểm ở admission: Kyverno hoặc Sigstore policy-controller.",
              en: "Verify at admission: Kyverno or the Sigstore policy-controller.",
            },
            {
              vi: "Deploy theo digest `@sha256:`, không theo tag.",
              en: "Deploy by digest `@sha256:`, not by tag.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "cosign sign registry/app@sha256:ab12...", note: { vi: "ký theo digest", en: "sign by digest" } },
              { code: "cosign verify registry/app@sha256:ab12... \\", note: { vi: "kiểm chữ ký", en: "verify the signature" } },
              { code: "  --certificate-identity-regexp=org/app --certificate-oidc-issuer=$ISSUER", note: { vi: "đúng repo, đúng CI", en: "right repo, right CI" } },
            ],
          },
        },
        {
          id: "secret-leak",
          title: { vi: "Lộ secret thì làm gì", en: "When a secret leaks" },
          key: {
            vi: "Thu hồi, xoay secret ngay; dọn lịch sử Git là bước sau, không thay được.",
            en: "Revoke and rotate immediately; scrubbing Git history comes after and is no substitute.",
          },
          points: [
            {
              vi: "Coi như đã lộ khi lên repo, kể cả private.",
              en: "Assume it's compromised once pushed, even to a private repo.",
            },
            {
              vi: "Đọc audit log: CloudTrail xem key bị dùng chưa.",
              en: "Check audit logs: CloudTrail shows whether the key was used.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "thu hồi", en: "revoke" },
              { vi: "xoay", en: "rotate" },
              { vi: "kiểm audit log", en: "check audit logs" },
              { vi: "dọn lịch sử", en: "clean history" },
              { vi: "chặn bằng gitleaks", en: "block with gitleaks" },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Pipeline DevSecOps gồm những bước quét nào?",
            en: "Which scans belong in a DevSecOps pipeline?",
          },
          a: {
            vi: "Secret scan, SAST, SCA, quét image, SBOM; CRITICAL có bản vá thì chặn.",
            en: "Secret scan, SAST, SCA, image scan, SBOM; block fixable CRITICALs.",
          },
          question: { topic: "devops", slug: "devsecops-pipeline-sast-sca-trivy-sbom" },
        },
        {
          q: {
            vi: "Quản lý secret cho CI và Kubernetes thế nào?",
            en: "How do you manage secrets for CI and Kubernetes?",
          },
          a: {
            vi: "Kho ngoài (Vault, Secrets Manager), OIDC cho CI, External Secrets vào cluster.",
            en: "An external store (Vault, Secrets Manager), OIDC for CI, External Secrets into the cluster.",
          },
          question: { topic: "devops", slug: "secrets-management-ci-kubernetes" },
        },
        {
          q: {
            vi: "Lỡ commit secret lên repo, làm gì?",
            en: "A secret got committed to the repo. What now?",
          },
          a: {
            vi: "Thu hồi, xoay ngay, kiểm audit log, rồi mới dọn lịch sử.",
            en: "Revoke and rotate now, check audit logs, then clean history.",
          },
          question: { topic: "devops", slug: "secret-committed-to-repo" },
        },
      ],
      recall: [
        {
          vi: "PR chạy SAST, SCA, quét image.",
          en: "PRs run SAST, SCA and image scans.",
        },
        {
          vi: "SBOM giúp tra CVE mới trong phút.",
          en: "An SBOM answers a new CVE in minutes.",
        },
        {
          vi: "Mỗi service một role, không `*`.",
          en: "One role per service, no `*`.",
        },
        {
          vi: "Secret Kubernetes chỉ là base64.",
          en: "Kubernetes Secrets are just base64.",
        },
        {
          vi: "Ký theo digest, kiểm ở admission.",
          en: "Sign by digest, verify at admission.",
        },
        {
          vi: "Lộ secret: thu hồi, xoay trước.",
          en: "Leaked secret: revoke and rotate first.",
        },
      ],
    },
  ],
};
