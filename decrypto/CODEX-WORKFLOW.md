# Build and test with Codex

Open this folder as a Codex project and describe the change you want. New chats can use the root [AGENTS.md](AGENTS.md) for project rules and validation commands.

## Use the chat for a change

For a routine change, paste and adapt this prompt:

> Change [behavior]. It should pass [examples or acceptance criteria]. Reproduce the current behavior, make the change, then run the relevant tests and report the actual results. If it affects the screen, open the local preview and show me a screenshot.

When you want to choose the approach first:

> Investigate [feature or bug]. Generate 3–5 acceptance cases, including a multiplayer edge case. Show the intended behavior, affected files, and test plan. Pause there so I can review before you edit.

For independent review on a larger change:

> While you implement [change], use a subagent to review the acceptance cases for privacy and reconnect edge cases. Have it report findings without editing files. Use its findings in the final verification.

For Decrypto, useful acceptance cases name the role, phase, action, and what each seat should see. For example, after the host starts a four-player game, each team sees its own four words and the opposing team's words are absent from its WebSocket state.

## Run the checks

From the project folder on Windows:

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
```

For the local multiplayer smoke test, start Wrangler in one terminal and leave it running:

```powershell
npm.cmd run dev -- --ip 127.0.0.1 --port 8787
```

Once Wrangler says it's ready, run this in a second terminal or ask Codex to run it:

```powershell
npm.cmd run test:smoke
```

The smoke test exercises static assets, password rejection, four real WebSocket seats, readiness and game start, private word visibility, and guest reconnect on the local Worker. Use the browser at `http://127.0.0.1:8787` to check visual layout and interactions. Use independent profiles or devices for separate seats. The full browser playthrough is in [DEPLOYMENT.md](DEPLOYMENT.md#6-smoke-test-before-inviting-a-full-group).

## Reuse on another project

1. Put an `AGENTS.md` at the project root with a short source map, important behavior, and the install, test, and preview commands.
2. Give the project one quick test command and a repeatable smoke test for its main flow. Reuse the prompts above with the new project's acceptance cases.
3. Use a built-in subagent for bounded parallel work such as independent QA. For a specialist you use repeatedly, define a project agent in `.codex/agents/` or a personal agent in `~/.codex/agents/`. [OpenAI Docs on subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)
4. When the same instructions recur across projects, put that procedure in a personal skill. Use a plugin when you need a packaged workflow or a connection to an external service. [OpenAI Docs on plugins](https://developers.openai.com/plugins/quickstart)

## Optional pstack setup

This folder uses native Codex instructions and local commands. If you want pstack's packaged playbooks, the third-party Codex port documents these CLI commands:

```powershell
codex plugin marketplace add michael-denyer/pstack-claude
codex plugin add pstack@pstack-claude
```

In a new chat, type `$` and choose `poteto-mode` from the skill picker. Give it the feature goal and acceptance cases. Keep the project's verification commands in `AGENTS.md` so they are available in either workflow. [pstack port and Codex installation instructions](https://github.com/michael-denyer/pstack-claude#install)
