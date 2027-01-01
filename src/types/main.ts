import { Dayjs } from 'dayjs';

export interface audit_result {
	change_entity: string;
	current_value: string;
	updated_value: string;
}

export interface ProjectFrontMatter {
	start_date: string | undefined;
	end_date: string | undefined;
	duration_wd: number | undefined;
	duration_total?: number | undefined;
}

export interface updated_frontmatter {
	start_date: Dayjs;
	end_date: Dayjs;
	duration_wd: number;
	duration_total: number;
}

export interface nonworking_dates_parsed_entry {
	date: Dayjs;
	description: string | null;
	person: string | null;
}

export interface nonworking_dates_csv_entry {
	date: string;
	description: string | null;
	person: string | null;
}
