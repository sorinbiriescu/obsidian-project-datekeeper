import dayjs, { Dayjs } from 'dayjs';
import { ProjectFrontMatter } from '../types/main';

import { start_to_start_dep, end_to_start_dep } from '../types/shared';

export function is_project_frontmatter(fm: unknown): fm is ProjectFrontMatter {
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

export function deep_set_equality_check(
	a: Set<end_to_start_dep> | Set<start_to_start_dep>,
	b: Set<end_to_start_dep> | Set<start_to_start_dep>,
): boolean {
	if (a.size !== b.size) return false;
	for (const item of a) {
		const found = Array.from(b).find(
			(b_item) =>
				b_item.dependency_path === item.dependency_path &&
				b_item.has_valid_tag === item.has_valid_tag,
		);
		if (!found) return false;
	}
	return true;
}
