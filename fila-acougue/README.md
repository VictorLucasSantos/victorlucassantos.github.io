# Fila do Açougue: como colocar no ar e usar

## 1. Colocar no ar (grátis, uma vez só)

O sistema é um arquivo só: `index.html`. Ele precisa ficar num endereço da internet para o QR code funcionar.

**Opção mais fácil: Netlify Drop**
1. Crie uma conta grátis em https://app.netlify.com (pode entrar com o GitHub).
2. Abra https://app.netlify.com/drop
3. Arraste a pasta `fila-acougue` (com o `index.html` dentro) para a página.
4. Em segundos sai um endereço tipo `https://nome-qualquer.netlify.app`. Em "Site configuration" dá para trocar o nome, por exemplo `fila-acougue-loja.netlify.app`.

**Alternativa: GitHub Pages** (crie um repositório, envie o `index.html` e ative Pages em Settings > Pages).

O banco de dados já está pronto no seu Supabase (projeto mapa-mega-moda, tabelas `fila_`).

## 2. As quatro telas

Endereço publicado: `https://victorlucassantos.github.io/fila-acougue/`

| Tela | Endereço | Onde fica |
| --- | --- | --- |
| Cliente | `https://victorlucassantos.github.io/fila-acougue/#cliente` (é o que o QR abre) | Celular do cliente |
| Atendente | `https://victorlucassantos.github.io/fila-acougue/#atendente` | Tablet ou computador do balcão |
| Telão | `https://victorlucassantos.github.io/fila-acougue/#painel` | TV virada para a feirinha |
| Gestor | `https://victorlucassantos.github.io/fila-acougue/#gestor` | Celular ou computador do gestor |

**PIN inicial: 1234.** Troque na tela do Gestor antes do piloto.

## 3. Primeiro dia do piloto

1. Abra a tela do Gestor e imprima o **cartaz com QR code** (já sai pronto). Cole no balcão e na entrada da feirinha.
2. Cadastre 2 ou 3 ofertas reais da feirinha (apague as de exemplo).
3. Abra o Telão na TV e toque em **"Ativar o som e a voz"** (o navegador só libera som depois de um toque).
4. Abra a tela do Atendente no tablet e entre com o PIN.

## 4. No dia a dia (atendente)

- **Chamar próxima**: chama a próxima senha. Preferencial sempre vem primeiro.
- **Atendida**: terminou o atendimento.
- **Chamar de novo**: repete a chamada no telão e no celular.
- **Não veio**: depois de 2 minutos (o cronômetro fica vermelho), a senha volta 3 posições. Na 2ª vez, sai da fila.
- **Senha de papel**: para quem não tem celular. Imprime com QR code para acompanhar, se quiser.

A numeração recomeça todo dia (N001, P001...).

## 5. Bom saber

- O aviso no celular funciona com a página aberta (pode estar em segundo plano em muitos celulares Android; no iPhone é mais confiável deixar a tela aberta). Por isso o telão fica visível da feirinha.
- Regras (tolerância, quantas posições volta, quando avisar) dão para ajustar na tela do Gestor.
- Métricas ficam na tela do Gestor, com botão para baixar CSV (abre no Excel).
