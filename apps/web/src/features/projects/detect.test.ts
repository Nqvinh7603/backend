import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectFile, kindOf, mergeResults, parseImage } from "./detect";
import { TECHS } from "./techs";

// File thật trong repo (MiniWallet, API, plugin IntelliJ, compose của VPS, web) + mẫu kiểu Spring Initializr.
const ROOT = path.resolve(__dirname, "../../../../..");
const real = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const ids = (text: string, fileName?: string) => detectFile(text, fileName).techs.map((tech) => tech.id);

// Spring Boot 3 + jjwt 0.12, như pom.xml trong wireframe (ShopFlow).
const SHOPFLOW_POM = `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.3.4</version>
    <relativePath/>
  </parent>
  <groupId>vn.shopflow</groupId>
  <artifactId>shopflow-order-api</artifactId>
  <properties><java.version>21</java.version></properties>
  <dependencies>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-data-jpa</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-data-redis</artifactId></dependency>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-security</artifactId></dependency>
    <dependency><groupId>org.springframework.kafka</groupId><artifactId>spring-kafka</artifactId></dependency>
    <dependency><groupId>org.postgresql</groupId><artifactId>postgresql</artifactId><scope>runtime</scope></dependency>
    <dependency><groupId>org.flywaydb</groupId><artifactId>flyway-core</artifactId></dependency>
    <dependency><groupId>io.jsonwebtoken</groupId><artifactId>jjwt-api</artifactId><version>0.12.6</version></dependency>
    <dependency><groupId>org.testcontainers</groupId><artifactId>postgresql</artifactId><scope>test</scope></dependency>
    <dependency><groupId>org.projectlombok</groupId><artifactId>lombok</artifactId><optional>true</optional></dependency>
    <!-- <dependency><artifactId>spring-boot-starter-amqp</artifactId></dependency> -->
  </dependencies>
</project>`;

// Spring Initializr, Gradle Groovy.
const GROOVY = `plugins {
	id 'java'
	id 'org.springframework.boot' version '3.4.1'
	id 'io.spring.dependency-management' version '1.1.7'
}

group = 'com.example'

dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-amqp'
	implementation 'org.springframework.boot:spring-boot-starter-data-mongodb'
	implementation group: 'io.github.resilience4j', name: 'resilience4j-spring-boot3', version: '2.2.0'
	compileOnly 'org.projectlombok:lombok'
	annotationProcessor 'org.mapstruct:mapstruct-processor:1.6.3'
	runtimeOnly 'com.mysql:mysql-connector-j'
	testImplementation 'org.springframework.boot:spring-boot-starter-test'
	testImplementation 'org.testcontainers:junit-jupiter'
}`;

// Gradle Kotlin DSL với version catalog.
const KOTLIN_DSL = `plugins {
    kotlin("jvm") version "2.0.21"
    kotlin("plugin.spring") version "2.0.21"
    id("org.springframework.boot") version "3.3.5"
}

dependencies {
    implementation(platform("org.springframework.cloud:spring-cloud-dependencies:2024.0.0"))
    implementation("org.springframework.boot:spring-boot-starter-webflux")
    implementation(libs.spring.boot.starter.data.redis)
    implementation("org.springframework.cloud:spring-cloud-starter-gateway")
    testImplementation(libs.testcontainers.kafka)
}`;

const COMPOSE = `services:
  db:
    image: "postgres:16-alpine"
    environment:
      POSTGRES_PASSWORD: secret
  cache:
    image: redis:7.4.1
  broker:
    image: confluentinc/cp-kafka:7.7.0
  queue:
    image: rabbitmq:3.13-management
  proxy:
    image: docker.io/library/nginx:1.27
  app:
    build: .
`;

