# syntax=docker/dockerfile:1
# Sandbox chạy một bài nộp Java rồi tự thoát (container dùng một lần, docker restart dựng lại bản sạch).
# Thiết kế và mô hình đe doạ: apps/runner/README.md.

# ---- build: worker + JRE tối thiểu (java.base + javac) với CDS archive mặc định
FROM eclipse-temurin:25-jdk-alpine AS build
WORKDIR /b
COPY src/ src/
RUN javac --release 25 -d classes src/Worker.java \
 && jar --create --file worker.jar --main-class Worker -C classes . \
 && jlink --add-modules java.base,java.compiler,jdk.compiler --strip-debug --no-header-files --no-man-pages \
      --compress=zip-6 --output /jre \
 && /jre/bin/java -Xshare:dump >/dev/null

# ---- run: chỉ JRE + worker; không shell lạ, không compiler ngoài javac, không mạng (compose: network_mode none)
FROM alpine:3.24
RUN apk add --no-cache setpriv util-linux-misc \
 && rm -rf /var/cache/apk /etc/apk /lib/apk /usr/share/apk \
 && addgroup -g 61001 job1 && adduser -D -H -u 61001 -G job1 -s /sbin/nologin job1 \
 && addgroup -g 61002 job2 && adduser -D -H -u 61002 -G job2 -s /sbin/nologin job2 \
 && addgroup -g 1500 sbxio \
 && install -d -m 2770 -o 0 -g 1500 /io && mkdir -p /work /scratch
COPY --from=build /jre /opt/jre
COPY --from=build /b/worker.jar /opt/worker.jar
ENV JAVA_HOME=/opt/jre PATH=/opt/jre/bin:/usr/sbin:/usr/bin:/sbin:/bin
# Worker là PID 1, chạy uid 0 nhưng compose chỉ để lại CAP_SETUID/SETGID/KILL (để hạ quyền và giết tiến trình bài nộp);
# mã của người dùng luôn chạy uid 61001/61002, không capability nào, no-new-privileges.
ENTRYPOINT ["/opt/jre/bin/java", "-Xmx40m", "-Xss512k", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:CICompilerCount=1", "-XX:-UsePerfData", "-Xshare:auto", "-jar", "/opt/worker.jar"]
