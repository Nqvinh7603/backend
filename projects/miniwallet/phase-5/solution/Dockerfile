# docker build -t miniwallet/wallet-service . (chạy ./mvnw package trước)
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY target/wallet-service-*.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
