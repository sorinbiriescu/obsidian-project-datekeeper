import dayjs, { Dayjs } from 'dayjs';

import { ProjectPhase } from '../models/phase';
import { updated_frontmatter } from '../types/main';

/**
 * Calculates new start and end dates based on frontmatter and upstream dependencies.
 *
 * Takes the frontmatter containing task metadata and an array of upstream dependency
 * end dates. Uses business day calculations while considering working days, holidays,
 * and personal calendars (including responsible person absences).
 *
 * If upstream dependencies exist, uses the latest one as the start date.
 * Otherwise uses the frontmatter's start_date. Adjusts to next business day if
 * start date falls on a non-working day.
 *
 * @param frontmatter - Front matter cache containing task metadata
 * @param upstream_dep_end_dates - Array of upstream dependency end dates
 * @returns Object containing calculated dates:
 *   - start_date: The calculated start date (Dayjs)
 *   - duration_wd: Duration in working days (number)
 *   - duration_total: Total duration in calendar days (number)
 *   - end_date: The calculated end date (Dayjs)
 */
export function calculate_new_dates(
	snapshot: ProjectPhase,
	upstream_dep_start_dates: Set<Dayjs> | null,
	upstream_dep_end_dates: Set<Dayjs> | null,
	holiday_dates: Set<Dayjs>,
	personal_calendar_dates: Map<string, Set<Dayjs>>,
	working_days: number[],
): updated_frontmatter | null {
	console.debug('CALC NEW DATES - Received frontmatter: ', snapshot);
	console.debug(
		'CALC NEW DATES - Received start date deps: ',
		upstream_dep_start_dates,
	);
	console.debug(
		'CALC NEW DATES - Received end date deps: ',
		upstream_dep_end_dates,
	);
	console.debug(
		'CALC NEW DATES - Loaded general calendar dates: ',
		holiday_dates,
	);
	console.debug(
		'CALC NEW DATES - Loaded personal calendar dates: ',
		personal_calendar_dates,
	);

	if (
		!snapshot ||
		!snapshot.is_valid ||
		!Object.prototype.hasOwnProperty.call(snapshot, 'start_date') ||
		!Object.prototype.hasOwnProperty.call(snapshot, 'duration_wd')
	) {
		return null;
	}
	dayjs.setWorkingWeekdays(working_days);

	let responsible_key: string | null = null;

	if (
		snapshot &&
		Object.prototype.hasOwnProperty.call(snapshot, 'responsible') &&
		typeof snapshot.responsible === 'string'
	) {
		const responsible: string = snapshot.responsible;
		responsible_key =
			responsible
				.replace(/^\[\[|\]\]$/g, '')
				.split('|')[0]
				?.trim()
				.toUpperCase() || null;
	}

	const nonworking = new Set<string>();
	for (const d of holiday_dates) {
		nonworking.add(d.format('YYYY-MM-DD'));
	}

	const absences = responsible_key
		? personal_calendar_dates.get(responsible_key)
		: undefined;
	if (absences) {
		for (const d of absences) nonworking.add(d.format('YYYY-MM-DD'));
	}

	dayjs.setHolidays(Array.from(nonworking));

	console.debug('CALC NEW DATES - Loaded holidays: ', dayjs.getHolidays());

	const duration_wd = Number(snapshot.duration_wd);
	let start_date: Dayjs | null = snapshot.start_date;

	if (!start_date) {
		return null;
	}

	if (upstream_dep_end_dates && upstream_dep_end_dates.size > 0) {
		const max_dep_end_date: Dayjs | null = dayjs.max(
			Array.from(upstream_dep_end_dates),
		);

		if (max_dep_end_date && dayjs(max_dep_end_date).isValid()) {
			start_date = dayjs.max(max_dep_end_date);
		}
	}

	if (upstream_dep_start_dates && upstream_dep_start_dates.size > 0) {
		const min_dep_start_date: Dayjs | null = dayjs.max(
			Array.from(upstream_dep_start_dates),
		);

		if (min_dep_start_date && dayjs(min_dep_start_date).isValid()) {
			if (start_date < min_dep_start_date) {
				start_date = min_dep_start_date;
			}
		}
	}

	if (
		!start_date.isValid() ||
		!Number.isInteger(duration_wd) ||
		duration_wd <= 0
	) {
		throw new Error('Invalid start_date or duration_wd');
	}

	while (!start_date.isBusinessDay()) {
		start_date = start_date.nextBusinessDay();
	}

	const end_date = start_date.businessDaysAdd(duration_wd);
	const duration_total = end_date.diff(start_date, 'days');

	console.debug('CALC NEW DATES - Calculated new dates: ', {
		start_date,
		duration_wd,
		duration_total,
		end_date,
	});
	return { start_date, duration_wd, duration_total, end_date };
}

/**
 * Splits a date string into an array of Dayjs objects.
 *
 * Handles two formats:
 * - Single date: "YYYY-MM-DD" → [Dayjs]
 * - Date range: "YYYY-MM-DD to YYYY-MM-DD" → [Dayjs, Dayjs, ..., Dayjs]
 *
 * Returns null for invalid formats or dates.
 */
export function split_date_range(date_string: string): Array<Dayjs> | null {
	const parts: Array<string> = date_string
		.split(/\s+to\s+/)
		.map((d) => d.trim());

	if (parts.length === 1) {
		const cal_date: Dayjs = dayjs(parts[0], 'YYYY-MM-DD', true);
		if (cal_date.isValid()) {
			return [cal_date];
		}
	}

	if (parts.length === 2) {
		const cal_date_range_start: Dayjs = dayjs(parts[0], 'YYYY-MM-DD', true);
		const cal_date_range_end: Dayjs = dayjs(parts[1], 'YYYY-MM-DD', true);
		if (cal_date_range_start.isValid() && cal_date_range_end.isValid()) {
			const dates_range = [];
			let date_pos = cal_date_range_start;
			dates_range.push(cal_date_range_start);
			while (date_pos < cal_date_range_end) {
				const next_date = date_pos.add(1, 'days');
				date_pos = next_date;
				dates_range.push(next_date);
			}
			return dates_range;
		}
	}

	return null;
}
