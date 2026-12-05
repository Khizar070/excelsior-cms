# Sync design

1. **Initial load**: last-action search from the contract start date in monthly windows, follow `more`, GET each booking at ~4 req/s, upsert. Then arrivals/departures/tailormade from today as a cross-check.
2. **Hourly**: lock, search last-action from `last_successful_sync_at - 2h`, follow `more`, GET each booking whose `lastactiondate` is newer than ours, compare `raw_hash`, write a `booking_versions` row when changed, upsert booking and journeys, release lock, record the run.
3. **Daily reconciliation**: arrivals and departures for the next 72 hours, to catch anything missed.
4. Pending statuses (PCON/PAMM/PCAN) go to the operator queue. Acknowledgement is a deliberate operator action, not automatic.
5. Cancellation (PCAN) of a booking with an allocation: warn the operator, deallocate on HolidayTaxis after ACAN.
6. Alert by email if a run fails, or if no successful run in 3 hours, or if a pending booking travels within 24 hours.
