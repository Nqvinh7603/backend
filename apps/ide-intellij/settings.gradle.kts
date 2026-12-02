rootProject.name = "steelreed-intellij"

pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

// IntelliJ 2025.3 targets Java 21: Gradle downloads a JDK 21 toolchain when the machine has none.
plugins {
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}
