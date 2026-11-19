---
title: "Maven và cấu trúc dự án Spring Boot"
description: "POM và toạ độ GAV, lifecycle với phase và goal, scope và phụ thuộc bắc cầu đọc bằng dependency:tree, starter parent và BOM quản lý version, Maven wrapper, kho ~/.m2 và mirror, bố cục thư mục, fat jar và DevTools, kèm output chạy thật trên Spring Boot 3.5."
date: 2026-11-18
area: devops-tooling
level: junior
kind: concept
series: backend-fundamentals
tags: [maven, pom, spring-boot, dependency-management, build-tool]
---

> Cụm bài **Spring MVC từ đầu đến cuối**: **1. Maven và cấu trúc dự án** · [2. DispatcherServlet và view](/posts/spring-mvc-dispatcherservlet-va-view) · [3. Form và validation](/posts/form-binding-va-validation-spring-mvc) · [4. Form login với Spring Security](/posts/spring-security-form-login) · [5. Session và remember-me](/posts/spring-session-va-remember-me) · [6. Upload file](/posts/upload-file-spring-mvc) · [7. Giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) · [8. Phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification)

Mở một dự án Spring Boot, thứ đầu tiên bạn gặp là `pom.xml`, `mvnw` và một cây thư mục cố định. Bài này giải thích Maven làm gì với chúng: tải thư viện, chọn version, chạy các bước build, đóng gói thành một file jar chạy được. Đọc xong, bạn đọc được POM, sửa được lỗi tải thư viện và trả lời được các câu phỏng vấn về build.

:::summary
- POM mô tả dự án; mỗi thư viện có toạ độ **groupId:artifactId:version** (GAV).
- Lifecycle gồm các phase theo thứ tự; gọi `package` là chạy luôn `compile` và `test` trước nó. Việc thật do **goal của plugin** gắn vào phase.
- Scope quyết định thư viện có mặt lúc compile, test hay chỉ lúc chạy; thư viện kéo theo thư viện khác (bắc cầu), xem bằng `mvn dependency:tree`.
- `spring-boot-starter-parent` quản lý version cho hàng trăm thư viện: **đừng tự ghi version** cho thư viện Boot đã quản lý.
- `~/.m2/repository` là cache cục bộ; lỗi tải thì xoá đúng thư mục hỏng hoặc chạy `mvn -U`, không cần xoá cả `.m2`.
- Bẫy số 1: toạ độ cũ `mysql:mysql-connector-java` đã bị chuyển; dùng `com.mysql:mysql-connector-j` không ghi version.

**Hình dung:** POM là công thức nấu ăn, `~/.m2` là tủ lạnh, Maven Central là chợ. Maven đọc công thức, lấy nguyên liệu trong tủ, thiếu thì đi chợ, rồi nấu theo đúng thứ tự các bước.
:::

**Sơ đồ tóm tắt:**

```mermaid
flowchart LR
  A["pom.xml: toạ độ GAV"] --> B["Parent/BOM quản lý version"]
  B --> C["Dependency, scope, bắc cầu"]
  C --> D{"Có trong ~/.m2?"}
  D -->|"Không"| E["Tải từ Maven Central"]
  D -->|"Có"| F["Lifecycle: compile, test, package"]
  E --> F
  F --> G["Fat jar: java -jar"]
```

::::sheet
### POM và toạ độ GAV
`pom.xml` khai báo dự án là ai, dùng thư viện gì, build thế nào. Mỗi artifact có toạ độ duy nhất **groupId:artifactId:version**.

| Trường | Ý nghĩa | Ví dụ |
| --- | --- | --- |
| `groupId` | Tổ chức, tên miền đảo ngược | `com.example` |
| `artifactId` | Tên dự án, module | `shop` |
| `version` | `-SNAPSHOT` là bản đang phát triển | `0.0.1-SNAPSHOT` |

### Lifecycle, phase và goal
Gọi một **phase** là chạy mọi phase trước nó: `mvn package` chạy cả `compile` và `test`. Việc thật do **goal của plugin** gắn vào phase.

```mermaid
flowchart TD
  V["validate"] --> C["compile: compiler:compile"]
  C --> T["test: surefire:test"]
  T --> P["package: jar, rồi repackage"]
  P --> VE["verify"]
  VE --> I["install: chép vào ~/.m2"]
  I --> D["deploy: đẩy lên repository"]
```

### Scope và phụ thuộc bắc cầu
**Scope** cho biết thư viện cần ở giai đoạn nào. Lab khai báo 9 dependency nhưng `mvn dependency:tree` in ra 105 dòng; trùng thì bản **gần gốc nhất** thắng.

| Scope | Có trong jar chạy | Ví dụ |
| --- | --- | --- |
| `compile` | Có | `spring-boot-starter-web` |
| `runtime` | Có, không có lúc compile | Driver JDBC |
| `test` | Không | `spring-boot-starter-test` |
| `provided` | Không, server cung cấp | Servlet API trên Tomcat ngoài |

### Starter parent và BOM
Spring Boot chọn sẵn bộ version chạy được với nhau. Parent hoặc **BOM** đưa bảng đó vào `dependencyManagement`, nên dependency **không cần version**.

- `dependencyManagement` chỉ chọn version, không thêm thư viện
- Có parent công ty: import BOM `spring-boot-dependencies`
- Starter gói theo tính năng: web = MVC + Jackson + Tomcat
- Nâng vì bản vá: ghi đè property, ví dụ `hibernate.version`

