# Switching on order emails and the courier

Both are built and proven against stand-ins, and both are off in production
until their credentials are set. Orders work without them: they are saved, and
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
| `BOSTA_API_KEY` | Bosta dashboard, Settings, API Integration |
| `BOSTA_WEBHOOK_SECRET` | a long random text you make up |

Then, in Bosta:

1. Add a pickup location. Bosta refuses every order without one (error 1073).
2. Settings, API Integration, Set Up Your Webhook:
   - URL: `https://crewww-api-production.up.railway.app/api/v1/webhooks/bosta`
   - Authorization key name: `Authorization`, value: the same secret as above.

Then place one order on the site, to yourself, and check in this order:

1. The "We've got your order" email arrives.
2. The order appears in the Bosta dashboard with the right city, phone and
   cash amount. If not, Discord's devops channel says why, and the parcel can
   be created by hand.
3. Confirm the order in the admin. The second email arrives.
4. Let Bosta collect and deliver it. The order page moves to "out for
   delivery", then "delivered", each with its email.

To stop either at any time, remove `BOSTA_API_KEY` or set `EMAIL_MODE` to
`console`.