describe("kindOf", () => {
  it("uses the file name first, then the content", () => {
    expect(kindOf("", "pom.xml")).toBe("maven");
    expect(kindOf("", "build.gradle.kts")).toBe("gradle");
    expect(kindOf("", "compose.local.yml")).toBe("compose");
    expect(kindOf("", "docker-compose.prod.yml")).toBe("compose");
    expect(kindOf(SHOPFLOW_POM)).toBe("maven");
    expect(kindOf(GROOVY)).toBe("gradle");
    expect(kindOf(KOTLIN_DSL)).toBe("gradle");
    expect(kindOf(COMPOSE)).toBe("compose");
    expect(kindOf('{ "name": "x", "dependencies": {} }')).toBe("npm");
    expect(kindOf("# My project\nBuilt with Spring Boot.")).toBe("readme");
  });
});

describe("Maven pom.xml", () => {
  it("Given the ShopFlow pom, Then it finds the stack, the Boot version from the parent and the jjwt version, and ignores commented dependencies", () => {
    const result = detectFile(SHOPFLOW_POM);
    expect(result.kind).toBe("maven");
    expect(result.name).toBe("shopflow-order-api");
    expect(result.techs.map((tech) => tech.id)).toEqual(["spring-boot", "spring-web", "lombok", "spring-data-jpa", "postgresql", "redis", "flyway", "kafka", "spring-security", "jwt", "testcontainers"]);
    expect(result.techs.find((tech) => tech.id === "spring-boot")?.version).toBe("3.3.4");
    expect(result.techs.find((tech) => tech.id === "jwt")?.version).toBe("0.12.6");
    expect(result.techs.find((tech) => tech.id === "spring-web")?.version).toBeUndefined();
    expect(result.techs.find((tech) => tech.id === "jwt")?.sources).toEqual(["pom.xml: jjwt-api"]);
    expect(ids(SHOPFLOW_POM)).not.toContain("rabbitmq");
  });

  it("Given MiniWallet phase 3 (Spring Boot 4 starters, Testcontainers 2), Then Kafka, Flyway, PostgreSQL and the test stack are found", () => {
    const result = detectFile(real("projects/miniwallet/phase-3/solution/pom.xml"), "pom.xml");
    expect(result.name).toBe("payment-notification");
    expect(result.techs.map((tech) => tech.id)).toEqual(expect.arrayContaining(["spring-boot", "spring-web", "validation", "postgresql", "flyway", "kafka", "junit", "testcontainers"]));
    expect(result.techs.find((tech) => tech.id === "spring-boot")?.version).toBe("4.2.0");
  });

  it("Given the SteelReed API pom, Then security, OAuth2, cache, observability and ShedLock are found", () => {
    const found = ids(real("apps/api/pom.xml"), "pom.xml");
    expect(found).toEqual(expect.arrayContaining(["spring-boot", "spring-web", "spring-data-jpa", "postgresql", "flyway", "spring-security", "oauth2", "spring-cache", "actuator", "prometheus", "opentelemetry", "scheduling", "openapi", "lombok", "mapstruct", "testcontainers"]));
    expect(found).not.toContain("kafka");
    expect(found).not.toContain("mysql");
  });
});

describe("Gradle", () => {
  it("Given an Initializr Groovy build, Then string, map-style and plugin coordinates are read", () => {
    const result = detectFile(GROOVY, "build.gradle");
    expect(result.techs.map((tech) => tech.id)).toEqual(expect.arrayContaining(["spring-boot", "rabbitmq", "mongodb", "resilience4j", "lombok", "mapstruct", "mysql", "junit", "mockito", "testcontainers"]));
    expect(result.techs.find((tech) => tech.id === "spring-boot")?.version).toBe("3.4.1");
    expect(result.techs.find((tech) => tech.id === "resilience4j")?.version).toBe("2.2.0");
  });

  it("Given a Kotlin DSL build with a version catalog, Then kotlin(), platform() and libs.* accessors are read", () => {
    const result = detectFile(KOTLIN_DSL, "build.gradle.kts");
    expect(result.techs.map((tech) => tech.id)).toEqual(expect.arrayContaining(["spring-boot", "spring-webflux", "spring-cloud", "kotlin", "redis", "testcontainers"]));
    expect(result.techs.find((tech) => tech.id === "kotlin")?.version).toBe("2.0.21");
    expect(result.techs.find((tech) => tech.id === "redis")?.sources).toEqual(["build.gradle.kts: libs.spring.boot.starter.data.redis"]);
  });

  it("Given the IntelliJ plugin build (no Spring), Then only Kotlin and JUnit", () => {
    expect(ids(real("apps/ide-intellij/build.gradle.kts"), "build.gradle.kts").sort()).toEqual(["junit", "kotlin"]);
  });
});