### Sửa lỗi tải thư viện
`mvnw` tải đúng bản Maven dự án cần; thư viện nằm trong cache **`~/.m2/repository`**. Lỗi tải thì sửa đúng chỗ hỏng, không xoá cả `.m2`.

```mermaid
flowchart TD
  E["could not resolve, invalid LOC header"] --> U["./mvnw -U clean package"]
  U -->|"vẫn lỗi"| R["Xoá đúng thư mục artifact hỏng"]
  R -->|"vẫn lỗi"| M["Mạng bị chặn: proxy, mirror trong settings.xml"]
```

### Fat jar và DevTools
`spring-boot-maven-plugin` gói code, mọi thư viện và một **launcher** vào một jar chạy bằng `java -jar`, Tomcat nằm sẵn trong đó.

- Lab: jar thường 64 KB, fat jar 58 MB (68 jar thư viện)
- `JarLauncher` đọc jar lồng trong jar rồi gọi `main`
- Jar là mặc định; war chỉ khi deploy lên Tomcat ngoài
- DevTools tự bị loại khỏi fat jar

### Ghi nhớ
- Class `@SpringBootApplication` đặt ở package gốc.
- `target/` là output, không commit.
- File trong `static/` ai cũng tải được qua URL.
- Không commit `~/.m2/settings.xml`: thường chứa mật khẩu.
### Điểm phỏng vấn
- Phase khác goal? → Phase là bước trừu tượng; goal là việc cụ thể của plugin.
- Vì sao dependency không có version? → Parent, BOM của Boot quản lý version.
- Hai version cùng một jar? → Gần gốc nhất thắng; ép bằng `dependencyManagement`.
### Lỗi thường gặp
- Dùng toạ độ cũ `mysql:mysql-connector-java`; đúng là `com.mysql:mysql-connector-j`.
- Tự ghi version cho thư viện Boot đã quản lý, lệch bảng version.
- `ddl-auto=update` trên production thay vì Flyway, Liquibase.
::::

## 1. Maven giải quyết việc gì

**Ý chính:** Maven là công cụ build (build tool): nó tải thư viện, biên dịch, chạy test và đóng gói theo một quy trình chuẩn, nên ai clone dự án về cũng build ra cùng một kết quả.

Không có build tool, bạn phải tự tải từng file jar, tự ghép classpath (danh sách nơi JVM tìm class) và tự gõ lệnh `javac`. Maven thay bằng ba quy ước:

- **Khai báo thay vì ra lệnh**: bạn ghi "cần thư viện X bản Y" trong POM, Maven tự tìm và tải.
- **Bố cục thư mục chuẩn**: code ở `src/main/java`, test ở `src/test/java`. Không phải cấu hình đường dẫn.
- **Lifecycle chuẩn**: `mvn package` ở dự án nào cũng có nghĩa giống nhau.

Maven không phải trang tài liệu thư viện. Nó chỉ lấy thư viện từ một **repository** (kho chứa jar và POM), mặc định là Maven Central.

:::tradeoff[Maven hay Gradle]{level=mid}
- **Maven**: XML khai báo, ít "phép thuật", dự án nào cũng giống nhau, IDE và CI hỗ trợ sẵn. Đổi lại: tuỳ biến bước build khó, build lớn chậm hơn.
- **Gradle**: script bằng Kotlin/Groovy, build tăng dần (incremental) và build cache nhanh hơn rõ ở dự án nhiều module, linh hoạt. Đổi lại: mỗi dự án một kiểu, script dễ thành code khó đọc.
- Dự án Spring Boot vừa và nhỏ: Maven là lựa chọn an toàn. Monorepo nhiều module, Android, build cần tuỳ biến nhiều: Gradle.
:::

## 2. POM và toạ độ GAV

**Ý chính:** `pom.xml` (Project Object Model) khai báo dự án là ai, dùng thư viện gì và build thế nào. Mỗi artifact được định danh duy nhất bằng groupId, artifactId và version.

POM giống `package.json` của Node.js. Ba trường định danh:

| Trường | Ý nghĩa | Ví dụ |
| --- | --- | --- |
| `groupId` | tổ chức, viết theo tên miền đảo ngược | `com.example` |
| `artifactId` | tên dự án hay module | `shop` |
| `version` | phiên bản; đuôi `-SNAPSHOT` là bản đang phát triển, có thể thay đổi | `0.0.1-SNAPSHOT` |

Trong repository, toạ độ thành đường dẫn: `com/example/shop/0.0.1-SNAPSHOT/shop-0.0.1-SNAPSHOT.jar`. Vì thế đổi groupId là đổi "địa chỉ" của thư viện, như chuyện MySQL ở mục 5.

::::deep[POM của lab, đọc từng phần]
POM của dự án lab trong cụm bài này (Spring Boot 3.5.9, Java 21), rút gọn:

