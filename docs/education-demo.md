# Virginia school workforce local demo

This demo uses the names Fairfax County Public Schools (FCPS), Loudoun County Public Schools (LCPS), and Prince William County Public Schools (PWCS). It is not affiliated with or endorsed by those districts. Every workforce record, staff group, salary, survey result, comment, and intervention history is synthetic. Staff groups are fictional samples, not district-wide totals or actual schools.

The existing workforce calculations and privacy threshold are retained. The service-task index is a synthetic workload illustration, not a measure of student achievement or teacher effectiveness. Additional-duty hours use the internal `overtime_hours` field. Internal `sites` and `site_id` fields now represent districts. Existing `meridian.db` and ZIP paths are retained for download compatibility; their contents are regenerated education data.

Education plans use `groundtruth-education-plans-v1` browser storage. Previous healthcare plans remain untouched under their original storage key.

Run `scripts/merge_csv_data.py` with Python to rebuild JSON, CSV, SQLite and the downloadable package. Stop the local development server first on Windows to release the database file. Run `scripts/validate_data.py`, `npm test`, and `npm run build` to verify consistency.

Local review: select a district and try “Show turnover for FCPS”, “Show engagement trends for Loudoun County”, or “Recommend an action plan for FCPS Elementary Teachers”.
