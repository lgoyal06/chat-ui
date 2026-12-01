# chat-ui

Claude-style chat screen (Angular 21) that talks to the Spring Boot backend in `../chat-client`.

## Run
1. Start the backend (`chat-client`) on http://localhost:8080
2. In this folder:
   ```
   npm install
   npm start
   ```
3. Browser opens http://localhost:4200

## How it calls the backend
`GET /api/chat/ask?userPrompt=<text>` → plain-text reply (rendered as Markdown).
`proxy.conf.json` forwards `/api/*` from :4200 to :8080, so no CORS config is needed in Spring.