```xml
<project>
  <modelVersion>4.0.0</modelVersion>
  <parent>                                   <!-- kế thừa cấu hình và bảng version của Boot -->
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.9</version>
    <relativePath/>                          <!-- lấy parent từ repository, không tìm ở thư mục cha -->
  </parent>
  <groupId>com.example</groupId>
  <artifactId>shop</artifactId>
  <version>0.0.1-SNAPSHOT</version>
  <properties>
    <java.version>21</java.version>          <!-- parent dùng nó để đặt maven.compiler.release -->
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>   <!-- không có <version> -->
    </dependency>
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <scope>runtime</scope>
    </dependency>
    <!-- thymeleaf, validation, security, data-jpa, spring-session-jdbc, test... -->
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <configuration>
          <annotationProcessorPaths>          <!-- sinh class metamodel Product_ cho Specification -->
            <path>
              <groupId>org.hibernate.orm</groupId>
              <artifactId>hibernate-jpamodelgen</artifactId>
              <version>${hibernate.version}</version>   <!-- dùng lại property của Boot -->
            </path>
          </annotationProcessorPaths>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>  <!-- đóng gói fat jar -->
      </plugin>
    </plugins>
  </build>
</project>
```

`${hibernate.version}` là property do parent định nghĩa. Kiểm tra giá trị thật bằng `mvn help:evaluate -Dexpression=hibernate.version -q -DforceStdout`, lab in ra `6.6.39.Final`. Từ Hibernate 6.3, processor còn có tên mới là `hibernate-processor`; tên cũ vẫn tải được.
::::

## 3. Lifecycle, phase và goal

**Ý chính:** lifecycle là chuỗi phase có thứ tự (`validate → compile → test → package → verify → install → deploy`). Gọi một phase là chạy mọi phase trước nó; mỗi phase làm việc gì là do goal của plugin gắn vào.

- **Phase**: một bước trừu tượng, ví dụ `package` = "đóng gói".
- **Goal**: một việc cụ thể của plugin, viết `plugin:goal`, ví dụ `compiler:compile`, `surefire:test`.
- **Binding**: packaging `jar` gắn sẵn goal vào phase. Thêm plugin là gắn thêm goal.

Output thật khi chạy `mvn package` trên lab (các dòng `---` là goal được chạy):

```text
--- resources:3.3.1:resources (default-resources) @ shop ---
--- compiler:3.14.1:compile (default-compile) @ shop ---
--- resources:3.3.1:testResources (default-testResources) @ shop ---
--- compiler:3.14.1:testCompile (default-testCompile) @ shop ---
--- surefire:3.5.4:test (default-test) @ shop ---
--- jar:3.4.2:jar (default-jar) @ shop ---
--- spring-boot:3.5.9:repackage (repackage) @ shop ---
```

Goal cuối là của `spring-boot-maven-plugin`: nó gói lại jar thường thành fat jar (mục 8).

:::til[Gọi một phase là chạy mọi phase đứng trước nó]{level=junior}
`mvn package` chạy cả `compile` và `test`. Vì thế test hỏng thì không ra jar. `mvn install` còn chép jar vào `~/.m2` để dự án khác trên máy dùng được. `mvn clean package` thì `clean` thuộc một lifecycle riêng, chạy trước để xoá `target/`.

Bỏ test: `-DskipTests` vẫn biên dịch test nhưng không chạy; `-Dmaven.test.skip=true` bỏ cả biên dịch test. Còn `mvn spring-boot:run` là gọi thẳng một goal, không đi qua lifecycle.
:::

## 4. Dependency: scope và phụ thuộc bắc cầu

**Ý chính:** scope cho biết thư viện cần ở giai đoạn nào. Thư viện bạn khai báo lại kéo theo thư viện của nó (bắc cầu); `mvn dependency:tree` cho thấy cả cây và ai kéo ai vào.

| Scope | Có khi compile | Có khi test | Có trong jar chạy | Ví dụ |
| --- | --- | --- | --- | --- |
| `compile` (mặc định) | có | có | có | `spring-boot-starter-web` |
| `runtime` | không | có | có | driver JDBC, `h2` |
| `test` | không (chỉ code test) | có | không | `spring-boot-starter-test` |
| `provided` | có | có | không, môi trường chạy cung cấp | servlet API khi deploy war lên Tomcat ngoài |

Driver JDBC để `runtime` là đúng: code chỉ dùng interface `javax.sql.DataSource`, không gọi class của MySQL, nên không ai lỡ import nó.

Lab khai báo **9** dependency, nhưng `mvn dependency:tree` in ra **105** dòng. Lọc vài thư viện để thấy chúng đến từ đâu:

```text
$ mvn dependency:tree -Dincludes=org.hibernate.orm,org.springframework:spring-webmvc,\
    org.hibernate.validator,org.apache.tomcat.embed:tomcat-embed-core
+- org.springframework.boot:spring-boot-starter-web:jar:3.5.9:compile
|  +- org.springframework.boot:spring-boot-starter-tomcat:jar:3.5.9:compile
|  |  \- org.apache.tomcat.embed:tomcat-embed-core:jar:10.1.50:compile
|  \- org.springframework:spring-webmvc:jar:6.2.15:compile
+- org.springframework.boot:spring-boot-starter-validation:jar:3.5.9:compile
|  \- org.hibernate.validator:hibernate-validator:jar:8.0.3.Final:compile
\- org.springframework.boot:spring-boot-starter-data-jpa:jar:3.5.9:compile
   \- org.hibernate.orm:hibernate-core:jar:6.6.39.Final:compile
```

Hai bản cùng một thư viện cùng xuất hiện trên cây thì Maven chọn bản **gần gốc nhất** (nearest wins), hoà thì bản khai báo trước. Quy tắc này hay gây lỗi `NoSuchMethodError` khi một thư viện cũ kéo bản thấp hơn vào.