describe("docker-compose.yml", () => {
  it("Given images with registries, quotes and tags, Then each maps to a technology with its version", () => {
    const result = detectFile(COMPOSE, "docker-compose.yml");
    expect(result.techs.map((tech) => tech.id)).toEqual(["postgresql", "redis", "kafka", "rabbitmq", "docker", "nginx"]);
    expect(result.techs.find((tech) => tech.id === "postgresql")).toMatchObject({ version: "16", sources: ["docker-compose.yml: postgres:16-alpine"] });
    expect(result.techs.find((tech) => tech.id === "redis")?.version).toBe("7.4.1");
  });

  it("Given the VPS compose (own images behind env vars), Then PostgreSQL and Docker, nothing invented", () => {
    expect(ids(real("infra/compose.yml"), "compose.yml").sort()).toEqual(["docker", "postgresql"]);
  });

  it("parses image references", () => {
    expect(parseImage("ghcr.io/org/app:1.2")).toEqual({ name: "org/app", tag: "1.2" });
    expect(parseImage("docker.io/library/nginx:1.27")).toEqual({ name: "nginx", tag: "1.27" });
    expect(parseImage("localhost:5000/team/api@sha256:abc")).toEqual({ name: "team/api", tag: undefined });
  });
});

describe("package.json", () => {
  it("Given the SteelReed web package.json, Then React, Next.js, TypeScript and Node.js", () => {
    const result = detectFile(real("apps/web/package.json"), "package.json");
    expect(result.name).toBe("web");
    expect(result.techs.map((tech) => tech.id).sort()).toEqual(["nextjs", "nodejs", "react", "typescript"]);
    expect(result.techs.find((tech) => tech.id === "nextjs")?.version).toBe("16.4.6");
  });

  it("Given a NestJS API with half-pasted JSON, Then pairs are still read", () => {
    const half = `{ "name": "orders", "dependencies": { "@nestjs/core": "^10.4.0", "kafkajs": "^2.2.4", "ioredis": "^5.4.1", "pg": "^8.13.0"`;
    expect(ids(half, "package.json")).toEqual(expect.arrayContaining(["nestjs", "kafka", "redis", "postgresql", "nodejs"]));
  });
});

describe("README", () => {
  it("Given the MiniWallet README, Then names in prose count and code blocks do not", () => {
    const result = detectFile(real("projects/miniwallet/README.md"), "README.md");
    expect(result.name).toBe("MiniWallet: mã khởi đầu và test nghiệm thu / starter code and acceptance tests");
    expect(result.techs.map((tech) => tech.id)).toEqual(expect.arrayContaining(["postgresql", "redis", "kafka", "testcontainers", "docker", "jwt", "spring-boot"]));
  });

  it("ignores names that only appear inside fenced code", () => {
    expect(ids("# Demo\n\n```bash\ndocker run redis\n```\nA small API.", "README.md")).toEqual([]);
  });
});

describe("mergeResults", () => {
  it("Given pom.xml + docker-compose.yml, Then one row per technology, the first version wins and sources add up", () => {
    const merged = mergeResults([detectFile(SHOPFLOW_POM), detectFile(COMPOSE)]);
    const pg = merged.find((tech) => tech.id === "postgresql");
    expect(pg?.sources).toEqual(["pom.xml: postgresql", "docker-compose.yml: postgres:16-alpine"]);
    expect(pg?.version).toBe("16");
    expect(merged.filter((tech) => tech.id === "redis")).toHaveLength(1);
    expect(merged[0].id).toBe("spring-boot");
  });

  it("catalog ids are unique and match the API's code pattern", () => {
    const all = TECHS.map((tech) => tech.id);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(/^[a-z0-9][a-z0-9.+-]{0,39}$/);
  });
});
