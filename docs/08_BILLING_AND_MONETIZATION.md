# 08 — Billing and Monetization

## Business model

Account-level recurring subscription with monthly and annual billing. The same account entitlement governs access across that account's agents. Agent memory and settings remain isolated.

## Initial commercial proposal (validate before publishing)

One paid plan: **Family Plus**

- Monthly: INR ₹499 / month (proposed launch price)
- Annual: INR ₹4,999 / year (proposed launch price; equivalent to about 2 months free versus 12 monthly payments)
- Store-localized prices may differ by country and taxes.
- Prices are configuration and store-product data, not hardcoded UI constants.

This is a pricing hypothesis, not a guaranteed profitable price. Do not publish until real AI, voice, storage, bandwidth, tax, store-fee, support and refund costs have been modelled. Test pricing with a small cohort.

## Suggested included allowances for initial cost modelling

These are proposed caps to model, not promises until cost tests confirm them:

- Up to 3 active agents per account.
- Up to 5 GB private storage per account.
- Up to 300 text AI turns per billing month.
- Up to 60 minutes of premium cloud voice processing per billing month.
- File size, video duration, concurrent processing and upload limits configurable by plan.
- Device-native speech features may have separate capability and privacy limitations.

Do not advertise unlimited AI, unlimited storage or unlimited voice. Display usage and reset dates. Define fair-use and abuse handling.

## Product identifiers

Use stable identifiers such as:

- `family_plus_monthly`
- `family_plus_annual`

Map store product IDs to a server-side entitlement `family_plus`. The entitlement is the source of authorization for paid features.

## RevenueCat and Android

For Play-distributed Android digital subscriptions, use Google Play Billing unless the app qualifies for and implements a documented exception or regional alternative billing program. RevenueCat can coordinate products, purchase state and entitlements; it does not remove Play policy obligations.

Use a real Expo development build to test native purchases. Expo Go is not a production purchase test environment.

## Subscription lifecycle

States: inactive, trialing (only if deliberately offered), active, grace_period, billing_retry, canceled_pending_expiry, expired, revoked, refunded, paused where supported.

Rules:

- Verify purchase and entitlement server-side.
- Process signed webhooks idempotently.
- Never grant paid entitlements from a client-only boolean.
- Restore purchases.
- Cancellation normally preserves access through the paid-through date.
- Expiry/revocation updates entitlement and applies documented grace/retention rules.
- Do not delete user memories merely because a subscription expires.
- Downgrade must not silently delete agents or files. Block new usage/creation above limits and offer clear export/upgrade options.
- Show renewal amount, billing interval, automatic renewal and cancellation instructions before purchase.
- Provide a clear subscription-management path in account settings.
- Refund and chargeback events must reconcile entitlements.

## Account vs agent separation

Subscription belongs to user account. Agents do not each hold separate payment methods or billing profiles. Plan limits may cap how many agents the account can create or actively use.

## Future plans

Do not build multiple complex tiers until usage data exists. Later introduce higher agent/storage/voice allowances if gross margin and user demand support them.

## Unit economics before launch

Track:

- AI input/output tokens per account
- voice minutes and provider cost
- storage GB-month
- egress/bandwidth
- image/video processing cost
- queue/compute cost
- RevenueCat/store fees and taxes
- refunds and support
  Calculate gross margin by cohort and enforce account-level cost ceilings.