::::deep[Xử lý xung đột version: exclusion, dependencyManagement và enforcer]
Ba công cụ, theo thứ tự nên dùng:

1. **`dependencyManagement`**: ép một version cho cả cây, kể cả bắc cầu. Đây là cách starter parent làm (mục 5).
2. **`<exclusions>`**: cắt một nhánh bắc cầu không muốn, ví dụ bỏ Tomcat để dùng Jetty:

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
  <exclusions>
    <exclusion>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-tomcat</artifactId>
    </exclusion>
  </exclusions>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jetty</artifactId>
</dependency>
```

3. **`maven-enforcer-plugin`** với rule `dependencyConvergence`: build hỏng ngay khi cây có hai version khác nhau của cùng một thư viện, thay vì để lỗi lúc chạy.

Lệnh hay dùng: `mvn dependency:tree -Dverbose` (hiện cả nhánh bị loại vì trùng), `mvn dependency:analyze` (thư viện khai báo mà không dùng, hoặc dùng mà không khai báo).
::::

## 5. Starter parent, BOM và starter

**Ý chính:** Spring Boot đã chọn sẵn một bộ version chạy được với nhau. Parent hoặc BOM đưa bảng đó vào `dependencyManagement`, nên bạn khai báo thư viện không cần version. Starter là gói dependency theo chủ đề.

- **`dependencyManagement`**: bảng "nếu ai dùng thư viện X thì dùng bản Y". Nó không thêm thư viện nào vào dự án.
- **BOM** (bill of materials): một POM chỉ chứa `dependencyManagement`, để import. `spring-boot-dependencies` là BOM của Boot.
- **`spring-boot-starter-parent`**: kế thừa BOM đó, cộng thêm cấu hình plugin (encoding UTF-8, `java.version`, resource filtering, `repackage`).
- **Starter**: `spring-boot-starter-web` = Spring MVC + Jackson + Tomcat nhúng + validation cơ bản. Bạn chọn theo tính năng, không theo từng jar.

Dự án công ty đã có parent riêng thì không kế thừa được starter parent; khi đó import BOM:

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-dependencies</artifactId>
      <version>3.5.9</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

:::pitfall[mysql-connector-java đã đổi toạ độ]{level=junior}
Tài liệu khoá học dùng `mysql:mysql-connector-java:8.0.33`. Toạ độ này đã được chuyển (relocated) sang `com.mysql:mysql-connector-j`. Thử thêm toạ độ cũ vào lab, Maven cảnh báo:

```text
[WARNING] The artifact mysql:mysql-connector-java:jar:8.0.33 has been relocated
          to com.mysql:mysql-connector-j:jar:8.0.33
\- com.mysql:mysql-connector-j:jar:8.0.33:runtime
```

Vẫn chạy, nhưng bị ghim ở 8.0.33. Khai báo `com.mysql:mysql-connector-j` **không version** thì Boot 3.5.9 chọn `9.5.0`, bản được test cùng Boot và có bản vá bảo mật.
:::

:::pitfall[Tự ghi version cho thư viện Spring Boot đã quản lý]{level=mid}
Tài liệu gợi ý thêm `hibernate-validator:8.0.1.Final` bằng tay. Không cần: `spring-boot-starter-validation` đã kéo `8.0.3.Final`, đúng bản Boot đã test. Ghi version tay làm lệch khỏi bảng của Boot; lần nâng Boot sau bạn phải nhớ sửa từng dòng, quên là có hai version cùng chạy.

Cần nâng một thư viện vì bản vá bảo mật thì ghi đè **property** của Boot (`<hibernate.version>…</hibernate.version>`), không ghi version vào từng dependency. Kiểm tra thư viện có được quản lý không: tra bảng "Dependency Versions" trong tài liệu Boot, hoặc bỏ `<version>` đi xem Maven có báo thiếu không.
:::

## 6. Maven wrapper và kho ~/.m2

**Ý chính:** `mvnw` tải và chạy đúng bản Maven dự án cần, nên không phải cài Maven. Thư viện tải về nằm trong `~/.m2/repository` và được dùng lại; khi một lần tải bị hỏng, chỉ cần xoá đúng thư mục đó.

- **`mvnw`** (shell script cho macOS và Linux) và **`mvnw.cmd`** (Windows) đọc `.mvn/wrapper/maven-wrapper.properties` để biết bản Maven, tải về `~/.m2/wrapper` ở lần đầu. CI và mọi máy dev dùng cùng một bản Maven.
- **`~/.m2/repository`**: cache cục bộ, theo đường dẫn GAV. Lần build thứ hai không tải lại; lab build lại với `-o` (offline) mất 1,6 giây.
- **`~/.m2/settings.xml`**: cấu hình theo máy: mirror, proxy, tài khoản vào repository nội bộ. Không commit file này vào dự án vì nó thường chứa mật khẩu.

Lỗi hay gặp: mạng chập chờn giữa chừng, Maven để lại file `*.lastUpdated` hoặc jar dở dang, các lần sau báo "could not resolve" hoặc "invalid LOC header". Cách sửa theo thứ tự:

1. `./mvnw -U clean package`: `-U` ép kiểm tra lại các bản đã báo lỗi.
2. Xoá đúng thư mục hỏng, ví dụ `rm -rf ~/.m2/repository/com/mysql/mysql-connector-j/9.5.0`, hoặc mọi file `*.lastUpdated`.
3. Mạng chặn Maven Central (proxy công ty, firewall): khai báo proxy hoặc mirror trong `settings.xml`.

:::pitfall[Xoá cả thư mục .m2 mỗi khi build lỗi]{level=junior}
Tài liệu khoá học khuyên xoá toàn bộ `.m2` khi gặp lỗi cache. Cách này chạy được nhưng tải lại hàng trăm MB cho mọi dự án trên máy, và nếu nguyên nhân là mạng bị chặn thì tải lại vẫn lỗi. Đọc thông báo lỗi để biết artifact nào hỏng, xoá thư mục của artifact đó, rồi chạy lại với `-U`.

Lỗi do một thư viện tự cài bằng `mvn install` (bản `-SNAPSHOT` cũ) cũng nằm trong `.m2`: build lại module đó thay vì xoá cache.
:::

::::deep[Mirror và repository nội bộ trong settings.xml]
**Mirror** là địa chỉ thay thế cho một repository: Maven muốn tải từ `central` thì chuyển sang mirror. Ở công ty, mirror thường là repository nội bộ (Nexus, Artifactory) vừa làm cache vừa kiểm soát thư viện nào được dùng.

```xml
<!-- ~/.m2/settings.xml -->
<settings>
  <mirrors>
    <mirror>
      <id>company-nexus</id>
      <mirrorOf>central</mirrorOf>          <!-- "*" = mọi repository -->
      <url>https://nexus.example.dev/repository/maven-public/</url>
    </mirror>
  </mirrors>
  <servers>
    <server>
      <id>company-nexus</id>                 <!-- trùng id của mirror -->
      <username>${env.NEXUS_USER}</username>
      <password>${env.NEXUS_TOKEN}</password>
    </server>
  </servers>
