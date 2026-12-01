"""Payment integration boundary.

CREWWW currently uses **cash on delivery**: no card is charged online, no real
payment provider is connected, and `PAYMENT_MODE`/`payment_mode` accepts only
``"mock"``. A vestigial ``MockPaymentProvider`` used to live here; it was never
called and always reported success, which was misleading. Payments are recorded
directly as cash-on-delivery rows in ``app.api.commerce`` and reconciled via
the admin "mark collected" endpoint.

To add an online provider later, define a ``PaymentProvider`` protocol with
``authorize`` / ``capture`` / ``refund`` / ``webhook`` methods, select it from
``payment_mode``, and make webhook handling idempotent. Until then, nothing in
this module should claim a real payment occurred.
"""
