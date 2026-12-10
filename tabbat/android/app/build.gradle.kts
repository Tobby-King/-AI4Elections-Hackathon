import com.android.build.api.variant.HasDeviceTests
import com.android.build.api.variant.HasUnitTest
import java.util.Properties

/**
 * The registry operator's PUBLIC key for this build, from pinning.properties or -Ptabbat.operatorKey=...
 * Set it with scripts/pin-operator-key.mts. Empty means not pinned. Never put a private key here.
 */
val operatorKey: String = (findProperty("tabbat.operatorKey") as String?
    ?: Properties().apply { rootProject.file("pinning.properties").takeIf { it.exists() }?.reader()?.use { load(it) } }
        .getProperty("tabbat.operatorKey", "")).trim()
require(operatorKey.isEmpty() || Regex("^[A-Za-z0-9_-]{43}$").matches(operatorKey)) {
    "tabbat.operatorKey must be a 43-character base64url Ed25519 public key, or empty."
}

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    namespace = "com.tenxbrains.tabbat"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.tenxbrains.tabbat"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "OPERATOR_KEY", "\"$operatorKey\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Demo builds are signed with the debug key so they install anywhere. Use your own key for a store.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures { compose = true; buildConfig = true }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

/** Copies files shared with the iPhone app, so there is one copy of each. */
abstract class CopyShared : DefaultTask() {
    @get:InputFiles abstract val sources: ConfigurableFileCollection
    @get:OutputDirectory abstract val out: DirectoryProperty
    @TaskAction fun run() {
        val dir = out.get().asFile
        dir.deleteRecursively(); dir.mkdirs()
        sources.forEach { it.copyTo(File(dir, it.name)) }
    }
}

// phone-rules.js is built from src/lib/normalize.ts by ios/tools/build-rules.sh.
val phoneRules = tasks.register<CopyShared>("phoneRules") { sources.from("../../ios/Shared/phone-rules.js") }
// The public registry of a freshly seeded demo server. It holds no private keys.
val testRegistry = tasks.register<CopyShared>("testRegistry") { sources.from("../../ios/TabbatTests/registry.json") }
// Notice status cases, also checked against the server by tests/status-cases.test.ts.
val statusCases = tasks.register<CopyShared>("statusCases") { sources.from("../../ios/TabbatTests/status-cases.json") }

androidComponents {
    onVariants { v ->
        v.sources.assets?.addGeneratedSourceDirectory(phoneRules, CopyShared::out)
        (v as? HasDeviceTests)?.deviceTests?.values?.forEach { t ->
            t.sources.assets?.addGeneratedSourceDirectory(testRegistry, CopyShared::out)
        }
        (v as? HasUnitTest)?.unitTest?.sources?.resources?.addGeneratedSourceDirectory(statusCases, CopyShared::out)
    }
}

dependencies {
    val bom = platform("androidx.compose:compose-bom:2026.12.00")
    implementation(bom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core:1.7.8")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-splashscreen:1.2.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.11.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    // Runs phone-rules.js in an isolated V8 sandbox (Android has no built-in JavaScriptCore).
    implementation("androidx.javascriptengine:javascriptengine:1.1.1")
    implementation("androidx.concurrent:concurrent-futures-ktx:1.3.0")
    // Ed25519 signature checks.
    implementation("org.bouncycastle:bcprov-jdk18on:1.79")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation(bom)
    androidTestImplementation("androidx.test.ext:junit:1.3.0")
    androidTestImplementation("androidx.test:runner:1.7.0")
    androidTestImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
}
