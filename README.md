# Mr. Boom
A private AI assistant: static web app (`docs/`) + Supabase (`supabase/`).

## Setup
1. **Supabase:** at supabase.com create a free project.
2. **Tables:** SQL Editor > paste all of `supabase/schema.sql` > Run.
3. **Your login:** Authentication > Users > Add user (your email, a strong password, auto-confirm ON).
4. **Block strangers:** Authentication > Sign In / Providers > turn OFF "Allow new users to sign up".
5. **Starting facts:** SQL Editor > paste `PRIVATE_seed.sql` (the separate file, never upload it) > put your email in it > Run once.
6. **AI key:** at aistudio.google.com > Get API key. Do not enable billing, so it stays free.
7. **Secrets:** Supabase > Edge Functions > Secrets. Add `GEMINI_API_KEY` (the key) and `OWNER_EMAIL` (your login email).
8. **Function:** Edge Functions > Deploy a new function > Via editor. Name it `chat`, paste `supabase/functions/chat/index.ts`, Deploy. Then in its settings turn OFF "Verify JWT with legacy secret" (the code checks your login itself). The function reads the publishable key named `default` automatically, so keep that key and add no secret for it.
9. **GitHub:** create a repository (public is needed for free Pages). "Add file > Upload files" and drag in the contents of the `mr-boom` folder.
10. **Publish:** repository Settings > Pages > Deploy from a branch > `main`, folder `/docs` > Save. Wait a few minutes and open the link.
11. **Connect:** the app asks for your Project URL and **publishable key only** (starts with `sb_publishable_`), found under Supabase > Settings > API Keys. Do not use the legacy anon key, and never the secret or service_role key. They stay in that browser only.
12. **Install:** Android Chrome: menu > Add to Home screen > Install. Windows Chrome or Edge: install icon in the address bar.

## Updating an existing setup
- Edge Functions > `chat` > open the code editor, paste the new `index.ts`, deploy, and check Verify JWT is still off.
- On GitHub, upload the new `index.html` and `app.js` into `docs/` (and `README.md` and `index.ts` to their places), then commit.
- If you connected with an anon key: log out, tap "Change project" and enter the publishable key.
- Wait a few minutes, then reload the app.

## Test
Say "I love mango juice". A "Remember this?" card should appear. Tap Save, then check Memory.

## If something fails
The chat shows the error. "Not allowed": `OWNER_EMAIL` differs from your login. "429": free limit reached, wait. "404" from the AI: add a secret `GEMINI_MODEL` with a current model name from AI Studio.
