import dayjs, { Dayjs } from 'dayjs';

import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);

dayjs.tz.setDefault('UTC');

import { ProjectPhaseSnapshot } from '../models/phase';
import {
	updated_frontmatter,
	nonworking_dates_parsed_entry,
} from '../types/main';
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
	snapshot: ProjectPhaseSnapshot,
	upstream_dep_start_dates: Set<Dayjs> | null,
	upstream_dep_end_dates: Set<Dayjs> | null,
	nonworkin_dates: nonworking_dates_parsed_entry[],
	personal_calendar_dates: Map<string, nonworking_dates_parsed_entry[]>,
	working_days: number[],
	update_limit: number,
): updated_frontmatter | null {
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

	const nonworking_days_set = new Set<string>();
	for (const d of nonworkin_dates) {
		if (d?.date) {
			nonworking_days_set.add(d.date.format('YYYY-MM-DD'));
		}
	}

	const responsible_nonworking_days = responsible_key
		? personal_calendar_dates.get(responsible_key)
		: undefined;
	if (responsible_nonworking_days) {
		for (const d of responsible_nonworking_days)
			nonworking_days_set.add(d.date.format('YYYY-MM-DD'));
	}

	dayjs.setHolidays(Array.from(nonworking_days_set));

	const duration_wd = Number(snapshot.duration_wd);
	const start_date_lag = Number(snapshot.start_date_lag);
	const update_date_limit = get_update_date_limit(update_limit);
	let start_date: Dayjs | null = snapshot.start_date;

	if (!start_date) {
		return null;
	}

	const fixed_start = snapshot.fixed_start_date;
	if (!fixed_start) {
		if (upstream_dep_end_dates && upstream_dep_end_dates.size > 0) {
			const max_dep_end_date: Dayjs | null = dayjs.max(
				Array.from(upstream_dep_end_dates),
			);

			if (max_dep_end_date && dayjs(max_dep_end_date).isValid()) {
				if (
					update_limit > 0 &&
					update_date_limit &&
					max_dep_end_date > update_date_limit
				) {
					start_date = max_dep_end_date;
				}
				if (update_limit === 0) {
					start_date = max_dep_end_date;
				}
			}
		}

		if (upstream_dep_start_dates && upstream_dep_start_dates.size > 0) {
			const min_dep_start_date: Dayjs | null = dayjs.max(
				Array.from(upstream_dep_start_dates),
			);

			if (min_dep_start_date && dayjs(min_dep_start_date).isValid()) {
				if (start_date < min_dep_start_date) {
					if (
						update_limit > 0 &&
						update_date_limit &&
						min_dep_start_date > update_date_limit
					) {
						start_date = min_dep_start_date;
					}
					if (update_limit === 0) {
						start_date = min_dep_start_date;
					}
				}
			}
		}

		if (start_date_lag && !Number.isNaN(start_date_lag)) {
			start_date = start_date.businessDaysAdd(start_date_lag);
		}
	}

	if (
		!start_date.isValid() ||
		!Number.isInteger(duration_wd) ||
		duration_wd <= 0
	) {
		throw new Error('Invalid start_date or duration_wd');
	}

	if (!fixed_start) {
		while (!start_date.isBusinessDay()) {
			start_date = start_date.nextBusinessDay();
		}
	}

	let end_date = snapshot.end_date as Dayjs;
	const candidate_end_date = start_date.businessDaysAdd(duration_wd);
	if (
		update_limit > 0 &&
		update_date_limit &&
		candidate_end_date > update_date_limit
	) {
		end_date = candidate_end_date;
	}
	if (update_limit === 0) {
		end_date = candidate_end_date;
	}

	const duration_total = end_date.diff(start_date, 'days');
	return { start_date, duration_wd, duration_total, end_date };
}

/**
 * Splits a date string into an array of Dayjs objects.
 *
 * Handles two formats:
 * - Single date: "YYYY-MM-DD" gives [Dayjs]
 * - Date range: "YYYY-MM-DD -> YYYY-MM-DD" gives [Dayjs, Dayjs, ..., Dayjs]
 *
 * Returns null for invalid formats or dates.
 */
export function split_date_range(
	date_string: string,
	calendar_file_date_format: string,
): Array<Dayjs> | null {
	const parts: Array<string> = date_string
		.split(/\s*[-→]+\s*/)
		.map((d) => d.trim());

	if (parts.length === 1) {
		const cal_date = dayjs.utc(
			`${parts[0]} 00:00`,
			`${calendar_file_date_format} HH:mm`,
		);
		if (cal_date.isValid()) {
			return [cal_date];
		}
	}

	if (parts.length === 2) {
		const cal_date_range_start: Dayjs = dayjs.utc(
			`${parts[0]} 00:00`,
			`${calendar_file_date_format} HH:mm`,
		);
		const cal_date_range_end: Dayjs = dayjs.utc(
			`${parts[1]} 00:00`,
			`${calendar_file_date_format} HH:mm`,
		);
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

// needed to have it separate for mock testing
export function get_update_date_limit(update_limit: number): Dayjs | null {
	const date_limit = dayjs().subtract(update_limit, 'days');
	if (dayjs(date_limit).isValid()) {
		return date_limit;
	} else {
		console.error('Could not calculate the update date limit');
		return null;
	}
}
