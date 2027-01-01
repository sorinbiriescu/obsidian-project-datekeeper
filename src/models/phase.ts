import {
	TFile,
	CachedMetadata,
	FrontMatterCache,
	FrontmatterLinkCache,
	MetadataCache,
} from 'obsidian';

import dayjs, { Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(customParseFormat);
dayjs.extend(utc);
dayjs.extend(timezone);

dayjs.tz.setDefault('UTC');

import { start_date_frontmatter, end_date_frontmatter } from '../types/phase';
import { updated_frontmatter } from '../types/main';
import { end_to_start_dep, start_to_start_dep } from '../types/shared';

import { ProjectDatekeeperSettings, DEFAULT_SETTINGS } from '../settings';

export class ProjectPhaseSnapshot {
	[key: string]:
		| string
		| boolean
		| string[]
		| Dayjs
		| number
		| null
		| Set<end_to_start_dep>;
	file_path: string;

	is_tag_present: boolean;
	is_valid: boolean;
	issues_list: string[];

	start_date: Dayjs | null;
	start_date_strfmt: string | null;
	fixed_start_date: boolean;
	start_date_lag: number | null;
	end_date: Dayjs | null;
	end_date_strfmt: string | null;
	duration_wd: number | null;
	duration_total: number | null;
	end_to_start: Set<end_to_start_dep> | null;
	start_to_start: Set<start_to_start_dep> | null;
	responsible: string | null;
	is_milestone: boolean;

	constructor(
		file_path: string,
		is_tag_present: boolean,
		is_valid: boolean,
		issues_list: string[],
		start_date: Dayjs | null,
		start_date_strfmt: string | null,
		fixed_start_date: boolean,
		start_date_lag: number | null,
		end_date: Dayjs | null,
		end_date_strfmt: string | null,
		duration_wd: number | null,
		duration_total: number | null,
		end_to_start: Set<end_to_start_dep> | null,
		start_to_start: Set<start_to_start_dep> | null,
		responsible: string | null,
		is_milestone: boolean,
	) {
		this.file_path = file_path;

		this.is_tag_present = is_tag_present;
		this.is_valid = is_valid;
		this.issues_list = issues_list;

		this.start_date = start_date;
		this.start_date_strfmt = start_date_strfmt;
		this.fixed_start_date = fixed_start_date;
		this.start_date_lag = start_date_lag;
		this.end_date = end_date;
		this.end_date_strfmt = end_date_strfmt;
		this.duration_wd = duration_wd;
		this.duration_total = duration_total;
		this.end_to_start = end_to_start;
		this.start_to_start = start_to_start;
		this.responsible = responsible;
		this.is_milestone = is_milestone;
	}
}

export default class ProjectPhaseFactory {
	private metadata_cache: MetadataCache;
	private settings: ProjectDatekeeperSettings;

	constructor(
		metadata_cache: MetadataCache,
		settings: ProjectDatekeeperSettings,
	) {
		this.metadata_cache = metadata_cache;
		this.settings = DEFAULT_SETTINGS;
		if (settings) {
			this.settings = settings;
		}
	}

	generate_project_snapshot(file_path: string): ProjectPhaseSnapshot | null {
		const file_cache = this.metadata_cache.getCache(file_path);

		if (!(
			file_cache &&
			Object.prototype.hasOwnProperty.call(file_cache, 'frontmatter') &&
			file_cache.frontmatter &&
			Object.prototype.hasOwnProperty.call(
				file_cache,
				'frontmatterLinks',
			) &&
			file_cache.frontmatterLinks
		)) {
			console.error(
				'Could not find frontmatter or frontmatterLinks for file: ',
				file_path,
			);
			return null;
		}

		const issues_list = [];
		const frontmatter = file_cache.frontmatter;

		if (frontmatter) {
			const validate_tag = this.validate_tag(
				file_path,
				frontmatter,
				this.settings.validation_tag,
			);

			if (!validate_tag) {
				issues_list.push('tag');
			}

			const start_date_parsing_result: start_date_frontmatter | null =
				this.extract_start_date(frontmatter);
			if (
				!start_date_parsing_result ||
				!start_date_parsing_result.start_date_strfmt ||
				!start_date_parsing_result.start_date
			) {
				issues_list.push(this.settings.start_date_property);
			}

			const fixed_start_date_flag_parsing_result: boolean =
				this.extract_fixed_start_date_flag(frontmatter);

			const is_milestone_parsing_result: boolean =
				this.extract_is_milestone_flag(frontmatter);

			const start_date_lag_result: number | null =
				this.extract_start_date_lag(frontmatter);

			const end_date_parsing_result: end_date_frontmatter | null =
				this.extract_end_date(frontmatter);
			if (
				!end_date_parsing_result ||
				!end_date_parsing_result.end_date_strfmt ||
				!end_date_parsing_result.end_date
			) {
				issues_list.push(this.settings.end_date_property);
			}

			let duration_wd_parsing_result: number | null = null;
			if (is_milestone_parsing_result) {
				duration_wd_parsing_result = 1;
			} else {
				duration_wd_parsing_result = this.extract_duration(frontmatter);
			}
			if (!duration_wd_parsing_result) {
				issues_list.push(this.settings.duration_wd_property);
			}

			let duration_total_parsing_result: number | null = null;
			if (is_milestone_parsing_result) {
				duration_total_parsing_result = 1;
			} else {
				duration_total_parsing_result =
					this.extract_duration(frontmatter);
			}
			if (!duration_total_parsing_result) {
				issues_list.push(this.settings.duration_total_property);
			}

			let responsible_parsing_result = null;
			if (!is_milestone_parsing_result) {
				responsible_parsing_result =
					this.extract_responsible(frontmatter);
			}

			const frontmatter_links = file_cache.frontmatterLinks;

			const end_to_start_path_list = new Set();
			if (frontmatter_links) {
				const end_to_start_parsing_result =
					this.extract_end_to_start_dependencies(
						file_path,
						frontmatter_links,
						this.metadata_cache,
					);
				if (!end_to_start_parsing_result) {
					issues_list.push(this.settings.end_to_start_property);
				} else {
					end_to_start_parsing_result.forEach(
						(entry: end_to_start_dep) =>
							end_to_start_path_list.add(entry),
					);
				}
			}

			const start_to_start_path_list = new Set();
			if (frontmatter_links) {
				const start_to_start_parsing_result =
					this.extract_start_to_start_dependencies(
						file_path,
						frontmatter_links,
						this.metadata_cache,
					);
				if (!start_to_start_parsing_result) {
					issues_list.push(this.settings.start_to_start_property);
				} else {
					start_to_start_parsing_result.forEach((entry) =>
						start_to_start_path_list.add(entry),
					);
				}
			}

			const project_phase_snapshot = new ProjectPhaseSnapshot(
				file_path,
				validate_tag,
				false,
				issues_list,
				start_date_parsing_result?.start_date ?? null,
				start_date_parsing_result?.start_date_strfmt ?? null,
				fixed_start_date_flag_parsing_result,
				start_date_lag_result,
				end_date_parsing_result?.end_date ?? null,
				end_date_parsing_result?.end_date_strfmt ?? null,
				duration_wd_parsing_result,
				duration_total_parsing_result,
				end_to_start_path_list as Set<end_to_start_dep>,
				start_to_start_path_list as Set<start_to_start_dep>,
				responsible_parsing_result,
				is_milestone_parsing_result,
			);
			const validated_project_phase = this.validate_object(
				project_phase_snapshot,
			);

			return validated_project_phase;
		}

		return null;
	}

	generate_static_project_snapshot(
		file_path: string,
		new_dates: updated_frontmatter,
	): ProjectPhaseSnapshot | null {
		const file_cache = this.metadata_cache.getCache(file_path);

		if (!(
			file_cache &&
			Object.prototype.hasOwnProperty.call(file_cache, 'frontmatter') &&
			Object.prototype.hasOwnProperty.call(file_cache, 'frontmatterLinks')
		)) {
			return null;
		}

		const issues_list = [];
		const frontmatter = file_cache.frontmatter;

		if (frontmatter) {
			const validate_tag = this.validate_tag(
				file_path,
				frontmatter,
				this.settings.validation_tag,
			);

			if (!validate_tag) {
				issues_list.push('tag');
			}

			const start_date_parsing_result =
				this.parse_static_start_date(new_dates);
			if (
				!start_date_parsing_result ||
				!start_date_parsing_result.start_date_strfmt ||
				!start_date_parsing_result.start_date
			) {
				issues_list.push(this.settings.start_date_property);
			}
			const fixed_start_date_flag_parsing_result: boolean =
				this.extract_fixed_start_date_flag(frontmatter);

			const is_milestone_parsing_result: boolean =
				this.extract_is_milestone_flag(frontmatter);

			const start_date_lag_result: number | null =
				this.extract_start_date_lag(frontmatter);

			const end_date_parsing_result =
				this.parse_static_end_date(new_dates);
			if (
				!end_date_parsing_result ||
				!end_date_parsing_result.end_date_strfmt ||
				!end_date_parsing_result.end_date
			) {
				issues_list.push(this.settings.end_date_property);
			}

			let duration_wd_parsing_result: number | null = null;
			if (is_milestone_parsing_result) {
				duration_wd_parsing_result = 1;
			} else {
				duration_wd_parsing_result =
					this.parse_static_duration_wd(new_dates);
			}
			if (!duration_wd_parsing_result) {
				issues_list.push(this.settings.duration_wd_property);
			}

			let duration_total_parsing_result: number | null = null;
			if (is_milestone_parsing_result) {
				duration_total_parsing_result = 1;
			} else {
				duration_total_parsing_result =
					this.parse_static_duration_total(new_dates);
			}
			if (!duration_total_parsing_result) {
				issues_list.push(this.settings.duration_total_property);
			}

			let responsible_parsing_result = null;
			if (!is_milestone_parsing_result) {
				responsible_parsing_result =
					this.extract_responsible(frontmatter);
			}

			const frontmatter_links = file_cache.frontmatterLinks;
			const end_to_start_path_list = new Set();
			if (frontmatter_links) {
				const end_to_start_parsing_result =
					this.extract_end_to_start_dependencies(
						file_path,
						frontmatter_links,
						this.metadata_cache,
					);
				if (!end_to_start_parsing_result) {
					issues_list.push(this.settings.end_to_start_property);
				} else {
					end_to_start_parsing_result.forEach((entry) =>
						end_to_start_path_list.add(entry),
					);
				}
			}

			const start_to_start_path_list = new Set();
			if (frontmatter_links) {
				const start_to_start_parsing_result =
					this.extract_start_to_start_dependencies(
						file_path,
						frontmatter_links,
						this.metadata_cache,
					);
				if (!start_to_start_parsing_result) {
					issues_list.push(this.settings.start_to_start_property);
				} else {
					start_to_start_parsing_result.forEach((entry) =>
						start_to_start_path_list.add(entry),
					);
				}
			}

			const project_phase_snapshot = new ProjectPhaseSnapshot(
				file_path,
				validate_tag,
				false,
				issues_list,
				start_date_parsing_result?.start_date ?? null,
				start_date_parsing_result?.start_date_strfmt ?? null,
				fixed_start_date_flag_parsing_result,
				start_date_lag_result,
				end_date_parsing_result?.end_date ?? null,
				end_date_parsing_result?.end_date_strfmt ?? null,
				duration_wd_parsing_result,
				duration_total_parsing_result,
				end_to_start_path_list as Set<end_to_start_dep>,
				start_to_start_path_list as Set<start_to_start_dep>,
				responsible_parsing_result,
				is_milestone_parsing_result,
			);
			const validated_project_phase = this.validate_object(
				project_phase_snapshot,
			);
			return validated_project_phase;
		}
		return null;
	}

	private validate_tag(
		file_path: string,
		frontmatter: FrontMatterCache,
		validation_tag: string,
	): boolean {
		if (!Object.prototype.hasOwnProperty.call(frontmatter, 'tags')) {
			return false;
		}

		const tags: string[] | null = (frontmatter.tags as string[]) || null;
		if (tags && tags.length !== 0) {
			const tag_validation = tags.some((tag) => tag === validation_tag);
			if (tag_validation) {
				return true;
			}
		}
		return false;
	}

	private validate_object(
		project_phase_obj: ProjectPhaseSnapshot,
	): ProjectPhaseSnapshot {
		if (
			project_phase_obj.start_date &&
			project_phase_obj.end_date &&
			project_phase_obj.duration_wd &&
			project_phase_obj.end_to_start
		) {
			project_phase_obj.is_valid = true;
			return project_phase_obj;
		} else {
			return project_phase_obj;
		}
	}

	private extract_start_date(
		frontmatter: FrontMatterCache,
	): start_date_frontmatter | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.start_date_property,
			)
		) {
			return null;
		}

		const extracted_start_date: string | null =
			String(frontmatter[this.settings.start_date_property]) || null;
		if (
			extracted_start_date === null ||
			extracted_start_date === '' ||
			!dayjs(extracted_start_date).isValid()
		) {
			return null;
		} else {
			const start_date_strfmt = extracted_start_date;
			const start_date = dayjs.utc(
				`${extracted_start_date} 00:00`,
				'YYYY-MM-DD HH:mm',
			);
			return { start_date_strfmt, start_date };
		}
	}

	private extract_fixed_start_date_flag(
		frontmatter: FrontMatterCache,
	): boolean {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.is_fixed_start_date_property,
			)
		) {
			return false;
		}

		const extracted_fixed_start_date_flag: boolean =
			(frontmatter[
				this.settings.is_fixed_start_date_property
			] as boolean) || false;
		return extracted_fixed_start_date_flag;
	}

	private extract_is_milestone_flag(frontmatter: FrontMatterCache): boolean {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.is_milestone_property,
			)
		) {
			return false;
		}

		const extracted_is_milestone_flag: boolean =
			(frontmatter[this.settings.is_milestone_property] as boolean) ||
			false;
		return extracted_is_milestone_flag;
	}

	private parse_static_start_date(
		new_dates: updated_frontmatter,
	): start_date_frontmatter | null {
		if (
			!Object.prototype.hasOwnProperty.call(new_dates, 'start_date') ||
			!(new_dates.start_date instanceof dayjs) ||
			!dayjs(new_dates.start_date).isValid()
		) {
			return null;
		}
		const start_date = new_dates.start_date;
		const start_date_strfmt = start_date.format('YYYY-MM-DD');
		return { start_date_strfmt, start_date };
	}

	private extract_start_date_lag(
		frontmatter: FrontMatterCache,
	): number | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.start_date_lag_property,
			)
		) {
			return null;
		}

		const extracted_start_date_lag: number | null =
			Number(frontmatter[this.settings.start_date_lag_property]) || null;

		// Check if it's a valid number and an integer
		if (
			extracted_start_date_lag === null ||
			extracted_start_date_lag <= 0 ||
			!Number.isInteger(extracted_start_date_lag)
		) {
			return null;
		} else {
			return extracted_start_date_lag;
		}
	}

	private extract_end_date(
		frontmatter: FrontMatterCache,
	): end_date_frontmatter | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.end_date_property,
			)
		) {
			return null;
		}

		const extracted_end_date: string | null =
			String(frontmatter[this.settings.end_date_property]) || null;
		if (
			extracted_end_date === null ||
			extracted_end_date === '' ||
			!dayjs(extracted_end_date).isValid()
		) {
			return null;
		} else {
			const end_date_strfmt = extracted_end_date;
			const end_date = dayjs.utc(
				`${extracted_end_date} 00:00`,
				'YYYY-MM-DD HH:mm',
			);
			return { end_date_strfmt, end_date };
		}
	}

	private parse_static_end_date(
		new_dates: updated_frontmatter,
	): end_date_frontmatter | null {
		if (
			!Object.prototype.hasOwnProperty.call(new_dates, 'end_date') ||
			!dayjs(new_dates.end_date).isValid()
		) {
			return null;
		}
		const end_date = new_dates.end_date;
		const end_date_strfmt = end_date.format('YYYY-MM-DD');
		return { end_date_strfmt, end_date };
	}

	private extract_duration(frontmatter: FrontMatterCache): number | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.duration_wd_property,
			)
		) {
			return null;
		}

		const extracted_duration: number | null =
			Number(frontmatter[this.settings.duration_wd_property]) || null;

		// Check if it's a valid number and an integer
		if (
			extracted_duration === null ||
			extracted_duration <= 0 ||
			!Number.isInteger(extracted_duration)
		) {
			return null;
		} else {
			return extracted_duration;
		}
	}

	private parse_static_duration_wd(
		new_dates: updated_frontmatter,
	): number | null {
		if (
			!Object.prototype.hasOwnProperty.call(new_dates, 'duration_wd') ||
			!Number.isInteger(new_dates.duration_wd)
		) {
			return null;
		}
		const duration = new_dates.duration_wd;
		return duration;
	}

	private parse_static_duration_total(
		new_dates: updated_frontmatter,
	): number | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				new_dates,
				'duration_total',
			) ||
			!Number.isInteger(new_dates.duration_total)
		) {
			return null;
		}
		const duration = new_dates.duration_total;
		return duration;
	}

	private extract_end_to_start_dependencies(
		file_path: string,
		frontmatter_links: FrontmatterLinkCache[],
		metadata_cache: MetadataCache,
	): Set<end_to_start_dep> {
		const dependencies_paths: Set<end_to_start_dep> = new Set();
		frontmatter_links.forEach((link: FrontmatterLinkCache) => {
			if (
				!Object.prototype.hasOwnProperty.call(link, 'key') ||
				!Object.prototype.hasOwnProperty.call(link, 'link') ||
				!link.key.startsWith(this.settings.end_to_start_property)
			) {
				return;
			} else {
				const dependency_unresolved_path: string = link.link;
				if (
					!dependency_unresolved_path ||
					typeof dependency_unresolved_path !== 'string'
				) {
					return;
				}
				const dep_file: TFile | null =
					metadata_cache.getFirstLinkpathDest(link.link, file_path);

				if (!dep_file) {
					return;
				}

				const dep_file_cache: CachedMetadata | null =
					metadata_cache.getFileCache(dep_file);
				if (
					dep_file_cache &&
					Object.prototype.hasOwnProperty.call(
						dep_file_cache,
						'frontmatter',
					)
				) {
					const dep_file_frontmatter: FrontMatterCache =
						dep_file_cache.frontmatter as FrontMatterCache;
					const is_tag_valid = this.validate_tag(
						dep_file.path,
						dep_file_frontmatter,
						this.settings.validation_tag,
					);
					dependencies_paths.add({
						dependency_path: dep_file.path,
						has_valid_tag: is_tag_valid,
					});
				}
				return;
			}
		});

		return dependencies_paths;
	}

	private extract_start_to_start_dependencies(
		file_path: string,
		frontmatter_links: FrontmatterLinkCache[],
		metadata_cache: MetadataCache,
	): Set<start_to_start_dep> {
		const dependencies_paths: Set<start_to_start_dep> = new Set();
		frontmatter_links.forEach((link: FrontmatterLinkCache) => {
			if (
				!Object.prototype.hasOwnProperty.call(link, 'key') ||
				!Object.prototype.hasOwnProperty.call(link, 'link') ||
				!link.key.startsWith(this.settings.start_to_start_property)
			) {
				return;
			} else {
				const dependency_unresolved_path: string = link.link;
				if (
					!dependency_unresolved_path ||
					typeof dependency_unresolved_path !== 'string'
				) {
					return;
				}
				const dep_file: TFile | null =
					metadata_cache.getFirstLinkpathDest(link.link, file_path);

				if (!dep_file) {
					return;
				}

				const dep_file_cache: CachedMetadata | null =
					metadata_cache.getFileCache(dep_file);
				if (
					dep_file_cache &&
					Object.prototype.hasOwnProperty.call(
						dep_file_cache,
						'frontmatter',
					)
				) {
					const dep_file_frontmatter: FrontMatterCache =
						dep_file_cache.frontmatter as FrontMatterCache;
					const is_tag_valid = this.validate_tag(
						dep_file.path,
						dep_file_frontmatter,
						this.settings.validation_tag,
					);
					dependencies_paths.add({
						dependency_path: dep_file.path,
						has_valid_tag: is_tag_valid,
					});
				}
				return;
			}
		});

		return dependencies_paths;
	}

	private extract_responsible(frontmatter: FrontMatterCache): string | null {
		if (
			!Object.prototype.hasOwnProperty.call(
				frontmatter,
				this.settings.responsible_property,
			)
		) {
			return null;
		}
		const extracted_responsible: string | null =
			(frontmatter[this.settings.responsible_property] as string) || null;

		if (typeof extracted_responsible !== 'string') {
			return null;
		} else {
			const cleaned_responsible = extracted_responsible.toUpperCase();
			return cleaned_responsible;
		}
	}
}
