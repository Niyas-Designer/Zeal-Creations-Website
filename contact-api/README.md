# zeal-contact-api

Standalone Vercel project that receives enquiries from the website contact form
(`/contact-us`) and emails them. The website itself stays on Firebase Hosting;
this API is a separate Vercel project so its secrets, logs and limits are
isolated from `zeal-catalogue` (catalogue AI). Nothing here touches the root
`api/` folder.

Endpoint: `POST /api/contact` — JSON body, protected by Cloudflare Turnstile
(success + action `contact` + hostname), honeypot, minimum fill time, link
limit, server-side validation and per-IP / per-email rate limits. Mail is sent
through the EmailJS REST API with the **private** key; the recipient is fixed
server-side.

## Environment variables (Vercel → Settings → Environment Variables)

Never prefix with `VITE_`. Never commit values.

| Variable | Production | Preview | Notes |
|---|---|---|---|
| `TURNSTILE_SECRET_KEY` | yes | **no** | Production widget secret (hostnames: zealgroups.in, www) |
| `TURNSTILE_SECRET_KEY_DEV` | no | yes | Dev widget secret (hostname: localhost) |
| `EMAILJS_SERVICE_ID` | yes | yes | |
| `EMAILJS_TEMPLATE_ID` | yes | yes | Same template variables as today |
| `EMAILJS_PUBLIC_KEY` | yes | yes | |
| `EMAILJS_PRIVATE_KEY` | yes | yes | EmailJS → Account → Security |
| `CONTACT_RECEIVER_EMAIL` | yes | yes | Use a test inbox for Preview |

Production vs preview is decided by `VERCEL_ENV`. In production only the real
site origins/hostnames are accepted; localhost is accepted only outside
production.

## Create and deploy (run from this folder)

```bash
cd contact-api
npx vercel link        # create NEW project "zeal-contact-api", root dir ./ , do NOT connect Git
npx vercel             # preview deployment
npx vercel --prod      # production deployment
```

Then in the Vercel dashboard for `zeal-contact-api`:
Settings → Deployment Protection → disable *Vercel Authentication* for previews
(the API is public by design and protected by Turnstile). Production
`*.vercel.app` URLs are public under the default setting.

## Website side (Firebase build, set before `npm run build`)

```
VITE_TURNSTILE_SITE_KEY=<production site key>
VITE_CONTACT_API_URL=https://zeal-contact-api.vercel.app/api/contact
# local dev only:
VITE_TURNSTILE_SITE_KEY_DEV=<dev site key>
```
