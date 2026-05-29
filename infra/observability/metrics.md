# Observability Metrics

## API SLOs

- `api_request_latency_ms` (p95 < 500 ms)
- `api_error_rate` (< 2%)

## Payment Reliability

- `payment_initiated_total`
- `payment_success_total`
- `payment_failed_total`
- `payment_success_rate`
- `payment_webhook_lag_seconds` (target < 5 seconds to UI update path)

## Notification Delivery

- `reminder_jobs_scheduled_total`
- `reminder_jobs_sent_total`
- `reminder_jobs_failed_total`

## Compliance

- `aml_flags_pending_total`
- `kyc_pending_total`
- `consent_capture_total`

## Suggested dashboards

- **Payday live board:** success rate, webhook lag, queue depth.
- **Ops board:** API latency/error, Redis/Postgres health.
- **Compliance board:** AML flags by status and aging.
