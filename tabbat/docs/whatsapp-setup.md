# WhatsApp setup

Tabbat uses Meta's **official WhatsApp Business Cloud API**. Unofficial "WhatsApp Web" automation libraries break WhatsApp's terms and get numbers banned, so Tabbat does not use them.

## What is already built
- Webhook at `/api/whatsapp`: the GET handshake (`hub.verify_token`) and POST messages, with `X-Hub-Signature-256` checked against your app secret.
- Text, captions on images/videos/documents, and button replies are checked. Voice notes and bare images get a polite "send as text" reply.
- Replies quote the voter's message, use WhatsApp formatting, and stay inside the 24-hour customer-service window, so no templates are needed.
- Commands: `hi` / `menu` (welcome), a check code (`TB-K4Z3`), `STATUS TQ-4M9X`.
- Messages over 24 hours old are ignored. Repeats are ignored until the app restarts.
- Privacy: the sender's number is used to reply and is not written to Tabbat's data files. Message text can be stored after partial redaction.
- Not tested with a real WhatsApp account. Leave it unset for the public demo.

## Steps
1. **Meta app.** At developers.facebook.com create an app of type *Business* and add the **WhatsApp** product. You get a free test number at once and can message up to 5 verified recipient numbers: enough for the demo.
2. **Your own line.** Under WhatsApp → API Setup → *Add phone number*. Important: a number registered on the Cloud API cannot normally keep running in the regular WhatsApp or WhatsApp Business app at the same time. Use a fresh SIM, or remove the number from the app first. If the line is already on the WhatsApp Business app, check whether Meta's current onboarding offers "coexistence" for it before migrating. Going beyond test recipients needs Meta business verification, which can take days; start early.
3. **Permanent token.** In Meta Business Settings create a *System user*, give it the app and the WhatsApp account, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. The temporary token from API Setup expires in 24 hours.
4. **Settings.** Put these in `.env.local` (never commit them):
   ```
   WHATSAPP_TOKEN=<system user token>
   WHATSAPP_PHONE_NUMBER_ID=<from API Setup>
   WHATSAPP_VERIFY_TOKEN=<any long random string you choose>
   WHATSAPP_APP_SECRET=<App settings → Basic → App secret>
   ```
5. **Public URL.** Meta must reach your server over HTTPS. Deploy (e.g. the Azure credits) or, for testing, run a tunnel such as `cloudflared tunnel --url http://localhost:3000`.
6. **Webhook.** WhatsApp → Configuration → Webhook: callback `https://<your-host>/api/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`. Then subscribe to the **messages** field.
7. **Check.** `GET /api/channels` should show `"whatsapp": { "ready": true }`. Send "hi" to the number.

If Meta changes the Graph API version, set `WHATSAPP_GRAPH_VERSION`.
