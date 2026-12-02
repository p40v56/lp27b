<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Wedding application
- Keep the public landing independent of private wedding records; public HTML and social metadata must never disclose invitation data.
- Store invitation access and group membership in Cloud with RLS; update contacts are not identities and must never grant access.
- Reserve two numbered administrator slots in the protected roles table; administrative policies also require MFA assurance level 2.
- Keep guest copy in a browser-safe locale dictionary, including separate Arabic-script and Latin-script Lebanese variants, for consistent direction handling.
- Use the public /admin portal for sign-in and MFA setup only; fetch management data through authenticated server functions whose role and AAL2 checks precede every private query.
- Generate emailed access codes with hosted Auth and deliver through the connected email provider only after the sender is verified and access-email sending is explicitly enabled; never generate custom OTPs or expose them in responses.
- Record administrative event and setting changes with database audit triggers; clients may only read the audit log.
- Temporary administrator email tests must use an explicitly configured single recipient and the provider's owner-only sender, without marking the official domain verified; this prevents test mode from enabling guest or announcement delivery.
