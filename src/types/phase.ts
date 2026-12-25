import { Dayjs } from 'dayjs';

export interface start_date_frontmatter {
	start_date_strfmt: string;
	start_date: Dayjs;
}

export interface end_date_frontmatter {
	end_date_strfmt: string;
	end_date: Dayjs;
}
