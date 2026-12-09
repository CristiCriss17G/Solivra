Only use subagents if the user explicitly requests them.

## Project Configuration

- **Language**: TypeScript
- **Package Manager**: bun
- **Add-ons**: tailwindcss, playwright, enhanced-img, devtools, sveltekit-adapter, drizzle, better-auth, paraglide, ai-tools, experimental

---

## Code and workflow preferences

- Prefer named function declarations for reusable or nontrivial logic. Use short inline callbacks when they are clearer. Keep ternaries to one level and use named helpers or control flow for nested decisions.
- Use Drizzle query builders for production reads and writes. Keep database-specific expressions narrow and typed. Reserve whole SQL statements and direct D1 calls for test fixtures and verification.
- Compose installed shadcn-svelte primitives before creating controls. Use SvelteKit `use:enhance` for page-action forms that support progressive enhancement. Better Auth client calls can manage their own UI state.
- Use top-level `waitUntil` from `cloudflare:workers` for authorized background work. Keep auth and external credentials server-side and exclude secrets, tokens and sensitive query parameters from logs.
- Keep HTTP handlers, page actions and MCP tools thin. Resolve the caller from the session or verified bearer token, then call the same server-side service. Put record-level access checks, validation and mutations in that service. Test the service directly and cover the transport's authorization boundary.
- Generate or apply migrations only when requested. Use the existing schema, generation scripts and Bun lockfile. Fix applicable Oxlint findings with the project's `oxlint --fix`, then run lint and targeted checks.
- Use GitNexus for relationships and impact when the checkout is indexed, Serena for focused symbol work, and targeted searches to corroborate missing graph edges. Keep this guidance outside generated index blocks.

You are able to use the Svelte MCP server, where you have access to comprehensive Svelte 5 and SvelteKit documentation. Here's how to use the available tools effectively:

## Available Svelte MCP Tools:

### 1. list-sections

Use this FIRST to discover all available documentation sections. Returns a structured list with titles, use_cases, and paths.
When asked about Svelte or SvelteKit topics, ALWAYS use this tool at the start of the chat to find relevant sections.

### 2. get-documentation

Retrieves full documentation content for specific sections. Accepts single or multiple sections.
After calling the list-sections tool, you MUST analyze the returned documentation sections (especially the use_cases field) and then use the get-documentation tool to fetch ALL documentation sections that are relevant for the user's task.

### 3. svelte-autofixer

Analyzes Svelte code and returns issues and suggestions.
You MUST use this tool whenever writing Svelte code before sending it to the user. Keep calling it until no issues or suggestions are returned.

### 4. playground-link

Generates a Svelte Playground link with the provided code.
After completing the code, ask the user if they want a playground link. Only call this tool after user confirmation and NEVER if code was written to files in their project.
