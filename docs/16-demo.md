# 16. Client demo

Status: DRAFT. For showing CD Care to a client who has not bought it
yet. Synthetic data only: no real applicant may use the demo.

## 1. Demo switch: uploads marked clean

Reviewers can open a file only after a clean malware scan. The real
scanner (ClamAV, D-12) costs money to host, so it stays off until the
client buys. For the demo:

| Variable | Demo value | Default |
|---|---|---|
| `DEMO_MARK_UPLOADS_CLEAN` | `true` | `false` |
| `DEMO_ALLOW_IN_PRODUCTION` | `true` (Vercel runs as production) | `false` |

- With the switch on and `CLAMD_HOST` unset, every completed upload is
  recorded as `clean` through the normal `scan_record_result()` path.
  The file is not looked at. The type, size and hash checks still run.
- A real clamd always wins: if `CLAMD_HOST` is set, the switch does
  nothing.
- In production the switch needs the second flag. Without it the
  switch is ignored: uploads stay pending and hidden from reviewers
  (the safe default) and the server log warns once per scan.
- Any value other than `true` or `false` is a config error (`Missing
  or invalid env: DEMO_MARK_UPLOADS_CLEAN`).
- The audit trail shows these files as scanned clean. It does not say
  the demo switch did it. Fine for synthetic data, and one more reason
  the switch must be off before real data.

**Launch gate (D-11):** both variables unset or `false`, and clamd
live, before any real applicant data.

## 2. Put it online for free (steps for the owner)

Only the owner creates accounts and deploys. Nothing here has been
created yet.

### Supabase (free project)

1. supabase.com, New project. Region: Singapore (closest to the
   Philippines). Save the database password in a password manager.
2. On your computer, in `CDCare-main/CDCare-main/frontend`:

   ```sh
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --include-seed
   ```

   This applies every migration and loads the synthetic seed. (The
   seed header says never to run it on a shared project; a demo
   project holding only synthetic data is the one exception.)
3. The seed gives every account the password `password123`. On a
   public URL anyone could sign in as Ops admin, so change it right
   away in SQL Editor (pick your own password, 10+ characters with
   upper, lower and a digit):

   ```sql
   update auth.users
   set encrypted_password =
     extensions.crypt('<new password>', extensions.gen_salt('bf'))
   where email like '%@example.test';
   ```

4. Authentication settings:
   - URL Configuration: Site URL = your Vercel URL; Redirect URLs add
     `https://<your-app>.vercel.app/**`.
   - Email: turn off "Confirm email" for the demo project only (see
     catches below). Leave it on for any real project.
   - Passwords: minimum length 10, require lower, upper and digits
     (matches `supabase/config.toml`).
5. Project Settings, API: copy the Project URL, the anon key and the
   service role key for Vercel. The service role key is a secret.

### Vercel (Hobby)

1. vercel.com, Add New Project, import `zleww/CD-Care`.
2. Root Directory: `CDCare-main/CDCare-main/frontend`. Framework:
   Next.js (detected).
3. Environment variables:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key (mark Sensitive) |
   | `DEMO_MARK_UPLOADS_CLEAN` | `true` |
   | `DEMO_ALLOW_IN_PRODUCTION` | `true` |

   Leave `CLAMD_HOST` and `SCAN_JOB_SECRET` unset.
4. Deploy, then put the final URL into the Supabase Site URL and
   Redirect URLs (step 4 above).

### Keeping strangers out

The demo URL is public, sign-up has no email check, and uploads skip
the malware scan. Someone who finds the link could sign up and upload
a real ID, which would be sensitive personal information under
RA 10173 collected under DRAFT notices. So:

- Share the URL only with the people in the meeting.
- Between demos, turn sign-ups off in Supabase (Authentication, Sign
  In / Providers, "Allow new users to sign up"). Turn it on just
  before the live sign-up and off again after.
- After each demo, check Authentication, Users for accounts you did
  not create. Delete them and their files.
- When the pitch is over, pause or delete the Supabase project.

### Catches

- **Free Supabase projects pause after 7 days without activity.**
  Open the demo the day before the meeting; a paused project is
  restored from the dashboard in a few minutes.
- **Built-in email is for testing only.** It is heavily rate limited
  and only delivers to members of your Supabase organisation. That is
  why "Confirm email" is off for the demo, and why password reset
  emails will not reach other addresses. A real launch needs a custom
  SMTP sender.
- **Vercel Hobby is for personal, non-commercial use.** A sales demo
  is arguably commercial. If that matters, Vercel Pro is US$20 a month.
- The 5-wrong-tries sign-in lock is shared through the database, so
  it holds on Vercel. The other sign-in and sign-up limits are kept in
  memory per server instance (OD-18, OD-19), so they are loose there.
  Fine for a demo.
- The privacy notice and Terms are DRAFT and show a DRAFT banner.

## 3. Demo script (about 10 minutes)

Use two browser windows: a normal one for the worker and a private one
for Ops. Have a small synthetic PDF and a JPG ready (no real IDs).

Accounts (password: the one you set in step 3):

| Account | Use |
|---|---|
| new worker you sign up live, e.g. `maria.demo@example.test` | worker side |
| `admin@example.test` | Ops admin: queues, assign, admin area |
| `reviewer.assigned@example.test` | Ops reviewer: review decisions |
| `worker.a@example.test` | backup worker whose case is already in review |

### Worker: sign up, consent, upload

1. Landing page, then sign up as a nurse. If the app asks you to sign
   in, sign in with the new account.
2. Consent screen: show the DRAFT privacy notice link, tick, accept.
3. Profile setup: fill name, birth date, sex as on passport, phone.
4. Documents: pick Germany, upload the passport/ID, submit intake.
   The file shows "Checking" briefly, then uploaded.

### Ops: intake

5. Ops window: sign in at `/dashboard/ops/login` as
   `admin@example.test`. The new case is in the intake queue.
6. Open it, Assign reviewer: Reviewer One. Sign out.
7. Sign in as `reviewer.assigned@example.test`, open the case, Start
   review. Open the passport file (works because of the demo switch).
   Approve.

### Worker: credentials

8. Worker window: the dashboard shows intake approved. Upload the
   remaining required documents and submit credentials.

### Ops: credentials review

9. Admin assigns the credentials stage to Reviewer One; Reviewer One
   starts the review.
10. Verify every item except one. On that one, write a reason for the
    worker ("Upload the full page") and an internal note, then
    Resubmit.

### Worker: sees the result

11. Worker dashboard shows the item sent back with the reason. Point
    out the internal note is not shown. Replace that file and
    resubmit.
12. Optional: reviewer verifies the replacement; worker sees verified.

Talking points: every rule is checked on the server; reviewers only
see cases assigned to them; files open through 60-second links; every
decision is audited; legal text is DRAFT until an adviser signs off.

If something goes wrong live, switch to `worker.a@example.test`, whose
case is already in review.
