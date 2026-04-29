# Save Lesson

Tracker de progresso de aulas da Rocketseat para equipes com conta compartilhada.

## Como rodar

### Com Docker (recomendado)

```bash
docker compose up --build -d
```

Acesse: [http://localhost:31337](http://localhost:31337)

O banco de dados fica em `./data/db.sqlite` (persistido no host via volume).

---

### Desenvolvimento local

**Pré-requisitos:** Node.js 20+

**Backend:**
```bash
cd backend
npm install
npm run dev
```

**Frontend** (em outro terminal):
```bash
cd frontend
npm install
npm run dev
```

Frontend estará em `http://localhost:5173` com proxy para o backend em `:31337`.

---

## Configuração inicial

1. Acesse a aba **Configurações**
2. Informe o **email** e **senha** da conta Rocketseat
3. Clique em **Salvar e autenticar** — o backend faz login e salva o token automaticamente

O token é renovado automaticamente a cada reinício da aplicação se estiver expirado.

---

## Adicionando um curso

1. Na tela de **Cursos**, cole qualquer URL de aula da Rocketseat:
   ```
   https://app.rocketseat.com.br/jornada/introducao-a-automacao-com-n8n/sala/primeiros-passos-com-n8n/...
   ```
2. Clique em **Adicionar**
3. O backend busca automaticamente **todos os módulos e aulas** do curso

---

## Marcando aulas como assistidas

- Na tela do curso, clique em qualquer aula para marcar/desmarcar como assistida
- A data e hora são salvas automaticamente
- A barra de progresso atualiza em tempo real

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | Vite + React + TypeScript |
| Backend | Express + TypeScript |
| Banco | SQLite (better-sqlite3) |
| Container | Docker, porta `31337` |

---

## API resumida

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/api/meta` | Retorna configurações (senha mascarada) |
| `POST` | `/api/meta` | Salva email/senha e renova token |
| `GET` | `/api/courses` | Lista cursos com progresso |
| `POST` | `/api/courses` | Cadastra curso por URL |
| `DELETE` | `/api/courses/:id` | Remove curso |
| `GET` | `/api/courses/:id/lessons` | Aulas agrupadas por módulo |
| `PUT` | `/api/lessons/:id/toggle` | Marca/desmarca aula como assistida |
