# Switching on emails, alerts, backups, photos and the courier

All of it is built and tested against stand-ins, and all of it is off in
production until its credentials are set. Orders work without them: they are saved, and
you handle them by hand in the admin.

## What is proven

`backend/tests/test_order_journey.py` runs one order over real connections:
checkout, the email leaving through an encrypted, logged-in mail session, the
parcel reaching a courier that enforces Bosta's documented rules, Bosta's
updates coming back, the customer's order page saying delivered, and all four
emails in the inbox. CI runs it on every push.

Checked against [Bosta's public docs](https://docs.bosta.co) on 16 December
2026: the endpoint, fields, city names, state codes and webhook body.

## What only you can prove

One real order, with your accounts. Set these on the API service in Railway
(Variables), never in a file or a chat:

| Variable | Value |
| --- | --- |
| `EMAIL_MODE` | `smtp` |
| `SMTP_USERNAME` | the shop's Gmail address |
| `SMTP_PASSWORD` | a Google app password, not the account password |
| `OWNER_ALERT_EMAIL` | where "New order" emails go; leave out to use the shop's own address |
| `DISCORD_BUSINESS_WEBHOOK_URL` | optional: orders in a Discord channel |
| `DISCORD_DEVOPS_WEBHOOK_URL` | optional: failures in a Discord channel |
| `BOSTA_API_KEY` | Bosta dashboard, Settings, API Integration |
| `BOSTA_WEBHOOK_SECRET` | a long random text you make up |

Then, in Bosta:

1. Add a pickup location. Bosta refuses every order without one (error 1073).
2. Settings, API Integration, Set Up Your Webhook:
   - URL: `https://crewww-api-production.up.railway.app/api/v1/webhooks/bosta`
   - Authorization key name: `Authorization`, value: the same secret as above.

Then place one order on the site, to yourself, and check in this order:

1. The "We've got your order" email arrives, and "New order" reaches you.
   The link in the first one opens the order on any phone or computer.
2. The order appears in the Bosta dashboard with the right city, phone and
   cash amount. If not, Discord's devops channel says why, and the parcel can
   be created by hand.
3. Confirm the order in the admin. The second email arrives.
4. Let Bosta collect and deliver it. The order page moves to "out for
   delivery", then "delivered", each with its email.

To stop either at any time, remove `BOSTA_API_KEY` or set `EMAIL_MODE` to
`console`.

## Emails that fail

Every email is saved before it is sent. If the mail server is down it is tried
again after 1, 5 and 15 minutes, then 1, 3, 6 and 12 hours. After that it is
marked failed, Discord's devops channel is told, and the console's System page
counts it. Emails written while `EMAIL_MODE` is `console` are not sent later.

Order links in emails carry a code made from `JWT_SECRET`. Changing that
secret stops old links working; customers can still use Find my order.

## Nightly database backups

1. In Cloudflare: R2, create a **private** bucket, `crewww-backups`. R2 is free
   up to 10 GB but asks for a payment card.
2. R2, Manage API tokens: create one with **Object Read & Write** on that
   bucket only.
3. In GitHub: Settings, Secrets and variables, Actions. Add `DATABASE_URL`
   (Neon's direct URL), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and `BACKUP_PASSPHRASE`: a long random
   text that you also keep somewhere else, because the copies hold customers'
   names, phones and addresses and can't be opened without it.
4. Actions, Database backup, Run workflow. Green means a copy was restored
   into a throwaway database and then saved.

To use a copy, download it from the bucket, then restore it into a **new**
Neon branch or database, never over the live one:

```bash
gpg --decrypt --output copy.dump crewww-<date>.dump.gpg
pg_restore --dbname="<new database URL>" --no-owner --no-privileges --clean --if-exists --exit-on-error copy.dump
```

Check it, then point `DATABASE_URL` and `DATABASE_URL_UNPOOLED` at it in
Railway.

## Product photos

Photos added in the console are saved on the server's disk, and every deploy
wipes it. Before adding any, create a second private bucket
(`crewww-photos`) with its own token, and set on the API service in Railway:
`STORAGE_ENDPOINT` (`https://<account id>.r2.cloudflarestorage.com`),
`STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`. The
API won't start with only some of them. The five hoodies' photos are part of
the site itself and are not affected.

## Daily clean-up

The API counts once a day what is past its keep-by date (old visits, abandoned
guest carts, sent emails and so on) and writes the numbers to its log, without
deleting anything. When the numbers look right, set `MAINTENANCE_SCHEDULE` to
`on`. Orders, payments and stock changes are never deleted.
