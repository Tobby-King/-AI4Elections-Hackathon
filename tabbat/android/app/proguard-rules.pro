# kotlinx.serialization keeps its generated serializers through its own rules.
# BouncyCastle: only the lightweight Ed25519 classes are used, which R8 traces directly.
-dontwarn org.bouncycastle.**
-dontwarn javax.naming.**
