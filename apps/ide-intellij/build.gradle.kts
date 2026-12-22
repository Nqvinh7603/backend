import org.jetbrains.intellij.platform.gradle.IntelliJPlatformType
import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.kotlin.gradle.dsl.JvmDefaultMode
import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

plugins {
    id("java")
    id("org.jetbrains.kotlin.jvm") version "2.2.21"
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
        // 2024.1 predates the unified IntelliJ IDEA distribution: build against Community.
        intellijIdeaCommunity(providers.gradleProperty("platformVersion"))
        testFramework(TestFrameworkType.Platform)
    }
}

java {
    // IDEs 2024.1–2024.1.x run on JBR 17: bytecode must be Java 17.
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
        // IDE 2024.1 ships Kotlin 1.9: stay within the stdlib API that the oldest supported IDE provides.
        apiVersion.set(KotlinVersion.KOTLIN_1_9)
        languageVersion.set(KotlinVersion.KOTLIN_1_9)
        // Use JVM default methods of platform interfaces directly: no generated bridges that call deprecated or
        // experimental defaults (ToolWindowFactory), which the Plugin Verifier would flag.
        jvmDefault.set(JvmDefaultMode.NO_COMPATIBILITY)
    }
}

intellijPlatform {
    pluginConfiguration {
        changeNotes = """
            <h3>0.2.2</h3>
            <ul>
              <li>Opening a Pro-only exercise without Pro says so and links to the plans, instead of creating an empty Main.java. An empty file left behind gets its starter code once you have Pro; your own code is never overwritten.</li>
              <li>Mở bài chỉ dành cho Pro khi chưa có Pro: báo rõ và dẫn tới các gói, không tạo file Main.java trống. File trống còn sót được điền code mẫu khi bạn có Pro; code của bạn không bao giờ bị ghi đè.</li>
            </ul>
            <h3>0.2.1</h3>
            <ul>
              <li>Supports IntelliJ IDEA 2024.1 and newer; one-click Vietnamese/English switch (VI/EN in the SteelReed toolbar).</li>
              <li>Hỗ trợ IntelliJ IDEA 2024.1 trở lên; chuyển tiếng Việt/English bằng một cú bấm (nút VI/EN trên thanh công cụ SteelReed).</li>
            </ul>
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
        // Every supported line from since-build 241 to the newest release. `recommended()` would download each minor version.
        ides {
            create(IntelliJPlatformType.IntellijIdeaCommunity, "2024.1.7")
            create(IntelliJPlatformType.IntellijIdeaCommunity, "2024.3.7")
            create(IntelliJPlatformType.IntellijIdeaCommunity, "2025.1.6")
            create(IntelliJPlatformType.IntellijIdeaCommunity, "2025.2.6")
            create(IntelliJPlatformType.IntellijIdea, "2025.3.6")
            create(IntelliJPlatformType.IntellijIdea, "2026.3")
        }
    }
}

tasks.test {
    useJUnitPlatform()
}
