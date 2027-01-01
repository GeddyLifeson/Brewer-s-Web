# Accounts

Optional. Decks always work without one. They run on a free Supabase project.

- `schema.sql`: the one table, its rules (everybody reaches only their own rows) and account deletion.
- Sign-in by Google, Discord or email appears in the app by itself once it is switched on in the project.
  Email also needs `MAIL` in `app/src/account.ts` set to true, after an email service is connected.
- Allowed return addresses: the site's address and `lotusweft://signed-in` (the Windows program).

## Emails

Each email shows a code to type, because a link opens the browser instead of the installed app.
Use this text in all three templates (Confirm signup, Reset password, Change email address):

Subject: `{{ .Token }} is your Lotusweft code`

```html
<p>Your Lotusweft code is:</p>
<p style="font-size:28px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
<p>Type it in the app. If you did not ask for this, you can ignore this email.</p>
```
