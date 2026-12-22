import dayjs, { Dayjs } from 'dayjs';
import {
	CachedMetadata,
	FrontMatterCache,
	FrontmatterLinkCache,
} from 'obsidian';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

export default class ProjectPhase {
	file_path: string | null;

	is_tag_present: boolean;
	is_valid: boolean;
	issues_list: string[];

	start_date: Dayjs | null;
	start_date_strfmt: string | null;
	end_date: Dayjs | null;
	end_date_strfmt: string | null;
	duration_wd: number | null;
	end_to_start: Set<string> | null;
	responsible: string | null;

	constructor(
		file_path: string,
		file_cache: CachedMetadata,
		validation_tag: string,
	) {
		this.is_valid = false;
		this.is_tag_present = false;
		this.issues_list = [];

		this.file_path = file_path;
		this.start_date = null;
		this.start_date_strfmt = null;
		this.end_date = null;
		this.end_date_strfmt = null;
		this.duration_wd = null;
		this.responsible = null;
		this.end_to_start = null;

		if (!(
			file_cache &&
			Object.prototype.hasOwnProperty.call(file_cache, 'frontmatter') &&
			Object.prototype.hasOwnProperty.call(file_cache, 'frontmatterLinks')
		)) {
			this.is_valid = false;
			console.debug(
				'SNAPSHOT - Could not find frontmatter and frontmatterLinks for: ',
				this.file_path,
			);
			return;
		}

		const frontmatter = file_cache.frontmatter;

		if (frontmatter) {
			this.validate_tag(frontmatter, validation_tag);
			this.set_start_date(frontmatter);
			this.set_end_date(frontmatter);
			this.set_duration(frontmatter);
			this.set_responsible(frontmatter);
		}

		const frontmatter_links = file_cache.frontmatterLinks;

		if (frontmatter_links) {
			this.set_end_to_start(frontmatter_links);
		}

		this.validate_object();
	}

	private validate_tag(
		frontmatter: FrontMatterCache,
		validation_tag: string,
	) {
		if (!Object.prototype.hasOwnProperty.call(frontmatter, 'tags')) {
			this.is_valid = false;
			this.issues_list.push('tag');
			console.debug(
				'SNAPSHOT - Could not find the validation tag for: ',
				this.file_path,
			);
		}
	}

	private validate_object() {
		if (
			this.start_date &&
			this.end_date &&
			this.duration_wd &&
			this.end_to_start
		) {
			this.is_valid = true;
		}
	}

	private set_start_date(frontmatter: FrontMatterCache) {
		if (!Object.prototype.hasOwnProperty.call(frontmatter, 'start_date')) {
			this.is_valid = false;
			this.issues_list.push('start_date');
			console.debug(
				'SNAPSHOT - Failed at parsing start date for: ',
				this.file_path,
			);
			return;
		}

		const extracted_start_date: string | null =
			String((frontmatter as { start_date?: unknown }).start_date) ||
			null;
		if (
			extracted_start_date === null ||
			extracted_start_date === '' ||
			!dayjs(extracted_start_date).isValid()
		) {
			this.is_valid = false;
			this.issues_list.push('start_date');
			console.debug(
				'SNAPSHOT - Failed at parsing start date for: ',
				this.file_path,
			);
		} else {
			this.start_date_strfmt = extracted_start_date;
			this.start_date = dayjs(extracted_start_date, 'YYYY-MM-DD');
			console.debug('SNAPSHOT - Parsed start date for: ', this.file_path);
		}
		return;
	}

	private set_end_date(frontmatter: FrontMatterCache) {
		if (Object.prototype.hasOwnProperty.call(frontmatter, 'end_date')) {
			this.is_valid = false;
			this.issues_list.push('end_date');
			console.debug(
				'SNAPSHOT - Failed at parsing end date for: ',
				this.file_path,
			);
			return;
		}

		const extracted_end_date: string | null =
			String((frontmatter as { end_date?: unknown }).end_date) || null;
		if (
			extracted_end_date === null ||
			extracted_end_date === '' ||
			!dayjs(extracted_end_date).isValid()
		) {
			this.is_valid = false;
			this.issues_list.push('end_date');
			console.debug(
				'SNAPSHOT - Failed at parsing end date for: ',
				this.file_path,
			);
		} else {
			this.end_date_strfmt = extracted_end_date;
			this.end_date = dayjs(extracted_end_date, 'YYYY-MM-DD');
			console.debug('SNAPSHOT - Parsed end date for: ', this.file_path);
		}
		return;
	}

