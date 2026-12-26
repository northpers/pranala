# Pranala standalone

Pranala is a small full-screen standalone app with its own Express server. It does not load the nPanel shell or register an nPanel menu. The current package includes chat through an OpenAI-compatible provider, local conversation state, Markdown workspace file reads, and workspace path validation. Additional provider, plugin, MCP, image, and Praconect integrations from nPanel are not part of this first standalone package.

## Requirements

- Node.js 18.18 or newer
- An OpenAI-compatible provider URL and API key

## Run

```sh
cd packages/pranala
cp .env.example .env
npm install
npm start
```

Open `http://127.0.0.1:4173`. Set `PRANALA_PROVIDER_BASE`, `PRANALA_API_KEY`, and `PRANALA_MODEL` in `.env` before sending chat messages. `PRANALA_API_BASE` is the API route prefix; the browser adapter uses it for every API call. Its default is `/api/admin/npanel/pranala` and it can be changed, for example, to `/api/pranala`.

`PRANALA_WORKSPACE_ROOT` selects the workspace used by `/prd-file` and `/agent-path`; when omitted, it resolves from `process.cwd()`. `PRANALA_ALLOWED_WORKSPACES` accepts a path-delimited allowlist and defaults to that workspace root. `/prd-file` only returns Markdown files and rejects traversal and symlinks that resolve outside the workspace.

The server binds to `127.0.0.1` by default. Binding `HOST` to a non-loopback interface requires a `PRANALA_API_TOKEN`; send it as a Bearer token or `X-Pranala-Token` header. Put the server behind HTTPS and a trusted access layer for remote use. Do not commit `.env` or provider credentials.

Conversation state is stored in `data/state.json` by default and can be moved with `PRANALA_STATE_FILE`. The package version is `1.10.0`; the original Pranala identity version shown in the app and API is `1.10 · 25B`. Model names in the UI retain the `Pranala` prefix.

## API routes

Routes below are mounted under `PRANALA_API_BASE`:

- `GET /config` returns configured model and Pranala version.
- `POST /chat` accepts `{ "messages": [{"role":"user|assistant","content":"..."}] }` and returns provider choices.
- `GET /state`, `PUT /state`, and `DELETE /state?scope=chats|all` read, save, or clear local state.
- `GET /prd-file?path=...` reads a Markdown file inside the configured workspace.
- `POST /agent-path` validates `{ "folder": "..." }` against the workspace allowlist.

## License

MIT. See [LICENSE](LICENSE).
