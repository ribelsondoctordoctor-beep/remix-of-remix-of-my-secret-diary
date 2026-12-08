# Instalação no Android e computador

## Preparação entregue

Leitores Word DOCX, Excel XLSX, PowerPoint PPTX e tipos de letra locais. Instalação web no PC com manifesto e cache gerada. Offline só na app publicada, depois de uma primeira visita online; não no editor Lovable. Capacitor Android usa ficheiros locais, não um site remoto. iPhone e instalador EXE não fazem parte desta preparação: no PC a entrega é web instalável, não nativa.

## Limites importantes

Entrar online e abrir cada diário antes de usá-lo offline. Apenas anexos descarregados ficam disponíveis; Word antigo DOC precisa de aplicação externa. Novas entradas ficam na fila por conta, mas editar/apagar conteúdo existente exige internet, assim como criar contas, recuperar palavras-passe, convidar e sincronizar. O PIN bloqueia a interface, não cifra todos os ficheiros locais. A revogação de acesso ou eliminação da conta só é conhecida quando a ligação regressa.

## Compilar Android (Manus ou computador)

Usar Node 22 ou superior, Bun, Android Studio/SDK e o JDK exigido pela versão Capacitor instalada.

```sh
bun install
bun run android:sync
bunx cap open android
```

No Android Studio: executar num aparelho e depois gerar APK assinado. Guardar a chave de assinatura fora do repositório: sem ela não poderá atualizar a mesma app. APK de debug serve apenas para testes. O identificador inicial é `com.mysecretdiary.app`; mudá-lo antes da primeira distribuição se necessário.

Testar microfone, importação/exportação de anexos, armazenamento, encerramento/reabertura em modo de voo e sincronização após voltar à rede num Android real. Nenhum APK foi compilado ou certificado neste ambiente.

## Computador

Publicar, visitar online no Chrome/Edge e escolher Instalar aplicação. Abrir os diários e esperar pelos indicadores de anexos disponíveis offline antes de desligar a rede. A instalação em janela própria não equivale a um EXE; empacotamento de computador é outra etapa.

## Marcas e privacidade

O pacote local não inclui o editor nem uma marca de água acrescentada pelo empacotamento. Licenças das bibliotecas permanecem nos ficheiros. O selo do site publicado é configuração separada. Nunca entregar contas reais, dados privados ou chaves de assinatura ao serviço de compilação.