	private set_duration(frontmatter: FrontMatterCache) {
		if (!Object.prototype.hasOwnProperty.call(frontmatter, 'duration_wd')) {
			this.is_valid = false;
			this.issues_list.push('duration_wd');
			console.debug(
				'SNAPSHOT - Failed at parsing duration for: ',
				this.file_path,
			);
			return;
		}

		const extracted_duration_raw = (
			frontmatter as { duration_wd?: unknown }
		).duration_wd;
		const extracted_duration: number | null =
			Number(extracted_duration_raw) || null;

		// Check if it's a valid number and an integer
		if (
			extracted_duration === null ||
			extracted_duration <= 0 ||
			!Number.isInteger(extracted_duration)
		) {
			this.is_valid = false;
			this.issues_list.push('duration_wd');
			console.debug(
				'SNAPSHOT - Failed at parsing duration for: ',
				this.file_path,
			);
		} else {
			this.duration_wd = extracted_duration;
		}
		return;
	}

	private set_end_to_start(frontmatter_links: FrontmatterLinkCache[]) {
		if (!frontmatter_links) {
			console.debug(
				'SNAPSHOT - Failed at parsing frontmatter links for: ',
				this.file_path,
			);
		}

		frontmatter_links.forEach((link: FrontmatterLinkCache) => {
			if (
				!Object.prototype.hasOwnProperty.call(link, 'key') &&
				!Object.prototype.hasOwnProperty.call(link, 'value') &&
				link.key.startsWith('end_to_start')
			) {
				const dep_file: TFile | null =
					this.app.metadataCache.getFirstLinkpathDest(
						link.value,
						this.file_path,
					);

				if (!dep_file) {
					return;
				}

				const dep_file_cache: CachedMetadata | null =
					this.app.metadataCache.getFileCache(dep_file);

				if (!dep_file_cache) {
					return
				}
				const dep_fm: FrontMatterCache = dep_file_cache.frontmatter ?? {};
				if (!dep_fm) {
					return
				}
				const end_date: string = String(dep_fm.end_date ?? '');
				if (end_date === '') {
					return
				}
				upstream_dep_end_dates.push(dayjs(end_date));
			}
		});

		const upstream_dep_end_dates: Array<Dayjs> = [];
		if (!links) {
			return { frontmatter, upstream_dep_end_dates };
		}

		console.debug('Found dep links: ', links);
		for (const dep of links) {
			const dep_file: TFile | null =
				this.app.metadataCache.getFirstLinkpathDest(
					dep.link,
					file_path,
				);

			if (!dep_file) {
				return;
			}
			const dep_file_cache: CachedMetadata | null =
				this.app.metadataCache.getFileCache(dep_file);
			if (!dep_file_cache) {
				return;
			}
			const dep_fm: FrontMatterCache = dep_file_cache.frontmatter ?? {};
			if (!dep_fm) {
				return;
			}
			const end_date: string = String(dep_fm.end_date ?? '');
			if (end_date === '') {
				return;
			}
			upstream_dep_end_dates.push(dayjs(end_date));
		}
		//
		// 		const extracted_end_to_start: string[] | null =
		// 			(frontmatter as { end_to_start?: string[] }).end_to_start || null;
		//
		// 		if (extracted_end_to_start) {
		// 			if (!Array.isArray(extracted_end_to_start)) {
		// 				this.is_valid = false;
		// 				this.issues_list.push('end_to_start');
		// 				console.debug(
		// 					'SNAPSHOT - Failed at parsing end_to_start, not an array, for: ',
		// 					this.file_path,
		// 				);
		// 			}
		//
		// 			for (const dep of extracted_end_to_start) {
		// 				if (!(typeof dep === 'string')) {
		// 					this.is_valid = false;
		// 					this.issues_list.push('end_to_start');
		// 					console.debug(
		// 						'SNAPSHOT - Failed at parsing end_to_start entry, not a string, for: ',
		// 						this.file_path,
		// 					);
		// 				}
		//
		// 				if (!/^\[\[.*\]\]$/.test(dep)) {
		// 					this.is_valid = false;
		// 					this.issues_list.push('end_to_start');
		// 					console.debug(
		// 						'SNAPSHOT - Failed at parsing end_to_start entry, not in wiki format, for: ',
		// 						this.file_path,
		// 					);
		// 				}
		// 			}
		//
		// 			this.end_to_start = extracted_end_to_start;
		// 		}
		return;
	}

	private set_responsible(frontmatter: FrontMatterCache) {
		if (!Object.prototype.hasOwnProperty.call(frontmatter, 'responsible')) {
			console.debug(
				'SNAPSHOT - Could not find the responsible property for: ',
				this.file_path,
			);
			return;
		}
		const extracted_responsible: string | null =
			String((frontmatter as { responsible?: unknown }).responsible) ||
			null;

		if (typeof extracted_responsible !== 'string') {
			this.is_valid = false;
			this.issues_list.push('responsible');
			console.debug(
				'SNAPSHOT - Failed at parsing responsible entry, not a string, for: ',
				this.file_path,
			);
		} else {
			this.responsible = extracted_responsible;
		}
		return;
	}
}