</settings>
```

:::pitfall[Mirror là nơi bạn giao toàn bộ chuỗi cung ứng]{level=mid}
Tài liệu khoá học đưa một mirror công cộng của bên thứ ba để vượt lỗi mạng. Mọi jar bạn build sẽ đến từ máy chủ đó: nếu nó bị chỉnh sửa, code lạ chạy trong ứng dụng của bạn. Chỉ dùng mirror tin được (repository nội bộ, mirror chính thức), luôn qua HTTPS (Maven 3.8.1+ chặn sẵn repository HTTP). Ở môi trường nghiêm ngặt, bật kiểm tra checksum (`<checksumPolicy>fail</checksumPolicy>`) hoặc dùng plugin kiểm chữ ký.
:::
::::

## 7. Cấu trúc dự án Spring Boot

**Ý chính:** code ở `src/main/java`, tài nguyên ở `src/main/resources`, test ở `src/test/java`; mọi thứ sinh ra nằm trong `target/`, không commit. Spring Boot thêm quy ước riêng: `static/` cho file tĩnh, `templates/` cho view, `application.properties` cho cấu hình.

```text
shop/
├── pom.xml, mvnw, mvnw.cmd, .mvn/wrapper/
├── src/main/java/com/example/shop/
│   ├── ShopApplication.java          # @SpringBootApplication: gốc component scan
│   ├── domain/  repo/  service/  web/  security/  storage/
├── src/main/resources/
│   ├── application.properties        # cấu hình
│   ├── templates/                    # view Thymeleaf (render ở server)
│   └── static/                       # css, js, ảnh: phục vụ nguyên trạng
├── src/test/java/...                 # test, cùng package với code
└── target/                           # classes/, generated-sources/, *.jar (sinh ra)
```

Vài điểm hay hiểu sai:

- **Class `@SpringBootApplication` phải ở package gốc**: component scan (quét tìm bean) chỉ quét package của nó và các package con. Đặt ở `com.example.shop.web` thì `service/` không được quét. Cơ chế bean ở bài [IoC và DI](/posts/ioc-va-dependency-injection).
- **`target/` không phải thứ "JVM chạy"** như tài liệu nói. Nó là thư mục output: `classes/` (bytecode và resources đã chép), `generated-sources/` (ví dụ class `Product_` do annotation processor sinh), jar cuối cùng. JVM chạy class trên classpath, IDE trỏ classpath vào `target/classes`.
- **`static/` công khai**: ai cũng tải được file trong đó qua URL. Không để file cấu hình hay dữ liệu người dùng ở đây.
- **JSP** không đặt trong `resources/` mà trong `src/main/webapp/WEB-INF/`, và chỉ chạy khi đóng gói war ([phần 2](/posts/spring-mvc-dispatcherservlet-va-view)).

Cách chia package theo tầng (`web`, `service`, `repo`) hay theo tính năng (`cart`, `order`) bàn ở bài [DDD và cấu trúc package](/posts/ddd-va-cau-truc-package).

:::pitfall[ddl-auto=update trên production]{level=mid}
Khoá học đặt `spring.jpa.hibernate.ddl-auto=update` để Hibernate tự sửa bảng theo entity. Tiện khi học, nguy hiểm khi chạy thật: nó không xoá cột cũ, không đổi kiểu cột an toàn, không có lịch sử, và hai instance khởi động cùng lúc có thể cùng sửa schema. Production dùng migration có phiên bản (Flyway, Liquibase) như ở bài [database](/posts/database), và đặt `ddl-auto=validate` để Hibernate chỉ kiểm tra entity khớp bảng.
:::

## 8. Fat jar, jar hay war, và DevTools

**Ý chính:** `spring-boot-maven-plugin` gói code của bạn, mọi thư viện và một launcher vào một jar chạy được bằng `java -jar`. Tomcat nằm sẵn trong đó, nên không cần cài server.

Số đo thật trên lab sau `mvn package`:

| File | Kích thước | Nội dung |
| --- | --- | --- |
| `shop-0.0.1-SNAPSHOT.jar.original` | 64 KB | chỉ code và resources của mình |
| `shop-0.0.1-SNAPSHOT.jar` | 58 MB | thêm 68 jar thư viện trong `BOOT-INF/lib/` và launcher |

```text
$ unzip -p target/shop-0.0.1-SNAPSHOT.jar META-INF/MANIFEST.MF
Main-Class: org.springframework.boot.loader.launch.JarLauncher
Start-Class: com.example.shop.ShopApplication
Spring-Boot-Classes: BOOT-INF/classes/
Spring-Boot-Lib: BOOT-INF/lib/
Spring-Boot-Layers-Index: BOOT-INF/layers.idx
```

`java -jar` chạy `JarLauncher`; launcher dựng classloader đọc được jar lồng trong jar, rồi mới gọi `main` của `ShopApplication`. File `layers.idx` chia jar thành lớp (thư viện ít đổi, code hay đổi) để build Docker image tận dụng cache. Dockerfile tách fat jar thành layer để sửa code chỉ đẩy vài KB có ở [Docker cho Spring Boot](/posts/docker-cho-spring-boot).

**jar hay war**: jar chạy độc lập là mặc định và hợp với container. War chỉ cần khi phải deploy lên Tomcat hay server ứng dụng có sẵn, hoặc khi dùng JSP.

**DevTools** tự khởi động lại ứng dụng khi class trên classpath thay đổi, và tắt cache template khi phát triển. Nó dùng hai classloader: thư viện nạp một lần, code của bạn nạp lại, nên restart nhanh hơn chạy lại từ đầu. Lưu ý: IntelliJ phải build (Ctrl+F9 hoặc bật "Build project automatically") thì class mới đổi.

:::til[DevTools tự bị loại khỏi fat jar]{level=junior}
Khai báo DevTools với `<optional>true</optional>` (hoặc scope `runtime`). `repackage` mặc định **không** đưa DevTools vào fat jar, và DevTools tự tắt khi ứng dụng chạy từ `java -jar`. Vì thế quên gỡ nó cũng không làm production tự restart. Đừng bật `spring.devtools.restart.enabled` hay remote DevTools trên môi trường thật.
:::

## Bài tập

### Bài 1: Đọc cây dependency

Trong một dự án Spring Boot có `spring-boot-starter-web` và `spring-boot-starter-data-jpa`: (a) tìm starter nào kéo `jackson-databind` và Hibernate vào, (b) cho biết version HikariCP mà Boot chọn, (c) thêm một thư viện cũ phụ thuộc `jackson-databind` bản thấp hơn và giải thích Maven chọn bản nào.

::::deep[Lời giải bài 1]
(a) `mvn dependency:tree -Dincludes=com.fasterxml.jackson.core:jackson-databind,org.hibernate.orm` : Jackson đến qua `spring-boot-starter-web → spring-boot-starter-json`, Hibernate qua `spring-boot-starter-data-jpa`.

(b) `mvn help:evaluate -Dexpression=hikaricp.version -q -DforceStdout`, hoặc tìm `HikariCP` trên cây.

(c) Vì version của Jackson nằm trong `dependencyManagement` của Boot, bảng quản lý **thắng** quy tắc "gần gốc nhất": cả cây dùng bản của Boot. Chạy `mvn dependency:tree -Dverbose` sẽ thấy dòng `(version managed from …)`. Nếu thư viện không có trong bảng quản lý, bản gần gốc hơn thắng. Muốn chắc chắn, thêm enforcer rule `dependencyConvergence`.
::::

### Bài 2: Sửa lỗi tải thư viện

Một bạn báo: "build lỗi `Could not transfer artifact com.mysql:mysql-connector-j:jar:9.5.0`, đã xoá `.m2` hai lần vẫn lỗi; máy ở công ty". Viết các bước chẩn đoán và cách sửa.

::::deep[Lời giải bài 2]
1. Lỗi lặp lại sau khi xoá cache thì không phải cache hỏng mà là **không tới được repository**. Thử `curl -I https://repo.maven.apache.org/maven2/` từ máy đó.
2. Có proxy công ty: khai báo `<proxies>` trong `~/.m2/settings.xml` (host, port, `nonProxyHosts`).
3. Công ty có Nexus/Artifactory: khai báo `<mirror>` với `mirrorOf` = `central` hoặc `*`, kèm `<server>` cùng id để đăng nhập.
4. Chứng chỉ TLS do proxy tự ký (lỗi `PKIX path building failed`): nhập CA của công ty vào truststore của JDK đang chạy Maven, không tắt kiểm tra TLS.
5. Chạy lại `./mvnw -U package`. Xoá thư mục của đúng artifact nếu còn file `*.lastUpdated`.
::::

