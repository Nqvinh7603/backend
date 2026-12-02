import org.jetbrains.intellij.platform.gradle.IntelliJPlatformType
import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.kotlin.gradle.dsl.JvmDefaultMode
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

plugins {
    id("java")
    id("org.jetbrains.kotlin.jvm") version "2.4.21"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform {
        defaultRepositories()
    }
}

dependencies {
    // Statement markdown → HTML for the Statement tab. Small, no transitive dependencies.
    implementation("org.commonmark:commonmark:0.24.0")
    implementation("org.commonmark:commonmark-ext-gfm-tables:0.24.0")
    implementation("com.google.code.gson:gson:2.13.1")

    testImplementation("org.junit.jupiter:junit-jupiter:5.13.4")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    testImplementation("junit:junit:4.13.2")

    intellijPlatform {
        intellijIdea(providers.gradleProperty("platformVersion"))
        testFramework(TestFrameworkType.Platform)
    }
}

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_21)
        // IDE 2025.3 ships Kotlin 2.2: stay within the API of the stdlib that the IDE provides.
        apiVersion.set(KotlinVersion.KOTLIN_2_2)
        languageVersion.set(KotlinVersion.KOTLIN_2_2)
        // Use JVM default methods of platform interfaces directly: no generated bridges that call deprecated or
        // experimental defaults (ToolWindowFactory), which the Plugin Verifier would flag.
        jvmDefault.set(JvmDefaultMode.NO_COMPATIBILITY)
    }
}

intellijPlatform {
    pluginConfiguration {
        changeNotes = """
            <h3>0.2.0</h3>
            <ul>
              <li>Run examples on your own JDK (21+): instant results, no queue. Submit is still graded on the SteelReed server.</li>
              <li>Pro exercises can be run locally by every member; submitting them needs Pro.</li>
              <li>Settings &gt; Tools &gt; SteelReed: choose where Run examples runs and which JDK to use.</li>
              <li>Chạy ví dụ ngay trên JDK của bạn (21+), không phải chờ hàng đợi. Nộp bài vẫn chấm trên server.</li>
            </ul>
            <h3>0.1.0</h3>
            <ul><li>First release: exercises, statements, run and submit, results in the IDE.</li></ul>
        """.trimIndent()
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            untilBuild = provider { null }
        }
    }
    publishing {
        token = providers.environmentVariable("PUBLISH_TOKEN")
    }
    pluginVerification {
        // Oldest supported (since-build) and newest release. `recommended()` would download every major version.
        ides {
            create(IntelliJPlatformType.IntellijIdea, providers.gradleProperty("platformVersion"))
            create(IntelliJPlatformType.IntellijIdea, "2026.3")
        }
    }
}

tasks.test {
    useJUnitPlatform()
}
