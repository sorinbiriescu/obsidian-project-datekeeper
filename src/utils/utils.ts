import {
	ProjectFrontMatter,
} from '../types/main';

export function isProjectFrontMatter(fm: unknown): fm is ProjectFrontMatter {
	return typeof fm === 'object' && fm !== null;
}

export function parse_cal_string_to_cal_json(cal_content: string): JSON | null {
	try {
		const cal_json: unknown = JSON.parse(cal_content);
		if (cal_json && typeof cal_json === 'object') {
			return cal_json as JSON;
		} else {
			return null;
		}
	} catch {
		return null;
	}
}