## Ghi nhớ

- Giải thích được phase khác goal thế nào, và vì sao `mvn package` chạy cả test.
- Biết chọn scope cho driver JDBC, thư viện test, servlet API khi deploy war.
- Đọc được `mvn dependency:tree` để tìm ai kéo một thư viện vào và vì sao version đó được chọn.
- Biết vì sao không ghi version cho thư viện Boot đã quản lý, và nâng version an toàn bằng property.
- Sửa được lỗi tải thư viện mà không xoá cả `.m2`.

## Câu hỏi phỏng vấn

### Junior

:::interview[groupId, artifactId và version dùng để làm gì?]{level=junior}
**Ba trường đó là toạ độ duy nhất của một artifact trong repository, Maven dùng chúng để tìm và tải đúng file.**

groupId là tổ chức (tên miền đảo ngược), artifactId là tên dự án, version là phiên bản. Toạ độ thành đường dẫn trong kho, ví dụ `com/mysql/mysql-connector-j/9.5.0/`. Đuôi `-SNAPSHOT` nghĩa là bản đang phát triển, có thể bị thay nội dung.
:::

:::interview[Scope runtime và provided khác nhau thế nào?]{level=junior}
**`runtime`: không cần khi compile nhưng có trong ứng dụng khi chạy. `provided`: cần khi compile nhưng không đóng gói, vì môi trường chạy đã có sẵn.**

