# Estoque Consumo Indústria

Variante industrial do sistema de estoque de consumo: além do controle de entrada e saída, tem **módulo de condicionais e retornos** — registra quando um funcionário da indústria retira um item de um setor e controla a devolução, mantendo o vínculo com o registro de origem.

## Funcionalidades

- **Módulo de condicionais/retornos**: retirada de item de um setor com controle da devolução e vínculo com o registro de origem
- Autenticação com senha armazenada em hash **bcrypt** e perfis de acesso com permissões por tela
- Migrações SQL versionadas junto com o código e aplicadas de forma controlada no banco
- Relatórios em PDF gerados no próprio app (jsPDF + autotable)
- Estorno de movimentações com trilha de auditoria
- Instalador Windows (`.exe`) gerado com electron-builder

## Stack

| Camada | Tecnologias |
| --- | --- |
| Desktop | Electron |
| Front-end | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Supabase (banco e autenticação) |
| Relatórios | jsPDF |

## Como rodar

```sh
npm install
npm run dev             # apenas a interface (Vite)
npm run electron:dev    # interface + janela Electron
npm run build           # build web de produção
npm run electron:build  # gera o instalador .exe (Windows)
```


## Credenciais

O repositório não inclui credenciais — **crie as suas**:

1. Crie um projeto em [supabase.com](https://supabase.com)
2. Em **Project Settings → API**, copie a *anon key* e a *Project URL*
3. Preencha o `.env` na raiz do projeto:

   ```env
   VITE_SUPABASE_ANON_KEY=SUA_CHAVE_SUPABASE_AQUI
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   ```

4. Aplique as migrations de `supabase/migrations/` no SQL Editor do Supabase
