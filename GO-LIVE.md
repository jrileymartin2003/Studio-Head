# Go live: sign-in, real leagues and custom studio names

The code is done. What is left is accounts and settings only you can create. About an hour, start to finish.

**What changes when you flip the switch.** With `SUPABASE_URL` set, the shared demo league disappears. Visitors sign in, name their studio, create or join leagues by invite link, and the commissioner starts the draft. The games, Cinema club and profiles keep working without an account. Leave `SUPABASE_URL` unset and everything runs as the demo, as it does today.

## 1. Decide first
- **Name and domain.** You can launch on the free Render address and add a domain later (Render > Settings > Custom Domains), then update the two Supabase URLs in step 2.5. Do not buy a domain until the name is settled. A real sender address for sign-in emails (step 2.4) also needs a domain you own.
- **Hosting.** Render's free plan sleeps after about 15 minutes and takes about a minute to wake, which is rough for a draft night. Starter is about $7/month and stays on. Supabase's free plan pauses a project after a week with no activity; Pro is about $25/month. Check current pricing before you commit.

## 2. Supabase (about 25 minutes)
1. **Create the project** at supabase.com > New project. Pick a region near your players and save the database password.
2. **Run the database setup.** SQL Editor > New query. Paste each file from `supabase/migrations/` in order (`0001` to `0006`) and press Run after each. `0005` creates a profile for every new sign-up and keeps studio names unique within a league.
3. **Email sign-in.** Authentication > Sign In / Providers: Email is on by default. Keep "Confirm email" on.
4. **Custom SMTP. Do not skip this.** Supabase's built-in email only delivers to people on your own Supabase team and is limited to about 2 messages an hour, so until this is set up nobody else can get a sign-in link. Authentication > Emails > SMTP Settings > Enable custom SMTP, with a provider such as Resend or Brevo (both have free tiers). Verify your domain with the provider so emails land in the inbox. After that, raise the limit under Authentication > Rate Limits if you expect a launch spike.
5. **Tell Supabase your site's address.** Authentication > URL Configuration: set Site URL to your live address and add it under Redirect URLs. Add `http://localhost:3000` too if you test on your computer.
6. **Optional: Google sign-in** (avoids email entirely). In Google Cloud Console create an OAuth client (Web). Its redirect URI is `https://<your-project-ref>.supabase.co/auth/v1/callback`. Paste the client ID and secret into Supabase > Sign In / Providers > Google, then set `NEXT_PUBLIC_AUTH_GOOGLE=1` in step 3.
7. **Copy three values** from Project Settings > API: the Project URL, the public key (`anon`, or "publishable" in newer dashboards) and the secret key (`service_role`, or "secret"). The secret key never goes in the browser or the repo.

## 3. Host settings (Render dashboard > your service > Environment)
| Name | Value |
|---|---|
| `SUPABASE_URL` | the Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | the secret key |
| `NEXT_PUBLIC_SUPABASE_URL` | the same Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the public key |
| `NEXT_PUBLIC_AUTH_GOOGLE` | `1` only if you did step 2.6 |
| `CRON_SECRET` | any long random string you make up |
| `TMDB_READ_TOKEN` | already set |

`NEXT_PUBLIC_` values are baked in when the site is built, so after saving, run Manual Deploy > Clear build cache & deploy.

## 4. Scheduled jobs (free, already in the repo)
The jobs import upcoming films every day and lock in weekend scores on Mondays. `.github/workflows/cron.yml` runs them from GitHub.
1. GitHub repo > Settings > Secrets and variables > Actions > add `APP_URL` (your site, no trailing slash) and `CRON_SECRET` (the same string as step 3).
2. Actions tab > Scheduled jobs > Run workflow > `sync-movies`. This fills the film pool for the first time. Check in Supabase > Table Editor > `movies` that rows appeared. A league cannot start its draft until it has films.

## 5. Make yourself the admin
Weekend grosses and review scores are shared by every league, so on a real server only you can enter them.
1. Open the live site and sign in once.
2. Supabase > Authentication > Users: copy your user ID (a long UUID).
3. Set `ADMIN_USER_IDS` on the host to that ID and save (no rebuild needed).

Anyone else, including league commissioners, only sets film projections for their own league.

## 6. Test with one friend
1. You: sign in, Create league, pick a studio name, Copy link from the league page.
2. Friend, on their phone: open the link, sign in, pick a different studio name, Join.
3. You: Start the draft. (Projections can be pasted in the Results desk before the first pick.)
4. Each weekend you enter results in the Results desk of any league you commission, and the Monday job scores them.

## 7. Before you promote it
- **TMDB.** Their free plan is for non-commercial use. Keep it free (no ads, no entry fees, no cash prizes) or ask TMDB about a commercial licence. The attribution line is already in the footer.
- **Privacy policy and terms.** You are now collecting email addresses. Read `/privacy` and `/terms` and check they describe what you actually do.
- **Backups.** The Supabase free plan has no point-in-time restore.
- **Weekly results are manual.** There is no free box-office feed, so someone (you) enters the numbers each week.
- **Known gaps.** Draft updates refresh every few seconds rather than instantly. Notifications are written but not emailed.
- **Who can see a league.** Anyone who has a league's link can view it (read-only). Changing anything requires being in the league.