Driver JDBC là `runtime` vì code chỉ dùng interface JDBC. Servlet API là `provided` khi deploy war lên Tomcat ngoài, vì Tomcat đã có nó.
:::

:::interview[mvnw là gì và vì sao nên commit nó?]{level=junior}
**Maven wrapper: script tải và chạy đúng bản Maven mà dự án khai báo, nên máy nào và CI nào cũng build bằng cùng một bản mà không cần cài Maven.**

Commit `mvnw`, `mvnw.cmd` và thư mục `.mvn/wrapper/`. Muốn nâng Maven chỉ cần sửa `maven-wrapper.properties`.
:::

### Mid

:::interview[Phase và goal trong Maven khác nhau thế nào?]{level=mid}
**Phase là một bước có thứ tự trong lifecycle; goal là một việc cụ thể của plugin. Phase không tự làm gì, nó chạy các goal gắn vào nó.**

Gọi một phase là chạy mọi phase trước nó: `mvn package` chạy `compile`, `test` rồi `jar:jar`, `spring-boot:repackage`. Gọi một goal (`mvn spring-boot:run`, `mvn dependency:tree`) thì chỉ chạy goal đó.
:::

:::interview[Vì sao trong dự án Spring Boot hầu hết dependency không có version?]{level=mid}
**Vì `spring-boot-starter-parent` kế thừa BOM `spring-boot-dependencies`, trong đó `dependencyManagement` đã ghi version cho hàng trăm thư viện được test cùng nhau.**

`dependencyManagement` chỉ quy định version, không thêm thư viện. Dự án đã có parent khác thì import BOM với `<type>pom</type><scope>import</scope>`. Cần đổi version thì ghi đè property như `hibernate.version`.
:::

:::interview[Hai thư viện kéo vào hai version khác nhau của cùng một jar. Maven chọn bản nào và bạn xử lý ra sao?]{level=mid}
**Nếu thư viện nằm trong `dependencyManagement` thì bản quản lý thắng; nếu không, bản gần gốc nhất trên cây thắng, hoà thì bản khai báo trước.**

Xem bằng `mvn dependency:tree -Dverbose`. Xử lý: ghim version trong `dependencyManagement`, dùng `<exclusions>` cắt nhánh sai, và thêm enforcer `dependencyConvergence` để build hỏng sớm thay vì `NoSuchMethodError` lúc chạy.
:::

### Senior

:::interview[Fat jar của Spring Boot chạy thế nào khi Java không đọc được jar lồng trong jar?]{level=senior}
**Manifest trỏ `Main-Class` vào `JarLauncher` của Boot; launcher dựng classloader riêng đọc `BOOT-INF/classes` và các jar trong `BOOT-INF/lib`, rồi gọi `main` của `Start-Class`.**

Classloader chuẩn của JDK không đọc được jar lồng nhau. `layers.idx` chia nội dung thành lớp để Docker image dùng cache: thư viện ít đổi nằm lớp dưới, code hay đổi ở lớp trên. Với khởi động nhanh hơn, có thể giải nén jar (`-Djarmode=tools extract`) hoặc dùng CDS/AOT.
:::

:::interview[Bạn bảo vệ chuỗi cung ứng thư viện của một dự án Maven thế nào?]{level=senior}
**Chỉ tải qua repository tin được (thường là proxy nội bộ), ghim version qua BOM, kiểm lỗ hổng tự động trong CI, và giữ danh sách dependency nhỏ.**

- Repository nội bộ làm mirror `*`, chặn tải trực tiếp từ Internet, chỉ HTTPS, checksum `fail`.
- Quét lỗ hổng (OWASP Dependency-Check, Dependabot, Snyk) và tạo SBOM (CycloneDX).
- Enforcer: cấm `-SNAPSHOT` khi release, cấm thư viện trong danh sách đen, buộc version hội tụ.
- `dependency:analyze` để gỡ thư viện khai báo mà không dùng.
:::

:::interview[Dự án Maven nhiều module: parent POM (kế thừa) và aggregator (`<modules>`) khác nhau thế nào?]{level=mid}
**Kế thừa (`<parent>`) cho module con nhận cấu hình chung; aggregation (`<modules>`) cho một lệnh build chạy nhiều module theo đúng thứ tự phụ thuộc. Thường một POM gốc `packaging pom` làm cả hai việc.**

