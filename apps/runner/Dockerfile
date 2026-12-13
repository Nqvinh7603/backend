# syntax=docker/dockerfile:1
# Build đầy đủ từ mã nguồn (dùng ở máy). CI dùng Dockerfile.ci với jar đã test.
FROM maven:3.10-eclipse-temurin-25-alpine AS build
WORKDIR /src
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -q -B dependency:go-offline
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -q -B -DskipTests package

FROM eclipse-temurin:25-jre-alpine
RUN addgroup -g 1500 sbxio && adduser -D -H -u 1501 -G sbxio -s /sbin/nologin runner \
 && install -d -m 2770 -o 0 -g 1500 /sandbox /sandbox/1 /sandbox/2 /sandbox/3 /sandbox/4 /aws /aws/1 /aws/2
WORKDIR /app
COPY --from=build /src/target/lib/ lib/
COPY --from=build /src/target/runner.jar runner.jar
USER 1501:1500
ENV JAVA_TOOL_OPTIONS="-Xmx48m -Xss256k -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:-UsePerfData"
ENTRYPOINT ["java", "-jar", "/app/runner.jar"]
