# Mr. Boom
A private AI assistant: static web app (main folder) + Supabase (`supabase/`).

## Setup
1. **Supabase:** at supabase.com create a free project.
2. **Tables:** SQL Editor > paste all of `supabase/schema.sql` > Run. Then do the same with `supabase/upgrade.sql`.
3. **Your login:** Authentication > Users > Add user (your email, a strong password, auto-confirm ON).
4. **Block strangers:** Authentication > Sign In / Providers > turn OFF "Allow new users to sign up".
5. **Starting facts:** SQL Editor > paste `PRIVATE_seed.sql` (the separate file, never upload it) > put your email in it > Run once.
6. **AI key:** at aistudio.google.com > Get API key. Do not enable billing, so it stays free.
7. **Secrets:** Supabase > Edge Functions > Secrets. Add `GEMINI_API_KEY` (the key) and `OWNER_EMAIL` (your login email).
8. **Function:** Edge Functions > Deploy a new function > Via editor. Name it `chat`, paste `supabase/functions/chat/index.ts`, Deploy. Then in its settings turn OFF "Verify JWT with legacy secret" (the code checks your login itself). The function reads the publishable key named `default` automatically, so keep that key and add no secret for it.
9. **GitHub:** create a repository (public is needed for free Pages). "Add file > Upload files" and drag in the contents of the `mr-boom` folder.
10. **Publish:** repository Settings > Pages > Deploy from a branch > `main`, folder `/ (root)` > Save. Wait a few minutes and open the link.
11. **Connect:** the app asks for your Project URL and **publishable key only** (starts with `sb_publishable_`), found under Supabase > Settings > API Keys. Do not use the legacy anon key, and never the secret or service_role key. They stay in that browser only.
12. **Install:** Android Chrome: menu > Add to Home screen > Install. Windows Chrome or Edge: install icon in the address bar.

## Upgrading from the first version
1. Supabase > SQL Editor: paste `supabase/upgrade.sql` > Run.
2. Edge Functions > `chat` > code editor: paste the new `index.ts` > Deploy. Keep "Verify JWT with legacy secret" OFF.
3. GitHub main folder: upload `index.html`, `app.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, `README.md`. Commit.
4. Settings > Pages: folder must be `/ (root)`. Delete any old `docs` folder.
5. Wait a few minutes, reload. For the new home screen icon, uninstall the app and install it again.

## Voice and photos
- Pick English or বাংলা, tap the mic, speak, check the text, then Send. Allow microphone access. Your browser may send the audio to its speech service (such as Google).
- Read aloud uses your device's voices. If Bangla is silent, install a Bangla text-to-speech voice in device settings.
- Photos are kept in a private bucket. "Clear chat history" deletes them too.

## Test
Say "I love mango juice". A "Remember this?" card should appear. Tap Save, then check Memory.

## If something fails
The chat shows the error. "Not allowed": `OWNER_EMAIL` differs from your login. "429": free limit reached, wait. "404" from the AI: add a secret `GEMINI_MODEL` with a current model name from AI Studio.