- Parent chứa `dependencyManagement` và `pluginManagement` (chỉ khai version và cấu hình, không tự thêm dependency hay plugin), `properties`. Module con khai `<parent>` (mặc định tìm ở `../pom.xml`) và dùng dependency không ghi version.
- Aggregator liệt kê `<modules>`; Maven (reactor) sắp thứ tự build theo phụ thuộc giữa các module. `mvn -pl booking-api -am package` build một module cùng các module nó cần; `-amd` build thêm các module phụ thuộc vào nó.
- Dùng khi: các module release cùng nhau (một service chia `domain`, `infra`, `app`) hoặc dùng chung cấu hình. Thư viện có vòng đời riêng thì nên tách repo và publish lên kho nội bộ.
:::

:::interview[Maven profile dùng để làm gì? Có nên dùng nó để build riêng cho dev và prod không?]{level=mid}
**Profile là một bộ cấu hình POM chỉ áp dụng khi được kích hoạt (`-Pname`, theo property, JDK, OS hoặc file tồn tại); hợp cho khác biệt lúc build, không nên dùng để tạo artifact khác nhau cho từng môi trường.**

Dùng tốt: bật kiểm tra nặng ở CI (`-Pci` chạy thêm static analysis), build native image, chạy integration test. Không nên: nhét URL database hay secret prod vào profile Maven, vì mỗi môi trường ra một artifact khác nhau, thứ đã test không phải thứ được deploy. Cấu hình theo môi trường để lúc chạy (Spring profile, biến môi trường), một artifact cho mọi nơi. Xem profile đang bật: `mvn help:active-profiles`.
:::

:::interview[Surefire và Failsafe khác nhau thế nào? `-DskipTests` khác `-Dmaven.test.skip=true` ra sao?]{level=mid}
**Surefire chạy unit test (`*Test`) ở phase `test` và dừng build ngay khi fail; Failsafe chạy integration test (`*IT`) ở phase `integration-test` và chỉ báo fail ở `verify`, để bước dọn dẹp `post-integration-test` kịp chạy.**

- Vì vậy chạy integration test bằng `mvn verify`, không phải `mvn integration-test` (dừng giữa chừng thì container, server khởi động ở `pre-integration-test` có thể không được tắt).
- `-DskipTests`: vẫn biên dịch test, không chạy. `-Dmaven.test.skip=true`: bỏ cả biên dịch test; module khác cần `test-jar` của module này sẽ lỗi. Cả hai chỉ dùng khi build nhanh tại máy, không dùng trong pipeline release.
:::

:::interview[Super POM và effective POM là gì? Dùng `mvn help:effective-pom` khi nào?]{level=senior}
**Super POM là POM ngầm định mà mọi project kế thừa (thư mục chuẩn `src/main/java`, `target`, kho Maven Central); effective POM là kết quả cuối sau khi gộp Super POM, chuỗi parent, POM của bạn và các profile đang bật.**

Dùng `mvn help:effective-pom` (thêm `-Dverbose` để biết dòng nào đến từ file nào) khi: không hiểu vì sao một plugin chạy với cấu hình lạ, version một plugin hay dependency không như mình nghĩ, hoặc profile có được áp dụng không. Kết hợp với `mvn dependency:tree -Dverbose` (xem dependency nào bị loại vì xung đột) và `mvn help:describe -Dplugin=...` (goal và tham số của plugin) là ba lệnh gỡ rối build đáng nhớ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| build tool | /bɪld tuːl/ | công cụ build | "Maven is a declarative build tool with a fixed lifecycle." |
| coordinates | /koʊˈɔːr.dɪ.nəts/ | toạ độ GAV | "Every artifact is identified by its group, artifact and version coordinates." |
| lifecycle phase | /ˈlaɪf.saɪ.kəl feɪz/ | bước trong lifecycle | "Calling a phase runs every phase before it." |
| plugin goal | /ˈplʌɡ.ɪn ɡoʊl/ | việc cụ thể của plugin | "The repackage goal turns the plain jar into a fat jar." |
| transitive dependency | /ˈtræn.sə.tɪv dɪˈpen.dən.si/ | phụ thuộc bắc cầu | "Hibernate comes in as a transitive dependency of the JPA starter." |
| dependency scope | /dɪˈpen.dən.si skoʊp/ | phạm vi dependency | "The JDBC driver only needs runtime scope." |
| bill of materials | /bɪl əv məˈtɪr.i.əlz/ | BOM, bảng version | "We import the Spring Boot BOM because we already have a corporate parent." |
| relocated artifact | /riːˈloʊ.keɪ.tɪd ˈɑːr.tɪ.fækt/ | artifact đã đổi toạ độ | "The old MySQL coordinates are a relocated artifact." |
| local repository | /ˈloʊ.kəl rɪˈpɑː.zə.tɔːr.i/ | kho cục bộ ~/.m2 | "I only delete the broken folder in the local repository." |
| mirror | /ˈmɪr.ɚ/ | địa chỉ thay thế | "All downloads go through our internal Nexus mirror." |
| fat jar | /fæt dʒɑːr/ | jar chứa mọi thư viện | "The fat jar embeds Tomcat, so we just run java -jar." |

---

Ghi chép dựa trên tài liệu khoá học của Hỏi Dân IT, viết lại và bổ sung theo cách hiểu của mình.
