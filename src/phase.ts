import dayjs, { Dayjs } from 'dayjs';
import { FrontMatterCache } from 'obsidian';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

export default class ProjectPhase {
	[key: string]: string | number | Dayjs | string[] | undefined;
	file_path: string;
	start_date: Dayjs = dayjs('1900-01-01');
	start_date_strfmt: string = '1900-01-01';
	end_date: Dayjs = dayjs('1900-01-01');
	end_date_strfmt: string = '1900-01-01';
	duration_wd: number = 0;
	end_to_start: string[] = [];

	constructor(file_path: string, file_frontmatter: FrontMatterCache) {
		this.file_path = file_path;
		this.setStartDateStrfmt('1900-01-01')
		this.setEndDateStrfmt('1900-01-01')


		if (file_frontmatter && Object.keys(file_frontmatter).length === 0) {
			throw new Error(`Project phase has no frontmatter: ${file_path}`);
		}

		if (Object.prototype.hasOwnProperty.call(file_frontmatter, 'start_date')) {
			const extracted_start_date: string | null =
				String(
					(file_frontmatter as { start_date?: unknown }).start_date,
				) || null;
			if (
				extracted_start_date === null ||
				extracted_start_date === '' ||
				!dayjs(extracted_start_date).isValid()
			) {
				throw new Error(
					`Validation failed on start date for file: ${file_path}`,
				);
			} else {
				this.setStartDateStrfmt(extracted_start_date);
			}
		}

		if (Object.prototype.hasOwnProperty.call(file_frontmatter, 'end_date')) {
			const extracted_end_date: string | null =
				String((file_frontmatter as { end_date?: unknown }).end_date) ||
				null;
			if (
				extracted_end_date === null ||
				extracted_end_date === '' ||
				!dayjs(extracted_end_date).isValid()
			) {
				throw new Error(
					`Validation failed on end date for file: ${file_path}`,
				);
			} else {
				this.setEndDateStrfmt(extracted_end_date);
			}
		}

		if (Object.prototype.hasOwnProperty.call(file_frontmatter, 'duration_wd')) {
			const extracted_duration: number | null =
				Number(
					(file_frontmatter as { duration_wd?: unknown }).duration_wd,
				) || null;

			if (!extracted_duration || extracted_duration <= 0) {
				throw new Error(
					`Validation failed for duration for file: ${file_path}`,
				);
			} else {
				this.duration_wd = extracted_duration;
			}
		}

		if (Object.prototype.hasOwnProperty.call(file_frontmatter, 'end_to_start')) {
			const extracted_end_to_start: string[] | null =
				(file_frontmatter as { end_to_start?: string[] })
					.end_to_start || null;

			if (extracted_end_to_start) {
				if (!Array.isArray(extracted_end_to_start)) {
					throw new Error(
						`Validation failed on end_to_start property type for file: ${file_path}`,
					);
				}

				for (const dep of extracted_end_to_start) {
					if (!(typeof dep === 'string')) {
						throw new Error(
							`Validation failed on end_to_start entry, not a string, for file: ${file_path}`,
						);
					}

					if (!/^\[\[.*\]\]$/.test(dep)) {
						throw new Error(
							`Validation failed on end_to_start_entry on link format, not in wiki format, for file: ${file_path}`,
						);
					}
				}

				this.end_to_start = extracted_end_to_start;
			}
		}
	}

	setStartDate(date: Dayjs) {
		this.start_date = date;
		this.start_date_strfmt = date.format('YYYY-MM-DD');
	}

	setStartDateStrfmt(dateStr: string) {
		this.start_date_strfmt = dateStr;
		this.start_date = dayjs(dateStr, 'YYYY-MM-DD');
	}

	setEndDate(date: Dayjs) {
		this.end_date = date;
		this.end_date_strfmt = date.format('YYYY-MM-DD');
	}

	setEndDateStrfmt(dateStr: string) {
		this.end_date_strfmt = dateStr;
		this.end_date = dayjs(dateStr, 'YYYY-MM-DD');
	}
}
