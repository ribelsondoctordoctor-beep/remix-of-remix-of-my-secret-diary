# Instruções para o Manus AI

Copiar o texto abaixo para o Manus, trocando `URL_DO_REPOSITORIO` pelo endereço do repositório no GitHub.

```text
Clona o repositório URL_DO_REPOSITORIO e gera as aplicações instaláveis do My Secret Diary. Não alteres o código da app, não mudes o identificador com.mysecretdiary.app nem o nome "My Secret Diary", e não faças force push.

Requisitos: Node 22+, Bun, JDK 21 e Android SDK (platform e build-tools pedidos em android/variables.gradle).

1. Preparação e testes
   bun install
   bun run test        (todos os testes têm de passar; se falharem, pára e relata)

2. APK Android
   bun run android:sync
   cd android && chmod +x gradlew && ./gradlew assembleDebug
   Resultado: android/app/build/outputs/apk/debug/app-debug.apk (APK de teste).
   Para o APK final assinado: cria uma chave com keytool FORA do repositório, entrega-me o ficheiro .jks e as palavras-passe, e corre:
   ./gradlew assembleRelease -Pandroid.injected.signing.store.file=CAMINHO.jks -Pandroid.injected.signing.store.password=... -Pandroid.injected.signing.key.alias=... -Pandroid.injected.signing.key.password=...
   Nunca guardes a chave nem as palavras-passe no repositório.

3. App para computador
   node scripts/build-desktop.mjs win32 x64
   node scripts/build-desktop.mjs linux x64
   (Mac só num Mac: node scripts/build-desktop.mjs darwin arm64)
   Resultado: pastas em desktop-release/. Comprime cada pasta num ZIP.
   Opcional: cria um instalador Windows (.exe) a partir da pasta MySecretDiary-win32-x64, sem alterar o seu conteúdo.

4. Entrega
   Dá-me para descarregar: o APK, os ZIP de computador e, se criada, a chave de assinatura. Diz que comandos correram e o que não foi possível testar. Não uses contas reais nem dados privados nos testes.

Alternativa sem compilar: no GitHub, separador Actions → "Build Android and desktop apps" → Run workflow, e descarrega os ficheiros em Artifacts.
```

## Compilar só pelo GitHub

Cada envio para o ramo `main` gera o APK de teste e as apps de computador em Actions → Artifacts. O APK assinado só é gerado depois de adicionar em Settings → Secrets and variables → Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

## Limites

As apps não são assinadas por uma editora: o Windows mostra "editor desconhecido" (Mais informações → Executar mesmo assim). Os dados da app de computador ficam separados dos do navegador. Entrar online e abrir cada diário uma vez antes de usar offline; ver `docs/android-offline.md`.
