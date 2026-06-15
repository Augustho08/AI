# Singularity Cosmic — Como rodar localmente

Se ao clicar em **Iniciar Universo** nada acontece, provavelmente você abriu `index.html` diretamente pelo sistema de arquivos (`file://`). O projeto usa módulos ES e carregamentos que exigem um servidor HTTP.

Passos rápidos (escolha um):

- Usando Python 3 (recomendado, simples):
```powershell
cd C:\Users\Usuario\Desktop\pas
python -m http.server 8000
```
- Usando Node (npx http-server):
```powershell
cd C:\Users\Usuario\Desktop\pas
npx http-server -c-1 -p 8000
```
- Usando `serve`:
```powershell
cd C:\Users\Usuario\Desktop\pas
npx serve -s . -l 8000
```

Abra no navegador:

http://localhost:8000

Observações para mobile:

- Para acessar do celular, ligue o PC e o celular na mesma rede Wi‑Fi e abra:

http://<IP-do-PC>:8000 (ex.: http://192.168.1.42:8000)

- No Android o Chrome normalmente funciona; no iPhone use Safari (certifique-se que a versão do iOS suporta WebGL2).

Depuração rápida se nada carregar:

1. Abra as Ferramentas de Desenvolvedor (F12) e vá até "Console".
2. Se houver erro relacionado a `Module` ou CORS, confirme que abriu via `http://` e não `file://`.
3. Procure erros que mencionam `WebGL` ou `webgl2`; algumas GPUs antigas não suportam WebGL2.
4. Se módulos CDN falharem, verifique conexão de rede ou abra o console para mensagens específicas.

Se quiser, eu posso:

- Gerar um `package.json` com script `start` para rodar `http-server` automaticamente.
- Rodar um servidor local aqui no terminal (posso executar `python -m http.server` para você testar). Para isso, confirme e eu inicio.

Cole aqui o erro do Console (se houver) e te guio passo a passo.

---

Executar como app Desktop (Electron)

1. Instale dependências:

```powershell
cd C:\Users\Usuario\Desktop\pas
npm install
```

2. Rode o app (desenvolvimento):

```powershell
npm run start
```

Observações:
- O `start` abre a janela do Electron carregando `index.html` localmente, evitando problemas de CORS e módulos.
- Se quiser rodar um servidor simples e abrir no navegador, use os comandos `python -m http.server 8000` ou `npx serve` descritos acima.

Mobile (wrap em WebView)

- Para transformar em app mobile nativo, use o `Capacitor` ou `Cordova` para empacotar o conteúdo web em uma `WebView` (posso gerar o esqueleto se desejar).

Se quiser, posso prosseguir e gerar um projeto `Capacitor` básico ou um `apk` de demonstração. Informe qual plataforma prefere (Android/iOS) e eu preparo os passos.