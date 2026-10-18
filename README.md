# victorlucassantos.github.io

Portfólio pessoal de Victor Lucas Santos. O site é uma planta de loja: cada seção é uma gôndola, e ao clicar nela ou rolar a página o mapa calcula a rota com Dijkstra em grade de 8 direções (diagonal custa √2 e não corta quina), a mesma regra do [Rota de Gôndola](https://github.com/VictorLucasSantos/rota-de-gondola). O botão "Rota completa" acha a melhor ordem para visitar todas as gôndolas até a saída.

HTML, CSS e JavaScript puro, sem build e sem dependências.

| Arquivo | Conteúdo |
| --- | --- |
| `index.html` | Todo o texto do site (sobre, stack, projetos, trajetória, contato) |
| `style.css` | Estilo, tema claro/escuro e layout responsivo |
| `app.js` | Mapa, rota, índice que acompanha a rolagem e troca de tema |
| `favicon.svg` | Ícone |
| `.nojekyll` | Faz o GitHub Pages servir os arquivos como estão |

## Rodar localmente

```bash
python -m http.server 8790
```

Abra http://localhost:8790.

## Editar o conteúdo

O texto fica todo no `index.html`. Para acrescentar um emprego na seção Trajetória, copie um `<li>` da lista `.linha`.

As gôndolas do mapa ficam em `MOVEIS`, no começo do `app.js`: posição (`x`, `y`, `w`, `h` em células), seção da página (`secao`), endereço (`end`) e ponto de coleta (`pick`, uma célula livre em frente ao móvel).

## Publicar no GitHub Pages

O repositório precisa se chamar exatamente `victorlucassantos.github.io` para o site sair na raiz, em https://victorlucassantos.github.io/.

1. Crie o repositório público no GitHub e envie os arquivos:

   ```bash
   gh repo create victorlucassantos.github.io --public --source . --remote origin
   git add .
   git commit -m "Primeira versão do portfólio"
   git push -u origin main
   ```

2. No GitHub, abra **Settings → Pages**, em **Build and deployment** escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
3. Em um ou dois minutos o site está no ar. Cada `git push` na `main` publica de novo.

O card do Rota de Gôndola aponta para o repositório `rota-de-gondola`; ele precisa estar público para o link funcionar.
